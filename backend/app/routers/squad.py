import asyncio

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Player
from app.schemas import (
    PlayerDeleteResponse,
    PlayerOut,
    PlayerQuickUpdateRequest,
    PlayerUpsertRequest,
    SquadListResponse,
    SquadRefreshImagesResponse,
    SquadUploadResponse,
    VALID_POSITIONS,
)
from app.services.gemini_service import (
    GeminiAnalysisError,
    GeminiConfigurationError,
    ImageValidationError,
    NoPlayersDetectedError,
    extract_squad_from_images,
    normalize_name,
    normalize_skills_and_supersub,
    validate_and_prepare_image,
)
from app.services.image_search_service import (
    cache_player_avatar,
    fetch_player_image,
    prime_full_name_cache,
    save_uploaded_avatar,
)

router = APIRouter(prefix="/api/squad", tags=["squad"])


def upsert_player_record(
    db: Session,
    name: str,
    overall_rating: int,
    primary_position: str,
    playstyle: str,
    key_strengths: str,
    skills: list[str] | None = None,
    is_supersub: bool = False,
    live_form: str = "B",
    image_url: str | None = None,
    preserve_existing_supersub: bool = False,
) -> tuple[Player, bool]:
    norm = normalize_name(name)
    if not norm:
        raise HTTPException(status_code=400, detail="Player name must contain alphanumeric characters.")

    clean_image_url = image_url.strip() if image_url and image_url.strip() else None
    clean_form = live_form.upper() if live_form and live_form.upper() in ("A", "B", "C", "D", "E") else "B"

    existing = db.execute(select(Player).where(Player.normalized_name == norm)).scalar_one_or_none()
    if existing:
        merged_super = (bool(existing.is_supersub) or is_supersub) if preserve_existing_supersub else is_supersub
        raw_skills = list(skills or [])
        if preserve_existing_supersub and not raw_skills:
            raw_skills = existing.skills
        norm_skills, final_super = normalize_skills_and_supersub(raw_skills, merged_super)

        existing.name = name.strip()
        existing.overall_rating = overall_rating
        existing.primary_position = primary_position
        existing.playstyle = playstyle.strip()
        existing.key_strengths = key_strengths.strip()
        existing.skills = norm_skills
        existing.is_supersub = final_super
        if not preserve_existing_supersub or not existing.live_form:
            existing.live_form = clean_form
        if clean_image_url is not None:
            existing.image_url = clean_image_url
        db.flush()
        return existing, False

    norm_skills, final_super = normalize_skills_and_supersub(skills, is_supersub)
    player = Player(
        name=name.strip(),
        normalized_name=norm,
        overall_rating=overall_rating,
        primary_position=primary_position,
        playstyle=playstyle.strip(),
        key_strengths=key_strengths.strip(),
        image_url=clean_image_url,
        is_supersub=final_super,
        live_form=clean_form,
    )
    player.skills = norm_skills
    db.add(player)
    db.flush()
    return player, True


async def _populate_missing_player_images(players: list[Player]) -> int:
    """Fetch portraits concurrently for players that do not yet have an image_url."""
    missing = [p for p in players if not (p.image_url and p.image_url.strip())]
    if not missing:
        return 0

    await prime_full_name_cache([p.name for p in missing])
    semaphore = asyncio.Semaphore(3)

    async def _fetch_one(record: Player) -> tuple[Player, str | None]:
        async with semaphore:
            remote_url = await fetch_player_image(record.name)
            if not remote_url:
                return record, None
            cached_url = await cache_player_avatar(record.name, remote_url)
            return record, cached_url or remote_url

    results = await asyncio.gather(*(_fetch_one(p) for p in missing))
    updated = 0
    for record, fetched_url in results:
        if fetched_url:
            record.image_url = fetched_url
            updated += 1
    return updated


@router.post("/upload", response_model=SquadUploadResponse, status_code=status.HTTP_200_OK)
async def upload_squad_screenshots(
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
) -> SquadUploadResponse:
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one squad screenshot.")
    if len(files) > 10:
        raise HTTPException(status_code=400, detail="Upload at most 10 squad screenshots per batch.")

    prepared_images = []
    for upload in files:
        raw_bytes = await upload.read()
        try:
            prepared_images.append(
                validate_and_prepare_image(
                    upload.filename or "screenshot.png",
                    upload.content_type,
                    raw_bytes,
                    enhance_ocr=True,
                )
            )
        except ImageValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        extracted = await asyncio.to_thread(extract_squad_from_images, prepared_images)
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except NoPlayersDetectedError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except GeminiAnalysisError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    created_count = 0
    updated_count = 0
    saved_players: list[Player] = []

    for item in extracted:
        record, was_created = upsert_player_record(
            db=db,
            name=item.name,
            overall_rating=item.overall_rating,
            primary_position=item.primary_position,
            playstyle=item.playstyle,
            key_strengths=item.key_strengths,
            skills=item.skills,
            is_supersub=item.is_supersub,
            live_form=item.live_form,
            preserve_existing_supersub=True,
        )
        if was_created:
            created_count += 1
        else:
            updated_count += 1
        saved_players.append(record)

    await _populate_missing_player_images(saved_players)

    db.commit()
    for record in saved_players:
        db.refresh(record)

    squad_total = db.execute(select(func.count(Player.id))).scalar_one()
    no_name_warning = any(not getattr(item, "name_text_visible", True) for item in extracted)
    uncertain_players = [
        item.name
        for item in extracted
        if not getattr(item, "name_text_visible", True) and getattr(item, "confidence", "high") != "high"
    ]

    return SquadUploadResponse(
        created_count=created_count,
        updated_count=updated_count,
        squad_total=squad_total,
        no_name_warning=no_name_warning,
        uncertain_players=uncertain_players,
        extracted_players=[PlayerOut.model_validate(p) for p in saved_players],
    )


@router.post("/refresh-images", response_model=SquadRefreshImagesResponse, status_code=status.HTTP_200_OK)
async def refresh_missing_player_images(
    force: bool = Query(default=False, description="When true, re-fetch and locally cache portraits for all players."),
    db: Session = Depends(get_db),
) -> SquadRefreshImagesResponse:
    all_players = list(
        db.execute(select(Player).order_by(Player.overall_rating.desc(), Player.name.asc())).scalars().all()
    )
    if force:
        for p in all_players:
            if p.image_url and not p.image_url.startswith("/api/avatars/"):
                p.image_url = None
    missing = [p for p in all_players if not (p.image_url and p.image_url.strip())]
    updated_count = await _populate_missing_player_images(missing)

    if updated_count > 0:
        db.commit()
        for record in missing:
            db.refresh(record)

    return SquadRefreshImagesResponse(
        checked_count=len(missing),
        updated_count=updated_count,
        failed_count=len(missing) - updated_count,
        squad_total=len(all_players),
        players=[PlayerOut.model_validate(p) for p in all_players],
    )


@router.post("", response_model=PlayerOut, status_code=status.HTTP_200_OK)
async def upsert_single_player(
    payload: PlayerUpsertRequest,
    db: Session = Depends(get_db),
) -> PlayerOut:
    record, _ = upsert_player_record(
        db=db,
        name=payload.name,
        overall_rating=payload.overall_rating,
        primary_position=payload.primary_position,
        playstyle=payload.playstyle,
        key_strengths=payload.key_strengths,
        skills=payload.skills,
        is_supersub=payload.is_supersub,
        live_form=payload.live_form,
        image_url=payload.image_url,
        preserve_existing_supersub=False,
    )
    if not (record.image_url and record.image_url.strip()):
        fetched_url = await fetch_player_image(record.name)
        if fetched_url:
            record.image_url = await cache_player_avatar(record.name, fetched_url) or fetched_url

    db.commit()
    db.refresh(record)
    return PlayerOut.model_validate(record)


@router.patch("/{player_id}", response_model=PlayerOut)
async def quick_update_player(
    player_id: int,
    payload: PlayerQuickUpdateRequest,
    db: Session = Depends(get_db),
) -> PlayerOut:
    player = db.get(Player, player_id)
    if player is None:
        raise HTTPException(status_code=404, detail=f"Player with id {player_id} was not found.")

    name_changed = False
    if payload.name is not None:
        clean_name = payload.name.strip()
        new_norm = normalize_name(clean_name)
        if not new_norm:
            raise HTTPException(status_code=400, detail="Player name cannot be empty.")
        conflict = db.execute(
            select(Player).where(Player.normalized_name == new_norm, Player.id != player_id)
        ).scalar_one_or_none()
        if conflict is not None:
            raise HTTPException(
                status_code=409,
                detail=f"Another player named '{conflict.name}' already exists in your squad.",
            )
        name_changed = player.name != clean_name
        player.name = clean_name
        player.normalized_name = new_norm

    if payload.overall_rating is not None:
        player.overall_rating = payload.overall_rating
    if payload.primary_position is not None:
        player.primary_position = payload.primary_position
    if payload.playstyle is not None:
        player.playstyle = payload.playstyle.strip()
    if payload.key_strengths is not None:
        player.key_strengths = payload.key_strengths.strip()
    if payload.live_form is not None:
        player.live_form = payload.live_form

    if payload.image_url is not None:
        cleaned_img = payload.image_url.strip()
        if cleaned_img:
            player.image_url = await cache_player_avatar(player.name, cleaned_img) or cleaned_img
        else:
            player.image_url = None
    elif name_changed:
        fetched_url = await fetch_player_image(player.name)
        player.image_url = (
            await cache_player_avatar(player.name, fetched_url) or fetched_url
            if fetched_url
            else None
        )

    if payload.skills is not None or payload.is_supersub is not None:
        base_skills = payload.skills if payload.skills is not None else player.skills
        if payload.is_supersub is False:
            base_skills = [s for s in base_skills if s.lower() != "super-sub"]
        target_super = payload.is_supersub if payload.is_supersub is not None else bool(player.is_supersub)
        norm_skills, final_super = normalize_skills_and_supersub(base_skills, target_super)
        player.skills = norm_skills
        player.is_supersub = final_super

    db.commit()
    db.refresh(player)
    return PlayerOut.model_validate(player)


@router.get("", response_model=SquadListResponse)
def list_squad_players(
    position: str | None = Query(default=None, description="Filter by primary position (e.g. CF, DMF, CB)."),
    search: str | None = Query(default=None, description="Optional search across name, playstyle, or skills."),
    supersub_only: bool = Query(default=False, description="Filter to players tagged as Super-sub."),
    db: Session = Depends(get_db),
) -> SquadListResponse:
    all_players = db.execute(
        select(Player).order_by(Player.overall_rating.desc(), Player.name.asc())
    ).scalars().all()

    position_counts = {pos: 0 for pos in VALID_POSITIONS}
    supersub_count = 0
    for player in all_players:
        if player.primary_position in position_counts:
            position_counts[player.primary_position] += 1
        if player.is_supersub:
            supersub_count += 1

    filtered = list(all_players)
    if supersub_only:
        filtered = [p for p in filtered if p.is_supersub]

    if position and position.upper() != "ALL":
        pos_upper = position.upper()
        if pos_upper not in VALID_POSITIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported position '{position}'. Valid positions: {', '.join(VALID_POSITIONS)}.",
            )
        filtered = [p for p in filtered if p.primary_position == pos_upper]

    if search and search.strip():
        needle = search.strip().lower()
        filtered = [
            p
            for p in filtered
            if needle in p.name.lower()
            or needle in p.playstyle.lower()
            or needle in p.key_strengths.lower()
            or any(needle in s.lower() for s in p.skills)
        ]

    return SquadListResponse(
        total=len(all_players),
        filtered_count=len(filtered),
        supersub_count=supersub_count,
        position_counts=position_counts,
        players=[PlayerOut.model_validate(p) for p in filtered],
    )


@router.post("/{player_id}/avatar", response_model=PlayerOut, status_code=status.HTTP_200_OK)
async def upload_player_avatar(
    player_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> PlayerOut:
    player = db.get(Player, player_id)
    if player is None:
        raise HTTPException(status_code=404, detail=f"Player with id {player_id} was not found.")

    raw_bytes = await file.read()
    try:
        avatar_url = await asyncio.to_thread(save_uploaded_avatar, player.name, raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    player.image_url = avatar_url
    db.commit()
    db.refresh(player)
    return PlayerOut.model_validate(player)


@router.delete("/{player_id}", response_model=PlayerDeleteResponse)
def delete_squad_player(
    player_id: int,
    db: Session = Depends(get_db),
) -> PlayerDeleteResponse:
    player = db.get(Player, player_id)
    if player is None:
        raise HTTPException(status_code=404, detail=f"Player with id {player_id} was not found.")

    deleted_name = player.name
    db.delete(player)
    db.commit()

    remaining_total = db.execute(select(func.count(Player.id))).scalar_one()
    return PlayerDeleteResponse(
        deleted_id=player_id,
        deleted_name=deleted_name,
        remaining_total=remaining_total,
    )
