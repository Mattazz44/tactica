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
    live_form: Mapped[str] = mapped_column(String(2), default="B", server_default="B", nullable=False)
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
    opponent_formation: Mapped[str | None] = mapped_column(String(24), nullable=True)
    opponent_playstyle: Mapped[str | None] = mapped_column(String(48), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class Manager(Base):
    __tablename__ = "managers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    booster_stat: Mapped[str] = mapped_column(String(80), default="+1 Speed", server_default="+1 Speed", nullable=False)
    playstyle_proficiencies_json: Mapped[str] = mapped_column(Text, default="{}", server_default="{}", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    @property
    def playstyle_proficiencies(self) -> dict[str, int]:
        try:
            parsed = json.loads(self.playstyle_proficiencies_json or "{}")
            if isinstance(parsed, dict):
                return {str(k): int(v) for k, v in parsed.items()}
        except (ValueError, TypeError):
            pass
        return {}

    @playstyle_proficiencies.setter
    def playstyle_proficiencies(self, values: dict[str, int]) -> None:
        cleaned = {str(k): max(1, min(99, int(v))) for k, v in (values or {}).items()}
        self.playstyle_proficiencies_json = json.dumps(cleaned, ensure_ascii=False)


class GamePlanPreset(Base):
    __tablename__ = "game_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    formation: Mapped[str] = mapped_column(String(24), default="4-3-3", server_default="4-3-3", nullable=False)
    team_playstyle: Mapped[str] = mapped_column(
        String(48), default="Long Ball Counter", server_default="Long Ball Counter", nullable=False
    )
    manager_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    starting_xi_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    super_subs_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    individual_instructions_json: Mapped[str] = mapped_column(Text, default="[]", server_default="[]", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class ScoutWishlistItem(Base):
    __tablename__ = "scout_wishlist"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    player_name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    position: Mapped[str] = mapped_column(String(12), nullable=False)
    playstyle: Mapped[str] = mapped_column(String(80), nullable=False)
    target_role: Mapped[str] = mapped_column(String(200), default="", server_default="", nullable=False)
    priority: Mapped[str] = mapped_column(String(16), default="High", server_default="High", nullable=False)
    match_score: Mapped[int] = mapped_column(Integer, default=90, server_default="90", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
