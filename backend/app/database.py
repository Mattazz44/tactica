from collections.abc import Generator
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _migrate_sqlite_columns(target_engine: Engine) -> None:
    if not str(target_engine.url).startswith("sqlite"):
        return

    player_migrations = {
        "skills_json": "ALTER TABLE players ADD COLUMN skills_json TEXT NOT NULL DEFAULT '[]'",
        "is_supersub": "ALTER TABLE players ADD COLUMN is_supersub INTEGER NOT NULL DEFAULT 0",
        "image_url": "ALTER TABLE players ADD COLUMN image_url VARCHAR(1024)",
        "live_form": "ALTER TABLE players ADD COLUMN live_form VARCHAR(2) NOT NULL DEFAULT 'B'",
    }
    report_migrations = {
        "analysis_mode": "ALTER TABLE match_reports ADD COLUMN analysis_mode TEXT NOT NULL DEFAULT 'full'",
        "match_result": "ALTER TABLE match_reports ADD COLUMN match_result TEXT",
        "score_for": "ALTER TABLE match_reports ADD COLUMN score_for INTEGER",
        "score_against": "ALTER TABLE match_reports ADD COLUMN score_against INTEGER",
        "result_notes": "ALTER TABLE match_reports ADD COLUMN result_notes TEXT",
        "opponent_formation": "ALTER TABLE match_reports ADD COLUMN opponent_formation VARCHAR(24)",
        "opponent_playstyle": "ALTER TABLE match_reports ADD COLUMN opponent_playstyle VARCHAR(48)",
    }

    with target_engine.begin() as conn:
        existing_player_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(players)")).fetchall()
        }
        for col_name, ddl in player_migrations.items():
            if existing_player_cols and col_name not in existing_player_cols:
                conn.execute(text(ddl))

        existing_report_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(match_reports)")).fetchall()
        }
        for col_name, ddl in report_migrations.items():
            if existing_report_cols and col_name not in existing_report_cols:
                conn.execute(text(ddl))


def init_db(target_engine: Engine | None = None) -> None:
    from app import models  # noqa: F401

    active_engine = target_engine or engine
    Base.metadata.create_all(bind=active_engine)
    _migrate_sqlite_columns(active_engine)
