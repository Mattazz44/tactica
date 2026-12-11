import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import GamePlanPreset, Manager, Player, ScoutWishlistItem
from app.schemas import (
    GamePlanListResponse,
    GamePlanOut,
    GamePlanUpsertRequest,
    IndividualInstruction,
    ManagerCreateRequest,
    ManagerListResponse,
    ManagerOut,
    ScoutCandidateRecommendation,
    ScoutRecommendRequest,
    ScoutRecommendResponse,
    ScoutWishlistCreateRequest,
    ScoutWishlistItemOut,
    ScoutWishlistListResponse,
    StartingXIPlayer,
    SuperSubRecommendation,
)
from app.services.gemini_service import (
    GeminiAnalysisError,
    GeminiConfigurationError,
    generate_scout_recommendations_with_gemini,
)

router = APIRouter(prefix="/api", tags=["tactics"])

CURATED_SCOUT_POOL: list[dict[str, object]] = [
    {
        "player_name": "Rodri",
        "position": "DMF",
        "playstyle": "Anchor Man",
        "card_tier": "Standard GP / POTW",
        "height_cm": "191 cm",
        "key_attrs": ["DEF 94", "INT 93", "PHY 90"],
        "match_score": 98,
        "fit_reason": "Poros Anchor Man berpostur tinggi yang menutup serangan balik tengah di depan bek tengah.",
    },
    {
        "player_name": "A. Tchouaméni",
        "position": "DMF",
        "playstyle": "Anchor Man",
        "card_tier": "Standard GP / Match Pass",
        "height_cm": "188 cm",
        "key_attrs": ["DEF 91", "INT 90", "PHY 91"],
        "match_score": 95,
        "fit_reason": "Mobilitas tinggi dengan jangkauan kaki panjang untuk memutus umpan vertikal ke AMF lawan.",
    },
    {
        "player_name": "W. Saliba",
        "position": "CB",
        "playstyle": "Build Up",
        "card_tier": "Standard GP / Featured",
        "height_cm": "192 cm",
        "key_attrs": ["DEF 93", "SPD 88", "PHY 90"],
        "match_score": 96,
        "fit_reason": "Bek Build Up cepat yang ideal dipasangkan dengan bek Destroyer terhadap striker sprint.",
    },
    {
        "player_name": "J. Bellingham",
        "position": "AMF",
        "playstyle": "Hole Player",
        "card_tier": "Standard GP / Show Time",
        "height_cm": "186 cm",
        "key_attrs": ["OFF 91", "DRI 91", "STA 95"],
        "match_score": 95,
        "fit_reason": "Tusukan lini kedua bertenaga penuh dengan stamina tinggi sepanjang 90 menit.",
    },
    {
        "player_name": "F. Valverde",
        "position": "CMF",
        "playstyle": "Box-to-Box",
        "card_tier": "Standard GP / Featured",
        "height_cm": "182 cm",
        "key_attrs": ["SPD 91", "STA 96", "KCK 92"],
        "match_score": 94,
        "fit_reason": "Mesin pressing Box-to-Box serba bisa untuk Quick Counter dan proteksi transisi.",
    },
    {
        "player_name": "E. Haaland",
        "position": "CF",
        "playstyle": "Fox in the Box",
        "card_tier": "Standard GP / Super-sub",
        "height_cm": "194 cm",
        "key_attrs": ["FIN 95", "PHY 94", "SPD 90"],
        "match_score": 96,
        "fit_reason": "Target udara dan finisher kotak penalti mematikan untuk Out Wide maupun Super-sub babak kedua.",
    },
    {
        "player_name": "K. Mbappé",
        "position": "CF",
        "playstyle": "Goal Poacher",
        "card_tier": "Standard GP / Featured",
        "height_cm": "178 cm",
        "key_attrs": ["SPD 97", "ACC 96", "FIN 92"],
        "match_score": 97,
        "fit_reason": "Penyerang Goal Poacher tercepat untuk menghukum garis pertahanan tinggi lawan.",
    },
    {
        "player_name": "Vinícius Jr.",
        "position": "LWF",
        "playstyle": "Prolific Winger",
        "card_tier": "Standard GP / Show Time",
        "height_cm": "176 cm",
        "key_attrs": ["SPD 96", "DRI 95", "ACC 97"],
        "match_score": 94,
        "fit_reason": "Isolasi 1v1 eksplosif di sisi kiri untuk menarik bek kanan lawan keluar posisi.",
    },
    {
        "player_name": "A. Wan-Bissaka",
        "position": "RB",
        "playstyle": "Defensive Full-back",
        "card_tier": "Standard GP / Highlight",
        "height_cm": "183 cm",
        "key_attrs": ["DEF 92", "SPD 90", "TAC 94"],
        "match_score": 93,
        "fit_reason": "Bek sayap defensif disiplin untuk mengunci winger cepat lawan tanpa naik berlebihan.",
    },
    {
        "player_name": "R. Leão",
        "position": "LWF",
        "playstyle": "Roaming Flank",
        "card_tier": "Featured / Super-sub",
        "height_cm": "188 cm",
        "key_attrs": ["SPD 96", "DRI 93", "PHY 86"],
        "match_score": 93,
        "fit_reason": "Super-sub fisik dan cepat untuk menghancurkan bek sayap lelah di menit 60+.",
    },
    {
        "player_name": "Pedri",
        "position": "CMF",
        "playstyle": "Orchestrator",
        "card_tier": "Standard GP / Featured",
        "height_cm": "174 cm",
        "key_attrs": ["PAS 93", "DRI 94", "BAL 95"],
        "match_score": 92,
        "fit_reason": "Pengatur tempo lincah untuk keluar dari tekanan pressing di Possession Game.",
    },
    {
        "player_name": "T. Courtois",
        "position": "GK",
        "playstyle": "Defensive Goalkeeper",
        "card_tier": "Standard GP / POTW",
        "height_cm": "199 cm",
        "key_attrs": ["REF 93", "RCH 95", "AWR 91"],
        "match_score": 95,
        "fit_reason": "Kiper jangkauan terbaik untuk blok rendah Long Ball Counter.",
    },
]


def _manager_to_out(record: Manager) -> ManagerOut:
    return ManagerOut(
        id=record.id,
        name=record.name,
        booster_stat=record.booster_stat,
        playstyle_proficiencies=record.playstyle_proficiencies,
        is_active=bool(record.is_active),
        created_at=record.created_at,
    )


def _game_plan_to_out(record: GamePlanPreset) -> GamePlanOut:
    try:
        xi_raw = json.loads(record.starting_xi_json or "[]")
        xi = [StartingXIPlayer.model_validate(item) for item in xi_raw]
    except Exception:
        xi = []
    try:
        subs_raw = json.loads(record.super_subs_json or "[]")
        subs = [SuperSubRecommendation.model_validate(item) for item in subs_raw]
    except Exception:
        subs = []
    try:
        inst_raw = json.loads(record.individual_instructions_json or "[]")
        inst = [IndividualInstruction.model_validate(item) for item in inst_raw]
    except Exception:
        inst = []

    return GamePlanOut(
        id=record.id,
        name=record.name,
        formation=record.formation,
        team_playstyle=record.team_playstyle,
        manager_id=record.manager_id,
        starting_xi=xi,
        super_subs=subs,
        individual_instructions=inst,
        is_active=bool(record.is_active),
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


# ==================== MY MANAGERS & PROFICIENCY BOOSTER ====================


@router.get("/managers", response_model=ManagerListResponse)
def list_managers(db: Session = Depends(get_db)) -> ManagerListResponse:
    rows = db.execute(select(Manager).order_by(Manager.is_active.desc(), Manager.name.asc())).scalars().all()
    items = [_manager_to_out(row) for row in rows]
    active = next((m for m in items if m.is_active), items[0] if items else None)
    return ManagerListResponse(total=len(items), active_manager=active, managers=items)


@router.post("/managers", response_model=ManagerOut, status_code=status.HTTP_200_OK)
def upsert_manager(payload: ManagerCreateRequest, db: Session = Depends(get_db)) -> ManagerOut:
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Nama manager wajib diisi.")

    default_profs = {
        "Long Ball Counter": 70,
        "Quick Counter": 70,
        "Possession Game": 70,
        "Out Wide": 70,
        "Long Ball": 65,
    }
    for k, v in (payload.playstyle_proficiencies or {}).items():
        if k in default_profs:
            default_profs[k] = max(1, min(99, int(v)))

    if payload.is_active:
        for existing_mgr in db.execute(select(Manager)).scalars().all():
            existing_mgr.is_active = False

    existing = db.execute(select(Manager).where(Manager.name == clean_name)).scalar_one_or_none()
    if existing:
        existing.booster_stat = payload.booster_stat.strip()
        existing.playstyle_proficiencies = default_profs
        existing.is_active = payload.is_active
        record = existing
    else:
        record = Manager(
            name=clean_name,
            booster_stat=payload.booster_stat.strip(),
            is_active=payload.is_active,
        )
        record.playstyle_proficiencies = default_profs
        db.add(record)

    db.commit()
    db.refresh(record)
    return _manager_to_out(record)


@router.patch("/managers/{manager_id}/activate", response_model=ManagerOut)
def activate_manager(manager_id: int, db: Session = Depends(get_db)) -> ManagerOut:
    target = db.get(Manager, manager_id)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Manager {manager_id} tidak ditemukan.")

    for mgr in db.execute(select(Manager)).scalars().all():
        mgr.is_active = mgr.id == manager_id

    db.commit()
    db.refresh(target)
    return _manager_to_out(target)


@router.delete("/managers/{manager_id}")
def delete_manager(manager_id: int, db: Session = Depends(get_db)) -> dict[str, int]:
    target = db.get(Manager, manager_id)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Manager {manager_id} tidak ditemukan.")
    was_active = bool(target.is_active)
    db.delete(target)
    db.flush()
    if was_active:
        next_mgr = db.execute(select(Manager).order_by(Manager.created_at.desc())).scalars().first()
        if next_mgr is not None:
            next_mgr.is_active = True
    db.commit()
    return {"deleted_id": manager_id}


# ==================== MULTI-GAME PLAN SLOTS ====================


@router.get("/game-plans", response_model=GamePlanListResponse)
def list_game_plans(db: Session = Depends(get_db)) -> GamePlanListResponse:
    rows = db.execute(
        select(GamePlanPreset).order_by(GamePlanPreset.is_active.desc(), GamePlanPreset.updated_at.desc())
    ).scalars().all()
    plans = [_game_plan_to_out(row) for row in rows]
    active = next((p.id for p in plans if p.is_active), plans[0].id if plans else None)
    return GamePlanListResponse(total=len(plans), active_plan_id=active, plans=plans)


@router.post("/game-plans", response_model=GamePlanOut, status_code=status.HTTP_200_OK)
def upsert_game_plan(payload: GamePlanUpsertRequest, db: Session = Depends(get_db)) -> GamePlanOut:
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Nama Game Plan wajib diisi.")

    if payload.is_active:
        for plan in db.execute(select(GamePlanPreset)).scalars().all():
            plan.is_active = False

    xi_json = json.dumps([p.model_dump() for p in payload.starting_xi], ensure_ascii=False)
    subs_json = json.dumps([s.model_dump() for s in payload.super_subs], ensure_ascii=False)
    inst_json = json.dumps([i.model_dump() for i in payload.individual_instructions], ensure_ascii=False)

    existing = db.execute(select(GamePlanPreset).where(GamePlanPreset.name == clean_name)).scalar_one_or_none()
    if existing:
        existing.formation = payload.formation.strip()
        existing.team_playstyle = payload.team_playstyle
        existing.manager_id = payload.manager_id
        existing.starting_xi_json = xi_json
        existing.super_subs_json = subs_json
        existing.individual_instructions_json = inst_json
        existing.is_active = payload.is_active
        record = existing
    else:
        record = GamePlanPreset(
            name=clean_name,
            formation=payload.formation.strip(),
            team_playstyle=payload.team_playstyle,
            manager_id=payload.manager_id,
            starting_xi_json=xi_json,
            super_subs_json=subs_json,
            individual_instructions_json=inst_json,
            is_active=payload.is_active,
        )
        db.add(record)

    db.commit()
    db.refresh(record)
    return _game_plan_to_out(record)


@router.patch("/game-plans/{plan_id}/activate", response_model=GamePlanOut)
def activate_game_plan(plan_id: int, db: Session = Depends(get_db)) -> GamePlanOut:
    target = db.get(GamePlanPreset, plan_id)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Game Plan {plan_id} tidak ditemukan.")

    for plan in db.execute(select(GamePlanPreset)).scalars().all():
        plan.is_active = plan.id == plan_id

    db.commit()
    db.refresh(target)
    return _game_plan_to_out(target)


@router.delete("/game-plans/{plan_id}")
def delete_game_plan(plan_id: int, db: Session = Depends(get_db)) -> dict[str, int]:
    target = db.get(GamePlanPreset, plan_id)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Game Plan {plan_id} tidak ditemukan.")
    db.delete(target)
    db.commit()
    return {"deleted_id": plan_id}


# ==================== QUICK SCOUT WISHLIST & AI RECOMMENDER ====================


@router.get("/scout/wishlist", response_model=ScoutWishlistListResponse)
def list_scout_wishlist(db: Session = Depends(get_db)) -> ScoutWishlistListResponse:
    rows = db.execute(
        select(ScoutWishlistItem).order_by(ScoutWishlistItem.created_at.desc())
    ).scalars().all()
    items = [ScoutWishlistItemOut.model_validate(row) for row in rows]
    return ScoutWishlistListResponse(total=len(items), items=items)


@router.post("/scout/wishlist", response_model=ScoutWishlistItemOut, status_code=status.HTTP_200_OK)
def upsert_scout_wishlist(
    payload: ScoutWishlistCreateRequest,
    db: Session = Depends(get_db),
) -> ScoutWishlistItemOut:
    clean_name = payload.player_name.strip()
    existing = db.execute(
        select(ScoutWishlistItem).where(ScoutWishlistItem.player_name == clean_name)
    ).scalar_one_or_none()
    if existing:
        existing.position = payload.position.strip().upper()
        existing.playstyle = payload.playstyle.strip()
        existing.target_role = payload.target_role.strip()
        existing.priority = payload.priority
        existing.match_score = payload.match_score
        record = existing
    else:
        record = ScoutWishlistItem(
            player_name=clean_name,
            position=payload.position.strip().upper(),
            playstyle=payload.playstyle.strip(),
            target_role=payload.target_role.strip(),
            priority=payload.priority,
            match_score=payload.match_score,
        )
        db.add(record)

    db.commit()
    db.refresh(record)
    return ScoutWishlistItemOut.model_validate(record)


@router.delete("/scout/wishlist/{item_id}")
def delete_scout_wishlist_item(item_id: int, db: Session = Depends(get_db)) -> dict[str, int]:
    target = db.get(ScoutWishlistItem, item_id)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Wishlist item {item_id} tidak ditemukan.")
    db.delete(target)
    db.commit()
    return {"deleted_id": item_id}


def _build_local_scout_recommendation(
    squad_players: list[Player],
    playstyle_filter: str | None,
    position_filter: str | None,
    query: str | None,
) -> ScoutRecommendResponse:
    owned_names = {p.name.lower().strip() for p in squad_players}
    has_anchor = any("anchor man" in p.playstyle.lower() for p in squad_players)
    has_buildup_cb = any(p.primary_position == "CB" and "build up" in p.playstyle.lower() for p in squad_players)
    has_supersub = any(bool(p.is_supersub) for p in squad_players)

    if not has_anchor:
        gap_headline = "DMF Anchor Man - Tinggi >185cm, Def. Awareness >90"
        gap_reason = "Skuad Anda belum memiliki DMF Anchor Man murni untuk menahan transisi cepat di poros tengah."
    elif not has_buildup_cb:
        gap_headline = "CB Build Up - Cepat & Tenang Mengalirkan Bola"
        gap_reason = "Pasangkan bek Build Up dengan bek Destroyer agar garis pertahanan tidak mudah ditembus through-ball."
    elif not has_supersub:
        gap_headline = "Penyerang Super-sub - Pengubah Laga Menit 60+"
        gap_reason = "Tambahkan penyerang berstatus Super-sub untuk menaikkan efektivitas penyelesaian akhir di babak kedua."
    else:
        gap_headline = "Pelapis Rotasi Lini Inti & Spesialis Playstyle"
        gap_reason = "Struktur inti skuad sudah seimbang. Rekomendasi berikut menambal kedalaman bangku cadangan dan kondisi Live Update."

    q = (query or "").strip().lower()
    style_f = (playstyle_filter or "").strip().lower()
    pos_f = (position_filter or "").strip().upper()

    filtered: list[ScoutCandidateRecommendation] = []
    for raw in CURATED_SCOUT_POOL:
        name = str(raw["player_name"])
        if name.lower() in owned_names:
            continue
        if style_f and style_f != "semua" and style_f not in str(raw["playstyle"]).lower():
            continue
        if pos_f and pos_f != "ALL" and pos_f != str(raw["position"]).upper():
            continue
        if q and not (
            q in name.lower()
            or q in str(raw["playstyle"]).lower()
            or q in str(raw["position"]).lower()
        ):
            continue
        filtered.append(ScoutCandidateRecommendation.model_validate(raw))

    if not filtered:
        for raw in CURATED_SCOUT_POOL[:4]:
            if str(raw["player_name"]).lower() not in owned_names:
                filtered.append(ScoutCandidateRecommendation.model_validate(raw))

    return ScoutRecommendResponse(
        source="local_tactical",
        gap_headline=gap_headline,
        gap_reason=gap_reason,
        candidates=filtered[:5],
    )


@router.post("/scout/recommend", response_model=ScoutRecommendResponse)
async def recommend_scout_targets(
    payload: ScoutRecommendRequest,
    db: Session = Depends(get_db),
) -> ScoutRecommendResponse:
    squad_players = list(
        db.execute(select(Player).order_by(Player.overall_rating.desc())).scalars().all()
    )
    active_manager = db.execute(select(Manager).where(Manager.is_active.is_(True))).scalar_one_or_none()

    if settings.is_gemini_configured and len(squad_players) > 0:
        try:
            return await asyncio.to_thread(
                generate_scout_recommendations_with_gemini,
                squad_players=squad_players,
                playstyle_filter=payload.playstyle_filter,
                position_filter=payload.position_filter,
                query=payload.query,
                active_manager=active_manager,
            )
        except (GeminiConfigurationError, GeminiAnalysisError):
            pass

    return _build_local_scout_recommendation(
        squad_players=squad_players,
        playstyle_filter=payload.playstyle_filter,
        position_filter=payload.position_filter,
        query=payload.query,
    )
