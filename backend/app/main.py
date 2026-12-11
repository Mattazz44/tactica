from contextlib import asynccontextmanager
import re
import socket

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db, init_db
from app.models import Player
from app.routers import match, squad, tactics


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Tactica API",
    version="3.0.0",
    description="Local-network eFootball squad manager and tactical match analyzer powered by Gemini Vision.",
    lifespan=lifespan,
)

# Allow access from tablets and phones on the same Wi-Fi network during local development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(squad.router)
app.include_router(match.router)
app.include_router(tactics.router)


def _detect_local_lan_ips() -> list[str]:
    ips: set[str] = set()

    # Probe preferred outbound interface without transmitting packets.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            primary_ip = sock.getsockname()[0]
            if primary_ip and not primary_ip.startswith("127."):
                ips.add(primary_ip)
    except OSError:
        pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.add(ip)
    except OSError:
        pass

    return sorted(ips)


_SAFE_AVATAR_FILENAME_RE = re.compile(r"^[a-z0-9_-]+\.(?:webp|png|jpg|jpeg)$")


@app.get("/api/avatars/{filename}")
def get_cached_avatar(filename: str) -> FileResponse:
    if not _SAFE_AVATAR_FILENAME_RE.match(filename):
        raise HTTPException(status_code=404, detail="Avatar not found.")
    file_path = (settings.avatars_dir / filename).resolve()
    base_dir = settings.avatars_dir.resolve()
    if base_dir not in file_path.parents or not file_path.is_file():
        raise HTTPException(status_code=404, detail="Avatar not found.")
    return FileResponse(
        path=file_path,
        media_type="image/webp" if filename.endswith(".webp") else None,
        headers={"Cache-Control": "public, max-age=86400"},
    )


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, object]:
    squad_count = db.execute(select(func.count(Player.id))).scalar_one()
    return {
        "status": "ok",
        "gemini_configured": settings.is_gemini_configured,
        "gemini_model": settings.gemini_model,
        "gemini_fallback_models": list(settings.gemini_fallback_models),
        "google_search_configured": settings.is_google_search_configured,
        "squad_count": squad_count,
    }


@app.get("/api/network-info")
def network_info() -> dict[str, object]:
    lan_ips = _detect_local_lan_ips()
    return {
        "lan_ips": lan_ips,
        "frontend_urls": [f"http://{ip}:5173" for ip in lan_ips],
        "backend_urls": [f"http://{ip}:{settings.backend_port}" for ip in lan_ips],
    }
