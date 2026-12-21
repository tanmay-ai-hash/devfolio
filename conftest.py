"""Loaded by pytest before the tests. It also lets a plain "pytest" find the app package.

The tests create accounts and portfolios, so give them their own temporary database and
folders. That keeps your real devfolio.db clean, and lets the tests pass on every run."""
import atexit
import os
import shutil
import tempfile
from pathlib import Path

_tmp = Path(tempfile.mkdtemp(prefix="devfolio-tests-"))
atexit.register(shutil.rmtree, _tmp, ignore_errors=True)

os.environ["DATABASE_URL"] = f"sqlite:///{(_tmp / 'test.db').as_posix()}"
os.environ["GENERATED_DIR"] = str(_tmp / "generated")
os.environ["UPLOADS_DIR"] = str(_tmp / "uploads")
os.environ["IMAGES_DIR"] = str(_tmp / "uploads" / "images")
