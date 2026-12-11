import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load root .env first (utf-8-sig strips any Windows UTF-8 BOM), then backend/.env if present.
load_dotenv(PROJECT_ROOT / ".env", encoding="utf-8-sig")
load_dotenv(BACKEND_DIR / ".env", encoding="utf-8-sig")


DEFAULT_GEMINI_FALLBACK_MODELS: tuple[str, ...] = (
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-4-hydrogen",
    "gemini-2.5-flash-lite",
)


class Settings:
    def __init__(self) -> None:
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_model: str = (
            os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_FALLBACK_MODELS[0]).strip()
            or DEFAULT_GEMINI_FALLBACK_MODELS[0]
        )
        self.gemini_fallback_models: tuple[str, ...] = DEFAULT_GEMINI_FALLBACK_MODELS
        self.google_search_api_key: str = os.getenv("GOOGLE_SEARCH_API_KEY", "").strip()
        self.google_search_cx: str = os.getenv("GOOGLE_SEARCH_CX", "").strip()
        default_db = f"sqlite:///{(BACKEND_DIR / 'tactica.db').as_posix()}"
        self.database_url: str = os.getenv("DATABASE_URL", default_db).strip() or default_db
        default_avatars = BACKEND_DIR / "static" / "avatars"
        self.avatars_dir: Path = Path(os.getenv("AVATARS_DIR", str(default_avatars)).strip() or str(default_avatars))
        self.backend_host: str = os.getenv("BACKEND_HOST", "0.0.0.0").strip() or "0.0.0.0"
        self.backend_port: int = int(os.getenv("BACKEND_PORT", "8000"))

    @property
    def is_gemini_configured(self) -> bool:
        key = self.gemini_api_key
        return bool(key) and key != "your_api_key_here"

    @property
    def is_google_search_configured(self) -> bool:
        key = os.getenv("GOOGLE_SEARCH_API_KEY", self.google_search_api_key).strip()
        cx = os.getenv("GOOGLE_SEARCH_CX", self.google_search_cx).strip()
        return (
            bool(key)
            and key != "your_google_search_api_key_here"
            and bool(cx)
            and cx != "your_google_search_cx_here"
        )


settings = Settings()
