import asyncio
import io
import sqlite3
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient
import httpx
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
from app.services.gemini_service import (
    GEMINI_MODEL_FALLBACK_CHAIN,
    GeminiAnalysisError,
    generate_content_with_fallback,
)
from app.services.image_search_service import (
    THESPORTSDB_SEARCH_URL,
    fetch_player_image,
    resolve_player_full_name,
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
    assert "image_url" in player_cols
    assert "match_result" in report_cols
    assert "analysis_mode" in report_cols
    assert saved_row == ("K. Mbappé", "[]", 0)


def test_fetch_player_image_thesportsdb_and_name_expansion():
    captured_calls: list[tuple[str, dict]] = []

    class FakeResponse:
        def __init__(self, payload: dict):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    async def fake_get(self, url, params=None, **kwargs):
        captured_calls.append((url, params or {}))
        q = (params or {}).get("p", "")
        if q == "Joshua Kimmich":
            return FakeResponse(
                {
                    "player": [
                        {
                            "strPlayer": "Joshua Kimmich",
                            "strSport": "Soccer",
                            "strCutout": "https://r2.thesportsdb.com/images/media/player/cutout/kimmich.png",
                            "strThumb": "https://r2.thesportsdb.com/images/media/player/thumb/kimmich.jpg",
                        }
                    ]
                }
            )
        if q == "Thomas Muller":
            return FakeResponse(
                {
                    "player": [
                        {
                            "strPlayer": "Thomas Muller",
                            "strSport": "Soccer",
                            "strCutout": None,
                            "strThumb": "https://r2.thesportsdb.com/images/media/player/thumb/muller.jpg",
                        }
                    ]
                }
            )
        return FakeResponse({"player": None})

    assert asyncio.run(resolve_player_full_name("J. Kimmich")) == "Joshua Kimmich"
    assert asyncio.run(resolve_player_full_name("M. de Ligt")) == "Matthijs de Ligt"
    assert asyncio.run(resolve_player_full_name("T. Müller")) == "Thomas Muller"

    with patch.object(httpx.AsyncClient, "get", new=fake_get):
        kimmich_url = asyncio.run(fetch_player_image("J. Kimmich"))
        muller_url = asyncio.run(fetch_player_image("T. Müller"))

    # Priority 1: strCutout; Priority 2 fallback: strThumb
    assert kimmich_url == "https://r2.thesportsdb.com/images/media/player/cutout/kimmich.png"
    assert muller_url == "https://r2.thesportsdb.com/images/media/player/thumb/muller.jpg"
    assert captured_calls[0] == (THESPORTSDB_SEARCH_URL, {"p": "Joshua Kimmich"})
    assert captured_calls[1] == (THESPORTSDB_SEARCH_URL, {"p": "Thomas Muller"})

    # Graceful fallback on network failure
    async def failing_get(self, url, params=None, **kwargs):
        raise httpx.ConnectError("Network unreachable")

    with patch.object(httpx.AsyncClient, "get", new=failing_get):
        assert asyncio.run(fetch_player_image("M. de Ligt")) is None


def test_squad_refresh_images_and_edit_name_refetch(client: TestClient):
    # Create two players without photos and one with an existing photo
    with patch("app.routers.squad.fetch_player_image", new=AsyncMock(return_value=None)):
        r1 = client.post(
            "/api/squad",
            json={
                "name": "J. Kimmich",
                "overall_rating": 98,
                "primary_position": "DMF",
                "playstyle": "Orchestrator",
                "key_strengths": "Precise long diagonal switches.",
            },
        )
        r2 = client.post(
            "/api/squad",
            json={
                "name": "M. de Ligt",
                "overall_rating": 97,
                "primary_position": "CB",
                "playstyle": "Build Up",
                "key_strengths": "Dominates aerial duels.",
            },
        )
        r3 = client.post(
            "/api/squad",
            json={
                "name": "M. Neuer",
                "overall_rating": 97,
                "primary_position": "GK",
                "playstyle": "Offensive Goalkeeper",
                "key_strengths": "Sweeps behind high line.",
                "image_url": "https://r2.thesportsdb.com/existing-neuer.png",
            },
        )
    assert r1.status_code == 200 and r2.status_code == 200 and r3.status_code == 200
    kimmich_id = r1.json()["id"]

    mock_refresh = AsyncMock(
        side_effect=lambda name: f"https://r2.thesportsdb.com/{name.lower().replace(' ', '_').replace('.', '')}.png"
    )
    with (
        patch("app.routers.squad.prime_full_name_cache", new=AsyncMock(return_value=None)),
        patch("app.routers.squad.fetch_player_image", new=mock_refresh),
    ):
        refresh_res = client.post("/api/squad/refresh-images")

    assert refresh_res.status_code == 200
    payload = refresh_res.json()
    assert payload["checked_count"] == 2
    assert payload["updated_count"] == 2
    assert payload["failed_count"] == 0
    assert mock_refresh.await_count == 2
    by_name = {p["name"]: p["image_url"] for p in payload["players"]}
    assert by_name["J. Kimmich"] == "https://r2.thesportsdb.com/j_kimmich.png"
    assert by_name["M. de Ligt"] == "https://r2.thesportsdb.com/m_de_ligt.png"
    assert by_name["M. Neuer"] == "https://r2.thesportsdb.com/existing-neuer.png"

    # Editing name via Quick Edit (PATCH) must automatically re-fetch image_url for the new name
    mock_edit_fetch = AsyncMock(return_value="https://r2.thesportsdb.com/joshua_kimmich_new.png")
    with patch("app.routers.squad.fetch_player_image", new=mock_edit_fetch):
        edit_res = client.patch(
            f"/api/squad/{kimmich_id}",
            json={"name": "Joshua Kimmich"},
        )
    assert edit_res.status_code == 200
    mock_edit_fetch.assert_awaited_once_with("Joshua Kimmich")
    assert edit_res.json()["image_url"] == "https://r2.thesportsdb.com/joshua_kimmich_new.png"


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
    mock_fetch_img = AsyncMock(
        side_effect=lambda name: f"https://img.example.com/{name.lower().replace(' ', '-')}.jpg"
    )
    with (
        patch("app.routers.squad.extract_squad_from_images", return_value=batch),
        patch("app.routers.squad.fetch_player_image", new=mock_fetch_img),
    ):
        res = client.post(
            "/api/squad/upload",
            files=[("files", ("squad1.png", make_test_png(), "image/png"))],
        )
    assert res.status_code == 200
    players = res.json()["extracted_players"]
    mbappe_id = players[0]["id"]
    assert mock_fetch_img.await_count == 2
    assert players[0]["image_url"] == "https://img.example.com/k.-mbappc.jpg"
    assert players[1]["image_url"] == "https://img.example.com/r.-leão.jpg"
    assert players[1]["is_supersub"] is True
    assert "Super-sub" in players[1]["skills"]

    # Re-uploading when players already have image_url should NOT re-fetch portraits
    mock_refetch = AsyncMock(return_value="https://img.example.com/should-not-overwrite.jpg")
    with (
        patch("app.routers.squad.extract_squad_from_images", return_value=batch),
        patch("app.routers.squad.fetch_player_image", new=mock_refetch),
    ):
        res_second = client.post(
            "/api/squad/upload",
            files=[("files", ("squad2.png", make_test_png(), "image/png"))],
        )
    assert res_second.status_code == 200
    assert mock_refetch.await_count == 0
    assert res_second.json()["extracted_players"][0]["image_url"] == "https://img.example.com/k.-mbappc.jpg"

    # Quick Edit OCR typo + toggle Super-sub badge on via PATCH /api/squad/{id}
    with patch("app.routers.squad.fetch_player_image", new=AsyncMock(return_value="https://r2.thesportsdb.com/mbappe-fixed.png")):
        patch_res = client.patch(
            f"/api/squad/{mbappe_id}",
            json={"name": "K. Mbappé", "overall_rating": 101, "is_supersub": True},
        )
    assert patch_res.status_code == 200
    patched = patch_res.json()
    assert patched["name"] == "K. Mbappé"
    assert patched["overall_rating"] == 101
    assert patched["is_supersub"] is True
    assert patched["image_url"] == "https://r2.thesportsdb.com/mbappe-fixed.png"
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


def test_gemini_503_429_auto_retry_and_fallback_chain():
    from google.genai import errors as genai_errors
    from app.schemas import SquadExtractionSchema

    assert GEMINI_MODEL_FALLBACK_CHAIN == (
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-4-hydrogen",
        "gemini-2.5-flash-lite",
    )

    attempted_calls: list[tuple[str, str, type]] = []
    sleep_delays: list[float] = []

    valid_json_text = (
        '{"players": [{"name": "K. Mbappé", "overall_rating": 101, '
        '"primary_position": "CF", "playstyle": "Goal Poacher", '
        '"skills": ["Double Touch"], "is_supersub": false, '
        '"key_strengths": "Sharp diagonal sprints behind high lines."}]}'
    )

    def fake_generate_content(*, model, contents, config):
        attempted_calls.append((model, config.response_mime_type, config.response_schema))
        # Model 1 ("gemini-3.5-flash-lite"): fails 3 times (initial + 2 retries) with 503 UNAVAILABLE
        if model == "gemini-3.5-flash-lite":
            raise genai_errors.ServerError(
                503,
                {
                    "error": {
                        "code": 503,
                        "message": "This model is currently experiencing high demand.",
                        "status": "UNAVAILABLE",
                    }
                },
            )
        # Model 2 ("gemini-3.8-flash"): fails once with 429 RESOURCE_EXHAUSTED, then succeeds on Retry 1!
        if model == "gemini-3.8-flash":
            model_attempts = sum(1 for m, _, _ in attempted_calls if m == "gemini-3.8-flash")
            if model_attempts == 1:
                raise genai_errors.ClientError(
                    429,
                    {
                        "error": {
                            "code": 429,
                            "message": "Resource exhausted.",
                            "status": "RESOURCE_EXHAUSTED",
                        }
                    },
                )
            fake_resp = MagicMock()
            fake_resp.parsed = None
            fake_resp.text = valid_json_text
            return fake_resp

        raise AssertionError(f"Should not have needed model {model}")

    fake_client = MagicMock()
    fake_client.models.generate_content.side_effect = fake_generate_content

    with patch("app.services.gemini_service.time.sleep", side_effect=lambda d: sleep_delays.append(d)):
        parsed = generate_content_with_fallback(
            client=fake_client,
            contents=["Test OCR prompt"],
            schema_cls=SquadExtractionSchema,
            temperature=0.1,
        )

    assert isinstance(parsed, SquadExtractionSchema)
    assert len(parsed.players) == 1
    assert parsed.players[0].name == "K. Mbappé"

    # 3 attempts on gemini-3.5-flash-lite (1 initial + 2 retries) + 2 attempts on gemini-3.8-flash (1 initial + 1 retry)
    assert [m for m, _, _ in attempted_calls] == [
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-3.8-flash",
    ]
    # Exponential backoff: 1.0s, 2.0s on model 1; 1.0s on model 2
    assert sleep_delays == [1.0, 2.0, 1.0]
    # Every call consistently received response_mime_type="application/json" and SquadExtractionSchema
    assert all(mime == "application/json" and schema is SquadExtractionSchema for _, mime, schema in attempted_calls)


def test_gemini_fallback_raises_only_when_all_four_models_fail():
    from google.genai import errors as genai_errors
    from app.schemas import SquadExtractionSchema

    models_hit: list[str] = []

    def always_503(*, model, contents, config):
        models_hit.append(model)
        raise genai_errors.ServerError(
            503,
            {"error": {"code": 503, "message": "High demand", "status": "UNAVAILABLE"}},
        )

    fake_client = MagicMock()
    fake_client.models.generate_content.side_effect = always_503

    with (
        patch("app.services.gemini_service.time.sleep", return_value=None),
        pytest.raises(GeminiAnalysisError, match="All Gemini models in fallback chain"),
    ):
        generate_content_with_fallback(
            client=fake_client,
            contents=["Test prompt"],
            schema_cls=SquadExtractionSchema,
        )

    # Each of the 4 models in priority order was tried 3 times (initial + 2 retries) = 12 total attempts
    assert len(models_hit) == 12
    assert models_hit == [
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-3.8-flash",
        "gemini-3.8-flash",
        "gemini-4-hydrogen",
        "gemini-4-hydrogen",
        "gemini-4-hydrogen",
        "gemini-2.5-flash-lite",
        "gemini-2.5-flash-lite",
        "gemini-2.5-flash-lite",
    ]


def test_v3_migrations_live_form_and_thesportsdb_key_123(client: TestClient, tmp_path):
    assert "/123/searchplayers.php" in THESPORTSDB_SEARCH_URL

    # Verify live_form CRUD persistence on /api/squad
    with patch("app.routers.squad.fetch_player_image", new=AsyncMock(return_value=None)):
        created = client.post(
            "/api/squad",
            json={
                "name": "J. Musiala",
                "overall_rating": 99,
                "primary_position": "AMF",
                "playstyle": "Hole Player",
                "key_strengths": "Tight-space dribbling in half-spaces.",
                "live_form": "A",
            },
        )
    assert created.status_code == 200
    player = created.json()
    assert player["live_form"] == "A"

    patched = client.patch(f"/api/squad/{player['id']}", json={"live_form": "D"})
    assert patched.status_code == 200
    assert patched.json()["live_form"] == "D"


def test_managers_and_game_plans_crud(client: TestClient):
    m1 = client.post(
        "/api/managers",
        json={
            "name": "D. Deschamps",
            "booster_stat": "+1 Speed",
            "playstyle_proficiencies": {"Long Ball Counter": 88, "Quick Counter": 74, "Possession Game": 68, "Out Wide": 75, "Long Ball": 72},
            "is_active": True,
        },
    )
    assert m1.status_code == 200
    assert m1.json()["is_active"] is True
    assert m1.json()["playstyle_proficiencies"]["Long Ball Counter"] == 88

    m2 = client.post(
        "/api/managers",
        json={
            "name": "Xabi Alonso",
            "booster_stat": "+1 Acceleration",
            "playstyle_proficiencies": {"Quick Counter": 88, "Possession Game": 85, "Long Ball Counter": 70, "Out Wide": 72, "Long Ball": 62},
            "is_active": True,
        },
    )
    assert m2.status_code == 200
    mgr_list = client.get("/api/managers").json()
    assert mgr_list["total"] == 2
    assert mgr_list["active_manager"]["name"] == "Xabi Alonso"

    # Re-activate Deschamps
    act = client.patch(f"/api/managers/{m1.json()['id']}/activate")
    assert act.status_code == 200
    assert act.json()["is_active"] is True

    # Save 2 Game Plan presets
    xi = [
        {"position_slot": s, "player_name": f"Player {i}", "overall_rating": 90, "playstyle": "Standard", "tactical_role_reason": "Role"}
        for i, s in enumerate(["GK", "LB", "LCB", "RCB", "RB", "DMF", "LCMF", "RCMF", "LWF", "RWF", "CF"])
    ]
    p1 = client.post(
        "/api/game-plans",
        json={
            "name": "Plan A · Division 1",
            "formation": "4-3-3",
            "team_playstyle": "Long Ball Counter",
            "manager_id": m1.json()["id"],
            "starting_xi": xi,
            "super_subs": [],
            "individual_instructions": [{"instruction_type": "Anchoring", "player_name": "Player 5", "reason": "Shield center."}],
            "is_active": True,
        },
    )
    assert p1.status_code == 200
    assert p1.json()["formation"] == "4-3-3"

    p2 = client.post(
        "/api/game-plans",
        json={
            "name": "Plan B · Anti-Possession",
            "formation": "4-2-1-3",
            "team_playstyle": "Quick Counter",
            "starting_xi": xi,
            "super_subs": [],
            "individual_instructions": [],
            "is_active": False,
        },
    )
    assert p2.status_code == 200
    plans_res = client.get("/api/game-plans").json()
    assert plans_res["total"] == 2
    assert plans_res["active_plan_id"] == p1.json()["id"]


def test_scout_wishlist_recommend_halftime_and_opponent_matchups(client: TestClient):
    with patch("app.routers.squad.fetch_player_image", new=AsyncMock(return_value=None)):
        seed_fifteen_players(client)

    # Scout wishlist CRUD
    w1 = client.post(
        "/api/scout/wishlist",
        json={
            "player_name": "A. Tchouaméni",
            "position": "DMF",
            "playstyle": "Anchor Man",
            "target_role": "Pelapis poros tengah tinggi",
            "priority": "High",
            "match_score": 95,
        },
    )
    assert w1.status_code == 200
    wl = client.get("/api/scout/wishlist").json()
    assert wl["total"] == 1
    assert wl["items"][0]["player_name"] == "A. Tchouaméni"

    # Scout recommendation fallback (local tactical when Gemini disabled/mocked)
    with patch("app.routers.tactics.settings.gemini_api_key", ""):
        rec = client.post("/api/scout/recommend", json={"playstyle_filter": "Anchor Man"})
    assert rec.status_code == 200
    rec_data = rec.json()
    assert rec_data["source"] == "local_tactical"
    assert len(rec_data["candidates"]) >= 1
    assert all(c["player_name"] != "Rodri" for c in rec_data["candidates"])

    # Half-Time Quick Adjuster across losing & winning states
    ht_losing = client.post(
        "/api/half-time-adjust",
        data={"match_state": "losing", "score_line": "0-1", "current_formation": "4-3-3", "current_playstyle": "Long Ball Counter"},
    )
    assert ht_losing.status_code == 200
    ht_data = ht_losing.json()
    assert ht_data["match_state"] == "losing"
    assert "Attacking" in ht_data["mentality_advice"]
    assert len(ht_data["substitutions"]) >= 1
    assert any(s["is_supersub"] for s in ht_data["substitutions"])

    # Matchup analytics grouping by opponent formation & playstyle
    mock_analysis = TacticalAnalysisGeminiSchema(
        match_diagnosis="Opponent 4-2-1-3 QC leaves wide channel open.",
        opponent_weaknesses=["Wide space", "Single pivot", "High line"],
        recommended_team_playstyle=TeamPlaystyleRecommendation(
            playstyle="Long Ball Counter", tactical_reason="Exploit channels."
        ),
        recommended_formation="4-3-3",
        starting_xi=[
            StartingXIPlayer(position_slot=s, player_name=n, overall_rating=98, playstyle="Standard", tactical_role_reason="Role")
            for s, n in [
                ("GK", "M. Neuer"), ("LB", "T. Hernandez"), ("LCB", "W. Saliba"), ("RCB", "R. Araújo"), ("RB", "B. Pavard"),
                ("DMF", "Rodri"), ("LCMF", "F. Valverde"), ("RCMF", "J. Bellingham"), ("LWF", "Vinícius Jr."), ("RWF", "M. Salah"), ("CF", "K. Mbappé"),
            ]
        ],
        super_subs=[
            SuperSubRecommendation(player_name="E. Haaland", overall_rating=100, position_slot="CF", playstyle="Fox in the Box", sub_timing="60+", impact_reason="Finish", is_supersub=True)
        ],
        individual_instructions=[
            IndividualInstruction(instruction_type="Anchoring", player_name="Rodri", reason="Protect middle.")
        ],
        actionable_tips=["Tip 1", "Tip 2", "Tip 3"],
    )
    with patch("app.routers.match.quick_scout_opponent_with_squad", return_value=mock_analysis):
        rep = client.post(
            "/api/quick-scout",
            files={"opponent_image": ("opp.png", make_test_png(), "image/png")},
        )
    assert rep.status_code == 200
    rep_id = rep.json()["report_id"]

    # Update lineup with new formation & playstyle persistence
    upd_lineup = client.patch(
        f"/api/analyses/{rep_id}/lineup",
        json={
            "starting_xi": rep.json()["starting_xi"],
            "super_subs": rep.json()["super_subs"],
            "recommended_formation": "4-2-1-3",
            "recommended_playstyle": "Quick Counter",
        },
    )
    assert upd_lineup.status_code == 200
    assert upd_lineup.json()["recommended_formation"] == "4-2-1-3"
    assert upd_lineup.json()["recommended_team_playstyle"]["playstyle"] == "Quick Counter"

    # Log score + opponent matchup
    log_res = client.patch(
        f"/api/analyses/{rep_id}/result",
        json={
            "match_result": "Win",
            "score_for": 3,
            "score_against": 1,
            "opponent_formation": "4-2-1-3",
            "opponent_playstyle": "Quick Counter",
            "result_notes": "Counter sayap efektif.",
        },
    )
    assert log_res.status_code == 200
    assert log_res.json()["opponent_formation"] == "4-2-1-3"

    analyses_payload = client.get("/api/analyses").json()
    matchups = analyses_payload["analytics"]["opponent_matchups"]
    assert len(matchups) == 1
    assert matchups[0]["opponent_label"] == "4-2-1-3 Quick Counter"
    assert matchups[0]["win_rate"] == 100.0
    assert matchups[0]["best_counter_formation"] == "4-2-1-3"


def test_wikipedia_fallback_local_webp_cache_and_custom_avatar_upload(client: TestClient, tmp_path):
    from app.config import settings
    from app.services.image_search_service import cache_player_avatar

    class FakeResp:
        def __init__(self, payload: dict | None = None, content: bytes = b""):
            self._payload = payload or {}
            self.content = content

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    png_bytes = make_test_png()

    async def fake_get(self, url, params=None, headers=None, **kwargs):
        # Layer 1 (TheSportsDB): empty for Legends
        if "thesportsdb.com" in url:
            return FakeResp({"player": None})
        # Layer 2 (Wikipedia): direct title returns disambiguation, (footballer) returns valid footballer portrait
        if "rest_v1/page/summary/Paolo_Maldini" == url.split("/api/")[-1]:
            return FakeResp({"type": "disambiguation", "extract": "May refer to..."})
        if "Paolo_Maldini_(footballer)" in url:
            return FakeResp(
                {
                    "type": "standard",
                    "description": "Italian former professional footballer",
                    "thumbnail": {"source": "https://upload.wikimedia.org/wikipedia/commons/maldini.jpg"},
                }
            )
        if "upload.wikimedia.org/wikipedia/commons/maldini.jpg" in url:
            return FakeResp(content=png_bytes)
        return FakeResp({})

    with patch.object(httpx.AsyncClient, "get", new=fake_get):
        wiki_url = asyncio.run(fetch_player_image("P. Maldini"))
        assert wiki_url == "https://upload.wikimedia.org/wikipedia/commons/maldini.jpg"
        cached_url = asyncio.run(cache_player_avatar("P. Maldini", wiki_url, avatars_dir=tmp_path))

    assert cached_url is not None and cached_url.startswith("/api/avatars/p_maldini_")
    assert cached_url.endswith(".webp")
    filename = cached_url.split("/")[-1]
    assert (tmp_path / filename).is_file()

    # Serve cached avatar via FastAPI endpoint & verify traversal protection
    prev_avatars_dir = settings.avatars_dir
    settings.avatars_dir = tmp_path
    try:
        served = client.get(cached_url)
        assert served.status_code == 200
        assert served.headers["content-type"].startswith("image/webp")
        assert len(served.content) > 0

        bad = client.get("/api/avatars/..evil.webp")
        assert bad.status_code == 404

        # Custom portrait upload via POST /api/squad/{id}/avatar
        with patch("app.routers.squad.fetch_player_image", new=AsyncMock(return_value=None)):
            created = client.post(
                "/api/squad",
                json={
                    "name": "P. Maldini",
                    "overall_rating": 103,
                    "primary_position": "CB",
                    "playstyle": "Build Up",
                    "key_strengths": "Legendary defensive positioning.",
                },
            )
        assert created.status_code == 200
        pid = created.json()["id"]

        up = client.post(
            f"/api/squad/{pid}/avatar",
            files={"file": ("maldini.png", png_bytes, "image/png")},
        )
        assert up.status_code == 200
        uploaded_url = up.json()["image_url"]
        assert uploaded_url.startswith("/api/avatars/p_maldini_u_")
        assert client.get(uploaded_url).status_code == 200
    finally:
        settings.avatars_dir = prev_avatars_dir
