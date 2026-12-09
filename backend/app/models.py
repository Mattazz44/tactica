from datetime import datetime, timezone
import json

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Player(Base):
    __tablename__ = "players"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    normalized_name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    overall_rating: Mapped[int] = mapped_column(Integer, nullable=False)
    primary_position: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    playstyle: Mapped[str] = mapped_column(String(80), nullable=False)
    key_strengths: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(1024), nullable=True)
    skills_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    is_supersub: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    @property
    def skills(self) -> list[str]:
        try:
            parsed = json.loads(self.skills_json or "[]")
            if isinstance(parsed, list):
                return [str(item).strip() for item in parsed if str(item).strip()]
        except (ValueError, TypeError):
            pass
        return []

    @skills.setter
    def skills(self, values: list[str]) -> None:
        cleaned: list[str] = []
        seen: set[str] = set()
        for val in values or []:
            text_val = str(val).strip()
            if text_val and text_val.lower() not in seen:
                seen.add(text_val.lower())
                cleaned.append(text_val)
        self.skills_json = json.dumps(cleaned, ensure_ascii=False)


class MatchReport(Base):
    __tablename__ = "match_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    analysis_mode: Mapped[str] = mapped_column(String(24), default="full", server_default="full", nullable=False)
    recommended_formation: Mapped[str] = mapped_column(String(24), nullable=False)
    recommended_playstyle: Mapped[str] = mapped_column(String(48), nullable=False)
    match_diagnosis: Mapped[str] = mapped_column(Text, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    squad_size_used: Mapped[int] = mapped_column(Integer, nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    match_result: Mapped[str | None] = mapped_column(String(12), nullable=True)
    score_for: Mapped[int | None] = mapped_column(Integer, nullable=True)
    score_against: Mapped[int | None] = mapped_column(Integer, nullable=True)
    result_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
