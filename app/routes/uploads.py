"""Resume PDFs and photos. Both are judged by what is inside the file, never by its name."""
import io
import re
import threading
import warnings
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from PIL import Image as PILImage, ImageOps
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models, storage
from ..auth import current_user
from ..database import get_db
from ..services.resume_parser import parse_resume

router = APIRouter()
MB = 1024 * 1024
MAX_RESUME = MAX_IMAGE = 4 * MB  # Vercel refuses requests over 4.5 MB
MAX_PIXELS = 40_000_000
MAX_ANIMATION_PIXELS = 60_000_000  # all frames together
MAX_USER_IMAGES = 200 * MB
IMAGE_FORMATS = {"PNG": "png", "JPEG": "jpg", "GIF": "gif", "WEBP": "webp"}
_encoding = threading.Semaphore(2)  # decoded photos are large: only a couple at a time
IMAGE_TYPES = {ext: f"image/{kind.lower()}" for kind, ext in IMAGE_FORMATS.items()}
IMAGE_NAME = re.compile(r"[a-f0-9]{32}\.(png|jpg|gif|webp)")


def read_limited(file: UploadFile, limit: int, what: str) -> bytes:
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"{what} is too big ({limit // MB} MB maximum).")
    return data


# Plain "def" endpoints: FastAPI runs them in a thread, so a slow PDF doesn't stall everyone else
@router.post("/api/resume")
def upload_resume(file: UploadFile = File(...), user: models.User = Depends(current_user)):
    data = read_limited(file, MAX_RESUME, "The PDF")
    if b"%PDF-" not in data[:1024]:
        raise HTTPException(400, "Please upload a PDF.")
    try:
        content = parse_resume(io.BytesIO(data))  # read in memory: the resume itself is never stored
    except Exception:
        raise HTTPException(400, "We couldn't read that PDF. Is it damaged or password-protected?")
    if not content:
        raise HTTPException(400, "We found no text in that PDF. Is it a scanned image?")
    return {"content": content, "filled": list(content)}


def bare(frame: PILImage.Image) -> PILImage.Image:
    """Drops everything the file said about itself (EXIF with GPS, XMP, comments), keeping what the picture needs."""
    frame.info = {k: v for k, v in frame.info.items() if k in ("transparency", "icc_profile")}
    return frame


def animation_frames(img: PILImage.Image) -> tuple[list, list] | None:
    """Every frame as a full RGBA picture with its duration, or None when there is too much to decode."""
    frames, durations, pixels = [], [], 0
    for number in range(img.n_frames):
        img.seek(number)
        pixels += img.width * img.height
        if pixels > MAX_ANIMATION_PIXELS:
            return None
        frame = img.convert("RGBA")  # loads the frame, which also fills in its duration
        if number or not getattr(img, "default_image", False):  # an APNG's still fallback is not a frame
            durations.append(img.info.get("duration", 100))
            frames.append(bare(frame))
    return frames, durations


def clean_photo(data: bytes) -> tuple[bytes, str] | None:
    """Re-encodes the picture so nothing hidden in the file survives. None when it is not one we accept."""
    try:
        with _encoding, warnings.catch_warnings():
            warnings.simplefilter("error", PILImage.DecompressionBombWarning)
            with PILImage.open(io.BytesIO(data), formats=list(IMAGE_FORMATS)) as img:
                # Many phone JPEGs carry a second picture ("MPO"); only the first one is kept
                kind = "JPEG" if img.format == "MPO" else img.format
                if kind not in IMAGE_FORMATS or img.width * img.height > MAX_PIXELS:
                    return None
                out, options = io.BytesIO(), {}
                if kind in ("JPEG", "WEBP"):
                    options["quality"] = 90
                if kind == "WEBP" and b"VP8L" in data:
                    options["lossless"] = True
                if kind != "JPEG" and getattr(img, "is_animated", False):
                    loop = img.info.get("loop")  # a GIF without one plays once
                    decoded = animation_frames(img)
                    if not decoded:
                        return None
                    frames, durations = decoded
                    options.update(save_all=True, append_images=frames[1:], duration=durations)
                    if loop is not None or kind != "GIF":
                        options["loop"] = 1 if loop is None else loop
                    if kind == "GIF":
                        options["disposal"] = 2  # or see-through areas would show the frame before
                    picture = frames[0]
                else:
                    img.load()
                    picture = bare(ImageOps.exif_transpose(img))  # turn it upright before the EXIF goes
                    if picture.info.get("icc_profile"):
                        options["icc_profile"] = picture.info["icc_profile"]
                picture.save(out, kind, **options)
                result = bytearray(out.getvalue())
                # libwebp can leave the "has see-through areas" flag off an animation, which then shows on black
                if kind == "WEBP" and options.get("save_all") and result[12:16] == b"VP8X" \
                        and any(f.getchannel("A").getextrema()[0] < 255 for f in frames):
                    result[20] |= 0x10
                return bytes(result), IMAGE_FORMATS[kind]
    except Exception:
        return None


@router.post("/api/upload-image")
def upload_image(file: UploadFile = File(...), user: models.User = Depends(current_user),
                 db: Session = Depends(get_db)):
    data = read_limited(file, MAX_IMAGE, "The image")
    cleaned = clean_photo(data)
    if not cleaned:
        raise HTTPException(400, "Please upload a PNG, JPG, GIF or WebP image that is not too large.")
    data, ext = cleaned
    used = db.query(func.coalesce(func.sum(models.Image.size), 0)).filter(models.Image.user_id == user.id).scalar()
    if used + len(data) > MAX_USER_IMAGES:
        raise HTTPException(400, "Your photo storage is full.")
    name = f"{uuid4().hex}.{ext}"
    storage.save(name, data, IMAGE_TYPES[ext])
    db.add(models.Image(name=name, user_id=user.id, size=len(data)))
    db.commit()
    return {"name": name, "url": f"/media/{name}"}


@router.get("/media/{name}")
def media(name: str):
    data = storage.read(name) if IMAGE_NAME.fullmatch(name) else None
    if data is None:
        raise HTTPException(404, "Not found")
    return StreamingResponse(storage.chunks(data), media_type=IMAGE_TYPES[name.rsplit(".")[-1]], headers={"Cache-Control": "private, max-age=31536000, immutable"})
