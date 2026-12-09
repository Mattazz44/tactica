import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load root .env first, then allow backend/.env to supplement if present.
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BACKEND_DIR / ".env")


class Settings:
    def __init__(self) -> None:
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
        default_db = f"sqlite:///{(BACKEND_DIR / 'tactica.db').as_posix()}"
        self.database_url: str = os.getenv("DATABASE_URL", default_db).strip() or default_db
        self.backend_host: str = os.getenv("BACKEND_HOST", "0.0.0.0").strip() or "0.0.0.0"
        self.backend_port: int = int(os.getenv("BACKEND_PORT", "8000"))

    @property
    def is_gemini_configured(self) -> bool:
        key = self.gemini_api_key
        return bool(key) and key != "your_api_key_here"


settings = Settings()
