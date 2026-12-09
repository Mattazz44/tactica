import io
import sqlite3
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db, init_db
from app.main import app
from app.schemas import (
    ExtractedPlayer,
    IndividualInstruction,
    StartingXIPlayer,
    SuperSubRecommendation,
    TacticalAnalysisGeminiSchema,
    TeamPlaystyleRecommendation,
)


def make_test_png() -> bytes:
    img = Image.new("RGB", (120, 120), color=(15, 23, 42))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_tactica.db"
    engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


def seed_fifteen_players(client: TestClient) -> list[dict]:
    roster = [
        {"name": "M. Neuer", "overall_rating": 97, "primary_position": "GK", "playstyle": "Offensive Goalkeeper", "key_strengths": "Sweeps aggressively behind high defensive lines.", "skills": ["GK Low Punt"], "is_supersub": False},
        {"name": "T. Hernandez", "overall_rating": 98, "primary_position": "LB", "playstyle": "Offensive Full-back", "key_strengths": "Provides rapid overlaps on left-flank transitions.", "skills": ["Pinpoint Crossing"], "is_supersub": False},
        {"name": "W. Saliba", "overall_rating": 99, "primary_position": "CB", "playstyle": "Build Up", "key_strengths": "Calm first-phase distribution and recovery pace.", "skills": ["Interception", "Blocker"], "is_supersub": False},
        {"name": "R. Araújo", "overall_rating": 99, "primary_position": "CB", "playstyle": "Destroyer", "key_strengths": "Wins aerial duels and steps tightly onto strikers.", "skills": ["Man Marking", "Aerial Superiority"], "is_supersub": False},
        {"name": "B. Pavard", "overall_rating": 96, "primary_position": "RB", "playstyle": "Defensive Full-back", "key_strengths": "Stays compact to protect the back-post channel.", "skills": ["Blocker"], "is_supersub": False},
        {"name": "Rodri", "overall_rating": 100, "primary_position": "DMF", "playstyle": "Anchor Man", "key_strengths": "Holds central zone and breaks counter-attacks early.", "skills": ["Interception", "One-touch Pass"], "is_supersub": False},
        {"name": "F. Valverde", "overall_rating": 98, "primary_position": "CMF", "playstyle": "Box-to-Box", "key_strengths": "Covers both penalty boxes with tireless pressing.", "skills": ["Long-Range Shooting"], "is_supersub": False},
        {"name": "J. Bellingham", "overall_rating": 100, "primary_position": "AMF", "playstyle": "Hole Player", "key_strengths": "Times late runs into the central box.", "skills": ["Double Touch", "First-time Shot"], "is_supersub": False},
        {"name": "Vinícius Jr.", "overall_rating": 100, "primary_position": "LWF", "playstyle": "Prolific Winger", "key_strengths": "Stretches back lines with direct 1v1 dribbling.", "skills": ["Double Touch"], "is_supersub": False},
        {"name": "M. Salah", "overall_rating": 99, "primary_position": "RWF", "playstyle": "Roaming Flank", "key_strengths": "Cuts inside cleanly onto his stronger left foot.", "skills": ["Long-Range Curled"], "is_supersub": False},
        {"name": "K. Mbappé", "overall_rating": 101, "primary_position": "CF", "playstyle": "Goal Poacher", "key_strengths": "Exploits space behind center-backs with sharp diagonal runs.", "skills": ["First-time Shot", "Double Touch"], "is_supersub": False},
        {"name": "R. Leão", "overall_rating": 99, "primary_position": "LWF", "playstyle": "Roaming Flank", "key_strengths": "Explosive second-half ball carrier against tired full-backs.", "skills": ["Super-sub", "Double Touch"], "is_supersub": True},
        {"name": "E. Haaland", "overall_rating": 100, "primary_position": "CF", "playstyle": "Fox in the Box", "key_strengths": "Lethal penalty-box finisher off the bench.", "skills": ["Super-sub", "First-time Shot"], "is_supersub": True},
        {"name": "L. Modrić", "overall_rating": 97, "primary_position": "CMF", "playstyle": "Orchestrator", "key_strengths": "Dictates late-game tempo under heavy press.", "skills": ["Through Passing", "Outside Curler"], "is_supersub": False},
        {"name": "F. Chiesa", "overall_rating": 96, "primary_position": "RWF", "playstyle": "Prolific Winger", "key_strengths": "Direct vertical runner for late transitions.", "skills": ["Super-sub"], "is_supersub": True},
    ]
    for player in roster:
        res = client.post("/api/squad", json=player)
        assert res.status_code == 200
    return roster


def test_sqlite_v1_to_v2_auto_migration(tmp_path):
    legacy_db = tmp_path / "legacy_v1.db"
    conn = sqlite3.connect(legacy_db)
    conn.execute(
        """
        CREATE TABLE players (
            id INTEGER PRIMARY KEY,
            name VARCHAR(120) NOT NULL UNIQUE,
            normalized_name VARCHAR(120) NOT NULL UNIQUE,
            overall_rating INTEGER NOT NULL,
            primary_position VARCHAR(8) NOT NULL,
            playstyle VARCHAR(80) NOT NULL,
            key_strengths TEXT NOT NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
        )
        """
    )
    conn.execute(
        """
        INSERT INTO players (name, normalized_name, overall_rating, primary_position, playstyle, key_strengths, created_at, updated_at)
        VALUES ('K. Mbappé', 'k mbappe', 101, 'CF', 'Goal Poacher', 'Fast runs.', '2026-12-07T00:00:00Z', '2026-12-07T00:00:00Z')
        """
    )
    conn.execute(
        """
        CREATE TABLE match_reports (
            id INTEGER PRIMARY KEY,
            recommended_formation VARCHAR(24) NOT NULL,
            recommended_playstyle VARCHAR(48) NOT NULL,
            match_diagnosis TEXT NOT NULL,
            notes TEXT,
            squad_size_used INTEGER NOT NULL,
            payload_json TEXT NOT NULL,
            created_at DATETIME NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()

    mig_engine = create_engine(f"sqlite:///{legacy_db.as_posix()}", connect_args={"check_same_thread": False})
    init_db(mig_engine)

    check = sqlite3.connect(legacy_db)
    player_cols = {r[1] for r in check.execute("PRAGMA table_info(players)").fetchall()}
    report_cols = {r[1] for r in check.execute("PRAGMA table_info(match_reports)").fetchall()}
    saved_row = check.execute("SELECT name, skills_json, is_supersub FROM players").fetchone()
    check.close()
    mig_engine.dispose()

    assert "skills_json" in player_cols
    assert "is_supersub" in player_cols
    assert "match_result" in report_cols
    assert "analysis_mode" in report_cols
    assert saved_row == ("K. Mbappé", "[]", 0)


def test_squad_upload_skills_quick_edit_and_supersub_toggle(client: TestClient):
    batch = [
        ExtractedPlayer(
            name="K. Mbappc",
            overall_rating=100,
            primary_position="CF",
            playstyle="Goal Poacher",
            skills=["Double Touch", "First-time Shot"],
            is_supersub=False,
            key_strengths="Attacks space in behind with top acceleration.",
        ),
        ExtractedPlayer(
            name="R. Leão",
            overall_rating=99,
            primary_position="LWF",
            playstyle="Roaming Flank",
            skills=["Super-sub", "Double Touch"],
            is_supersub=True,
            key_strengths="High-impact dribbler off the bench.",
        ),
    ]
    with patch("app.routers.squad.extract_squad_from_images", return_value=batch):
        res = client.post(
            "/api/squad/upload",
            files=[("files", ("squad1.png", make_test_png(), "image/png"))],
        )
    assert res.status_code == 200
    players = res.json()["extracted_players"]
    mbappe_id = players[0]["id"]
    assert players[1]["is_supersub"] is True
    assert "Super-sub" in players[1]["skills"]

    # Quick Edit OCR typo + toggle Super-sub badge on via PATCH /api/squad/{id}
    patch_res = client.patch(
        f"/api/squad/{mbappe_id}",
        json={"name": "K. Mbappé", "overall_rating": 101, "is_supersub": True},
    )
    assert patch_res.status_code == 200
    patched = patch_res.json()
    assert patched["name"] == "K. Mbappé"
    assert patched["overall_rating"] == 101
    assert patched["is_supersub"] is True
    assert "Super-sub" in patched["skills"]

    list_res = client.get("/api/squad", params={"supersub_only": True})
    assert list_res.status_code == 200
    assert list_res.json()["supersub_count"] == 2
    assert list_res.json()["filtered_count"] == 2


def test_analyze_quick_scout_lineup_swap_and_analytics(client: TestClient):
    seed_fifteen_players(client)

    mock_output = TacticalAnalysisGeminiSchema(
        match_diagnosis="Opponent plays a narrow 4-3-1-2 leaving wide channels exposed behind full-backs.",
        opponent_weaknesses=[
            "No natural wide midfielders protecting the flanks.",
            "High defensive line vulnerable to diagonal balls.",
            "Single DMF isolated against quick AMF + CF combinations.",
        ],
        recommended_team_playstyle=TeamPlaystyleRecommendation(
            playstyle="Long Ball Counter",
            tactical_reason="Absorbs central narrow pressure and launches rapid wide-to-inside counters.",
        ),
        recommended_formation="4-2-1-3",
        starting_xi=[
            StartingXIPlayer(position_slot="GK", player_name="M. Neuer", overall_rating=97, playstyle="Offensive Goalkeeper", tactical_role_reason="Sweeps vertical balls."),
            StartingXIPlayer(position_slot="LB", player_name="T. Hernandez", overall_rating=98, playstyle="Offensive Full-back", tactical_role_reason="Supports left overload."),
            StartingXIPlayer(position_slot="LCB", player_name="W. Saliba", overall_rating=99, playstyle="Build Up", tactical_role_reason="Starts build-up calmly."),
            StartingXIPlayer(position_slot="RCB", player_name="R. Araújo", overall_rating=99, playstyle="Destroyer", tactical_role_reason="Engages striker early."),
            StartingXIPlayer(position_slot="RB", player_name="B. Pavard", overall_rating=96, playstyle="Defensive Full-back", tactical_role_reason="Balances Hernandez advances."),
            StartingXIPlayer(position_slot="LDMF", player_name="Rodri", overall_rating=100, playstyle="Anchor Man", tactical_role_reason="Shields central corridor."),
            StartingXIPlayer(position_slot="RDMF", player_name="F. Valverde", overall_rating=98, playstyle="Box-to-Box", tactical_role_reason="Links defense and attack."),
            StartingXIPlayer(position_slot="AMF", player_name="J. Bellingham", overall_rating=100, playstyle="Hole Player", tactical_role_reason="Arrives late in the box."),
            StartingXIPlayer(position_slot="LWF", player_name="Vinícius Jr.", overall_rating=100, playstyle="Prolific Winger", tactical_role_reason="Holds touchline width."),
            StartingXIPlayer(position_slot="RWF", player_name="M. Salah", overall_rating=99, playstyle="Roaming Flank", tactical_role_reason="Attacks right half-space."),
            StartingXIPlayer(position_slot="CF", player_name="K. Mbappé", overall_rating=101, playstyle="Goal Poacher", tactical_role_reason="Leads direct transitions."),
        ],
        super_subs=[
            SuperSubRecommendation(player_name="E. Haaland", overall_rating=100, position_slot="CF", playstyle="Fox in the Box", sub_timing="Menit 60+ (Mengejar Gol)", impact_reason="Dominates tired center-backs.", is_supersub=True),
            SuperSubRecommendation(player_name="R. Leão", overall_rating=99, position_slot="LWF", playstyle="Roaming Flank", sub_timing="Menit 60+ (Transisi Cepat)", impact_reason="Breaks open right flank.", is_supersub=True),
            SuperSubRecommendation(player_name="F. Chiesa", overall_rating=96, position_slot="RWF", playstyle="Prolific Winger", sub_timing="Menit 65+ (Serangan Sayap)", impact_reason="Direct pace on right touchline.", is_supersub=True),
            SuperSubRecommendation(player_name="L. Modrić", overall_rating=97, position_slot="CMF", playstyle="Orchestrator", sub_timing="Menit 70+ (Mengunci Keunggulan)", impact_reason="Calms ball retention late.", is_supersub=False),
        ],
        individual_instructions=[
            IndividualInstruction(instruction_type="Tight Marking", player_name="R. Araújo", reason="Track opponent's primary CF."),
            IndividualInstruction(instruction_type="Anchoring", player_name="Rodri", reason="Block central AMF pocket."),
        ],
        actionable_tips=[
            "Attack wide channels immediately after Rodri intercepts central passes.",
            "Bring on Haaland and Leao at minute 60 to punish high defensive line fatigue.",
            "Keep Pavard conservative instead of triggering manual overlaps on both sides.",
        ],
    )

    with patch("app.routers.match.quick_scout_opponent_with_squad", return_value=mock_output):
        scout_res = client.post(
            "/api/quick-scout",
            files=[("opponent_image", ("opp.png", make_test_png(), "image/png"))],
            data={"notes": "Pre-match Division 2"},
        )
    assert scout_res.status_code == 200
    report = scout_res.json()
    report_id = report["report_id"]
    assert report["analysis_mode"] == "quick_scout"
    assert len(report["starting_xi"]) == 11
    assert len(report["super_subs"]) == 4
    assert len(report["opponent_weaknesses"]) == 3

    # Log a Win 3-1 result and verify analytics summary
    res_patch = client.patch(
        f"/api/analyses/{report_id}/result",
        json={"match_result": "Win", "score_for": 3, "score_against": 1, "result_notes": "Leao scored 2 off bench"},
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["match_result"] == "Win"
    assert res_patch.json()["score_for"] == 3

    # Persist a Tap-to-Swap lineup change
    swapped_xi = list(report["starting_xi"])
    swapped_xi[8], swapped_xi[9] = (
        {**swapped_xi[9], "position_slot": "LWF"},
        {**swapped_xi[8], "position_slot": "RWF"},
    )
    swap_res = client.patch(
        f"/api/analyses/{report_id}/lineup",
        json={"starting_xi": swapped_xi, "super_subs": report["super_subs"]},
    )
    assert swap_res.status_code == 200
    assert swap_res.json()["starting_xi"][8]["player_name"] == "M. Salah"

    history = client.get("/api/analyses")
    assert history.status_code == 200
    analytics = history.json()["analytics"]
    assert analytics["logged_matches"] == 1
    assert analytics["wins"] == 1
    assert analytics["win_rate"] == 100.0
    assert analytics["most_effective_formation"] == "4-2-1-3"
    assert analytics["best_team_playstyle"] == "Long Ball Counter"
