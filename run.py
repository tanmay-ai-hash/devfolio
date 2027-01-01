"""Starts the whole app (pages and API) in one process:  python run.py"""
import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parent)
    load_dotenv()
    uvicorn.run("app.main:app",
                host=os.getenv("HOST") or "127.0.0.1",
                port=int(os.getenv("PORT") or 8000),
                proxy_headers=True,
                forwarded_allow_ips=os.getenv("FORWARDED_ALLOW_IPS") or "127.0.0.1")
