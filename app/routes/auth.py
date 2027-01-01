import hashlib
import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models, ratelimit, storage
from ..auth import (MAX_PASSWORD_BYTES, current_user, end_session, hash_password, start_session, verify_password)
from ..database import get_db
from ..schemas import clean_text

router = APIRouter(prefix="/api/auth")
EMAIL_RE = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")


class Signup(BaseModel):
    full_name: str = ""
    email: str = ""
    password: str = ""


class Login(BaseModel):
    email: str = ""
    password: str = ""


class Profile(BaseModel):
    full_name: str = ""


class PasswordChange(BaseModel):
    current: str = ""
    new: str = ""


class Reset(BaseModel):
    email: str = ""
    code: str = ""
    new: str = ""


class AccountDelete(BaseModel):
    password: str = ""


def public(user: models.User) -> dict:
    return {"user": {"id": user.id, "email": user.email, "full_name": user.full_name}}


def clean_name(value: str) -> str:
    name = " ".join(clean_text(value, 1000).split())  # drops control and unsaveable characters
    if not name:
        raise HTTPException(400, "Please enter your name.")
    if len(name) > 120:
        raise HTTPException(400, "Name must be 120 characters or fewer.")
    return name


def check_new_password(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters.")
    if len(password.encode("utf-8", "replace")) > MAX_PASSWORD_BYTES:
        raise HTTPException(400, "Password must be 72 characters or fewer.")


# no 0/O or 1/I, so a code copied by hand stays readable
CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def code_hash(code: str) -> str:
    plain = "".join(c for c in code.upper() if c in CODE_LETTERS)  # spaces, dashes and case don't matter
    return hashlib.sha256(plain.encode()).hexdigest()


def new_recovery_code(user: models.User) -> str:
    """Replaces any earlier code. Only its hash is kept, so it can be shown just this once."""
    code = "-".join("".join(secrets.choice(CODE_LETTERS) for _ in range(4)) for _ in range(4))
    user.recovery_hash = code_hash(code)
    return code


def confirm_password(db: Session, user: models.User, password: str) -> None:
    key = f"confirm:{user.id}"
    ratelimit.hit(db, (key, 8))
    if not verify_password(password, user.password_hash):
        raise HTTPException(400, "That password is not right.")
    ratelimit.clear(db, key)


@router.post("/signup", status_code=201)
def signup(body: Signup, request: Request, response: Response, db: Session = Depends(get_db)):
    name, email = clean_name(body.full_name), body.email.strip().lower()
    if len(email) > 255 or not email.isprintable() or not EMAIL_RE.fullmatch(email):
        raise HTTPException(400, "Please enter a valid email address.")
    check_new_password(body.password)
    taken = HTTPException(409, "That email already has an account. Try logging in.")
    # The overall cap holds even if someone fakes their address behind a proxy
    ratelimit.hit(db, (f"signup:{ratelimit.client_ip(request)}", 20), ("signup-all", 200))
    if db.query(models.User).filter_by(email=email).first():
        raise taken
    user = models.User(email=email, full_name=name, password_hash=hash_password(body.password))
    code = new_recovery_code(user)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        raise taken
    start_session(request, response, user)
    return {**public(user), "recovery_code": code}


@router.post("/reset")
def reset_password(body: Reset, request: Request, response: Response, db: Session = Depends(get_db)):
    """A forgotten password: the recovery code proves who is asking."""
    email, ip = body.email.strip().lower()[:255], ratelimit.client_ip(request)
    email = email if email.isprintable() else ""
    ratelimit.hit(db, (f"reset:{email}", 10), (f"reset-ip:{ip}", 20))
    check_new_password(body.new)
    user = db.query(models.User).filter_by(email=email).first()
    # the same answer whether the email or the code is wrong
    wrong = HTTPException(400, "That email and recovery code don't match.")
    if not secrets.compare_digest(code_hash(body.code), (user and user.recovery_hash) or "-" * 64):
        raise wrong
    # Takes the code in one step, so the same code sent twice at once resets only once
    claim = update(models.User).where(models.User.id == user.id, models.User.recovery_hash == user.recovery_hash)
    if not db.execute(claim.values(recovery_hash=""), execution_options={"synchronize_session": False}).rowcount:
        raise wrong
    user.password_hash = hash_password(body.new)
    user.session_version += 1  # signs out every device that had the old password
    code = new_recovery_code(user)  # a used code stops working
    db.commit()
    ratelimit.clear(db, f"reset:{email}", f"login-email:{email}", f"login:{ip}:{email}")
    start_session(request, response, user)
    return {**public(user), "recovery_code": code}


@router.post("/recovery-code")
def recovery_code(body: AccountDelete, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    confirm_password(db, user, body.password)
    code = new_recovery_code(user)
    db.commit()
    return {"recovery_code": code}


@router.post("/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    email, ip = body.email.strip().lower()[:255], ratelimit.client_ip(request)
    email = email if email.isprintable() else ""
    pair, by_email, by_ip = f"login:{ip}:{email}", f"login-email:{email}", f"login-ip:{ip}"
    ratelimit.hit(db, (pair, 8), (by_email, 30), (by_ip, 40))
    user = db.query(models.User).filter_by(email=email).first()
    if not verify_password(body.password, user.password_hash if user else None):
        raise HTTPException(401, "Wrong email or password.")
    ratelimit.clear(db, pair, by_email)
    ratelimit.forget(db, by_ip)
    start_session(request, response, user)
    return public(user)


@router.post("/logout", status_code=204)
def logout(request: Request):
    response = Response(status_code=204)
    end_session(request, response)
    return response


@router.get("/me")
def me(user: models.User = Depends(current_user)):
    return public(user)


@router.patch("/me")
def rename(body: Profile, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    user.full_name = clean_name(body.full_name)
    db.commit()
    return public(user)


@router.post("/password", status_code=204)
def change_password(body: PasswordChange, request: Request, user: models.User = Depends(current_user),
                    db: Session = Depends(get_db)):
    confirm_password(db, user, body.current)
    check_new_password(body.new)
    user.password_hash = hash_password(body.new)
    user.session_version += 1  # signs out every other device
    db.commit()
    response = Response(status_code=204)
    start_session(request, response, user)
    return response


@router.delete("/account", status_code=204)
def delete_account(body: AccountDelete, request: Request, user: models.User = Depends(current_user),
                   db: Session = Depends(get_db)):
    confirm_password(db, user, body.password)
    names = [i.name for i in db.query(models.Image).filter_by(user_id=user.id)]
    db.delete(user)  # sites and image rows go with it (ON DELETE CASCADE)
    db.commit()
    for name in names:
        storage.delete(name)
    response = Response(status_code=204)
    end_session(request, response)
    return response
