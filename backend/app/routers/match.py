import asyncio
from collections import defaultdict
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import MatchReport, Player
from app.schemas import (
    AnalyticsSummary,
    LineupSwapUpdateRequest,
    MatchReportListResponse,
    MatchResultUpdateRequest,
    TacticalAnalysisGeminiSchema,
    TacticalAnalysisResponse,
)
from app.services.gemini_service import (
    GeminiAnalysisError,
    GeminiConfigurationError,
    ImageValidationError,
    analyze_match_with_squad,
    quick_scout_opponent_with_squad,
    validate_and_prepare_image,
)

router = APIRouter(prefix="/api", tags=["match-analysis"])


def _report_to_response(report: MatchReport) -> TacticalAnalysisResponse:
    parsed = TacticalAnalysisGeminiSchema.model_validate_json(report.payload_json)
    mode_val = report.analysis_mode if report.analysis_mode in ("full", "quick_scout") else "full"
    result_val = report.match_result if report.match_result in ("Win", "Draw", "Loss") else None
    return TacticalAnalysisResponse(
        report_id=report.id,
        analysis_mode=mode_val,
        created_at=report.created_at,
        squad_size_used=report.squad_size_used,
        notes=report.notes,
        match_result=result_val,
        score_for=report.score_for,
        score_against=report.score_against,
        result_notes=report.result_notes,
        **parsed.model_dump(),
    )


def _compute_analytics(rows: list[MatchReport]) -> AnalyticsSummary:
    total_reports = len(rows)
    logged = [r for r in rows if r.match_result in ("Win", "Draw", "Loss")]
    logged_count = len(logged)
    wins = sum(1 for r in logged if r.match_result == "Win")
    draws = sum(1 for r in logged if r.match_result == "Draw")
    losses = sum(1 for r in logged if r.match_result == "Loss")
    win_rate = round((wins / logged_count) * 100.0, 1) if logged_count > 0 else None

    best_formation: str | None = None
    best_formation_record: str | None = None
    best_playstyle: str | None = None
    best_playstyle_record: str | None = None

    if logged_count > 0:
        form_stats: dict[str, dict[str, int]] = defaultdict(lambda: {"w": 0, "d": 0, "l": 0, "n": 0})
        style_stats: dict[str, dict[str, int]] = defaultdict(lambda: {"w": 0, "d": 0, "l": 0, "n": 0})

        for r in logged:
            f_entry = form_stats[r.recommended_formation]
            s_entry = style_stats[r.recommended_playstyle]
            f_entry["n"] += 1
            s_entry["n"] += 1
            if r.match_result == "Win":
                f_entry["w"] += 1
                s_entry["w"] += 1
            elif r.match_result == "Draw":
                f_entry["d"] += 1
                s_entry["d"] += 1
            else:
                f_entry["l"] += 1
                s_entry["l"] += 1

        # Rank by wins first, then win percentage, then total matches played.
        top_form, f_val = max(
            form_stats.items(),
            key=lambda kv: (kv[1]["w"], kv[1]["w"] / kv[1]["n"], kv[1]["n"]),
        )
        f_wr = round((f_val["w"] / f_val["n"]) * 100)
        best_formation = top_form
        best_formation_record = f"{f_val['w']}W-{f_val['d']}D-{f_val['l']}L ({f_wr}%)"

        top_style, s_val = max(
            style_stats.items(),
            key=lambda kv: (kv[1]["w"], kv[1]["w"] / kv[1]["n"], kv[1]["n"]),
        )
        s_wr = round((s_val["w"] / s_val["n"]) * 100)
        best_playstyle = top_style
        best_playstyle_record = f"{s_val['w']}W-{s_val['d']}D-{s_val['l']}L ({s_wr}%)"
    elif total_reports > 0:
        form_counts: dict[str, int] = defaultdict(int)
        style_counts: dict[str, int] = defaultdict(int)
        for r in rows:
            form_counts[r.recommended_formation] += 1
            style_counts[r.recommended_playstyle] += 1

        top_form, f_n = max(form_counts.items(), key=lambda kv: kv[1])
        best_formation = top_form
        best_formation_record = f"{f_n}x recommended (no results logged)"

        top_style, s_n = max(style_counts.items(), key=lambda kv: kv[1])
        best_playstyle = top_style
        best_playstyle_record = f"{s_n}x recommended (no results logged)"

    return AnalyticsSummary(
        total_reports=total_reports,
        logged_matches=logged_count,
        wins=wins,
        draws=draws,
        losses=losses,
        win_rate=win_rate,
        most_effective_formation=best_formation,
        most_effective_formation_record=best_formation_record,
        best_team_playstyle=best_playstyle,
        best_team_playstyle_record=best_playstyle_record,
    )


def _load_validated_squad(db: Session) -> list[Player]:
    squad_players = db.execute(
        select(Player).order_by(Player.overall_rating.desc(), Player.name.asc())
    ).scalars().all()
    if len(squad_players) < 11:
        needed = 11 - len(squad_players)
        raise HTTPException(
            status_code=400,
            detail=(
                f"Your squad has {len(squad_players)} player(s). Add at least {needed} more player(s) "
                "in My Squad before running tactical analysis so Tactica can select a full Starting XI from your roster."
            ),
        )
    return list(squad_players)


@router.post("/analyze-match", response_model=TacticalAnalysisResponse, status_code=status.HTTP_200_OK)
async def analyze_match(
    match_stats_images: list[UploadFile] = File(...),
    gameplay_images: list[UploadFile] | None = File(default=None),
    notes: str | None = Form(default=None),
    db: Session = Depends(get_db),
) -> TacticalAnalysisResponse:
    if not match_stats_images:
        raise HTTPException(
            status_code=400,
            detail="Upload at least one Match Stats or opponent formation screenshot.",
        )
    if len(match_stats_images) > 5:
        raise HTTPException(status_code=400, detail="Upload at most 5 match stats screenshots.")

    valid_gameplay_uploads = [f for f in (gameplay_images or []) if f.filename]
    if len(valid_gameplay_uploads) > 3:
        raise HTTPException(status_code=400, detail="Upload at most 3 gameplay screenshots.")

    squad_players = _load_validated_squad(db)

    prepared_stats = []
    for upload in match_stats_images:
        raw_bytes = await upload.read()
        try:
            prepared_stats.append(
                validate_and_prepare_image(upload.filename or "match_stats.png", upload.content_type, raw_bytes)
            )
        except ImageValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    prepared_gameplay = []
    for upload in valid_gameplay_uploads:
        raw_bytes = await upload.read()
        try:
            prepared_gameplay.append(
                validate_and_prepare_image(upload.filename or "gameplay.png", upload.content_type, raw_bytes)
            )
        except ImageValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        analysis = await asyncio.to_thread(
            analyze_match_with_squad,
            match_stats_images=prepared_stats,
            gameplay_images=prepared_gameplay,
            squad_players=squad_players,
            notes=notes,
        )
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GeminiAnalysisError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    report = MatchReport(
        analysis_mode="full",
        recommended_formation=analysis.recommended_formation,
        recommended_playstyle=analysis.recommended_team_playstyle.playstyle,
        match_diagnosis=analysis.match_diagnosis,
        notes=notes.strip() if notes and notes.strip() else None,
        squad_size_used=len(squad_players),
        payload_json=analysis.model_dump_json(),
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    return _report_to_response(report)


@router.post("/quick-scout", response_model=TacticalAnalysisResponse, status_code=status.HTTP_200_OK)
async def quick_scout_pre_match(
    opponent_image: UploadFile = File(...),
    notes: str | None = Form(default=None),
    db: Session = Depends(get_db),
) -> TacticalAnalysisResponse:
    squad_players = _load_validated_squad(db)

    raw_bytes = await opponent_image.read()
    try:
        prepared_img = validate_and_prepare_image(
            opponent_image.filename or "opponent_gameplan.png",
            opponent_image.content_type,
            raw_bytes,
        )
    except ImageValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        analysis = await asyncio.to_thread(
            quick_scout_opponent_with_squad,
            opponent_image=prepared_img,
            squad_players=squad_players,
            notes=notes,
        )
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GeminiAnalysisError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    report = MatchReport(
        analysis_mode="quick_scout",
        recommended_formation=analysis.recommended_formation,
        recommended_playstyle=analysis.recommended_team_playstyle.playstyle,
        match_diagnosis=analysis.match_diagnosis,
        notes=notes.strip() if notes and notes.strip() else None,
        squad_size_used=len(squad_players),
        payload_json=analysis.model_dump_json(),
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    return _report_to_response(report)


@router.patch("/analyses/{report_id}/result", response_model=TacticalAnalysisResponse)
def update_match_result(
    report_id: int,
    payload: MatchResultUpdateRequest,
    db: Session = Depends(get_db),
) -> TacticalAnalysisResponse:
    report = db.get(MatchReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail=f"Match report {report_id} was not found.")

    report.match_result = payload.match_result
    report.score_for = payload.score_for
    report.score_against = payload.score_against
    report.result_notes = payload.result_notes.strip() if payload.result_notes and payload.result_notes.strip() else None

    db.commit()
    db.refresh(report)
    return _report_to_response(report)


@router.patch("/analyses/{report_id}/lineup", response_model=TacticalAnalysisResponse)
def update_report_lineup(
    report_id: int,
    payload: LineupSwapUpdateRequest,
    db: Session = Depends(get_db),
) -> TacticalAnalysisResponse:
    report = db.get(MatchReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail=f"Match report {report_id} was not found.")

    parsed = TacticalAnalysisGeminiSchema.model_validate_json(report.payload_json)
    parsed.starting_xi = payload.starting_xi
    parsed.super_subs = payload.super_subs
    report.payload_json = parsed.model_dump_json()

    db.commit()
    db.refresh(report)
    return _report_to_response(report)


@router.get("/analyses", response_model=MatchReportListResponse)
def list_saved_analyses(db: Session = Depends(get_db)) -> MatchReportListResponse:
    rows = db.execute(select(MatchReport).order_by(MatchReport.created_at.desc())).scalars().all()
    reports = [_report_to_response(row) for row in rows]
    analytics = _compute_analytics(list(rows))
    return MatchReportListResponse(total=len(reports), analytics=analytics, reports=reports)


@router.get("/analytics/summary", response_model=AnalyticsSummary)
def get_analytics_summary(db: Session = Depends(get_db)) -> AnalyticsSummary:
    rows = db.execute(select(MatchReport).order_by(MatchReport.created_at.desc())).scalars().all()
    return _compute_analytics(list(rows))


@router.delete("/analyses/{report_id}")
def delete_saved_analysis(report_id: int, db: Session = Depends(get_db)) -> dict[str, int]:
    report = db.get(MatchReport, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail=f"Match report {report_id} was not found.")
    db.delete(report)
    db.commit()
    return {"deleted_id": report_id}
