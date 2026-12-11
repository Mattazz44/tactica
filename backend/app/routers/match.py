import asyncio
from collections import defaultdict
import json
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Manager, MatchReport, Player
from app.schemas import (
    AnalyticsSummary,
    HalfTimeAdjustResponse,
    HalfTimeInstructionChange,
    HalfTimeSubstitution,
    LineupSwapUpdateRequest,
    MatchReportListResponse,
    MatchResultUpdateRequest,
    OpponentMatchupStat,
    TacticalAnalysisGeminiSchema,
    TacticalAnalysisResponse,
)
from app.services.gemini_service import (
    GeminiAnalysisError,
    GeminiConfigurationError,
    ImageValidationError,
    analyze_half_time_with_gemini,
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
        opponent_formation=report.opponent_formation,
        opponent_playstyle=report.opponent_playstyle,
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

    opponent_matchups: list[OpponentMatchupStat] = []
    if logged_count > 0:
        opp_buckets: dict[tuple[str, str], list[MatchReport]] = defaultdict(list)
        for r in logged:
            if r.opponent_formation or r.opponent_playstyle:
                opp_form = (r.opponent_formation or "Lainnya").strip()
                opp_style = (r.opponent_playstyle or "Standard").strip()
                opp_buckets[(opp_form, opp_style)].append(r)

        for (opp_form, opp_style), grp in opp_buckets.items():
            m_total = len(grp)
            m_w = sum(1 for x in grp if x.match_result == "Win")
            m_d = sum(1 for x in grp if x.match_result == "Draw")
            m_l = sum(1 for x in grp if x.match_result == "Loss")
            m_wr = round((m_w / m_total) * 100.0, 1)

            counter_stats: dict[tuple[str, str], dict[str, int]] = defaultdict(lambda: {"w": 0, "n": 0})
            for x in grp:
                key = (x.recommended_formation, x.recommended_playstyle)
                counter_stats[key]["n"] += 1
                if x.match_result == "Win":
                    counter_stats[key]["w"] += 1

            best_cf, best_cs = None, None
            if counter_stats:
                (best_cf, best_cs), _ = max(
                    counter_stats.items(),
                    key=lambda kv: (kv[1]["w"], kv[1]["w"] / kv[1]["n"], kv[1]["n"]),
                )

            opponent_matchups.append(
                OpponentMatchupStat(
                    opponent_label=f"{opp_form} {opp_style}",
                    opponent_formation=opp_form,
                    opponent_playstyle=opp_style,
                    matches=m_total,
                    wins=m_w,
                    draws=m_d,
                    losses=m_l,
                    win_rate=m_wr,
                    best_counter_formation=best_cf,
                    best_counter_playstyle=best_cs,
                )
            )
        opponent_matchups.sort(key=lambda item: (-item.matches, item.win_rate))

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
        opponent_matchups=opponent_matchups[:5],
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

    active_manager = db.execute(select(Manager).where(Manager.is_active.is_(True))).scalar_one_or_none()

    try:
        analysis = await asyncio.to_thread(
            analyze_match_with_squad,
            match_stats_images=prepared_stats,
            gameplay_images=prepared_gameplay,
            squad_players=squad_players,
            notes=notes,
            active_manager=active_manager,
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

    active_manager = db.execute(select(Manager).where(Manager.is_active.is_(True))).scalar_one_or_none()

    try:
        analysis = await asyncio.to_thread(
            quick_scout_opponent_with_squad,
            opponent_image=prepared_img,
            squad_players=squad_players,
            notes=notes,
            active_manager=active_manager,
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
    if payload.opponent_formation is not None:
        report.opponent_formation = payload.opponent_formation.strip() or None
    if payload.opponent_playstyle is not None:
        report.opponent_playstyle = payload.opponent_playstyle.strip() or None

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
    if payload.recommended_formation:
        clean_form = payload.recommended_formation.strip()
        parsed.recommended_formation = clean_form
        report.recommended_formation = clean_form
    if payload.recommended_playstyle:
        parsed.recommended_team_playstyle.playstyle = payload.recommended_playstyle
        report.recommended_playstyle = payload.recommended_playstyle
    if payload.individual_instructions is not None:
        parsed.individual_instructions = payload.individual_instructions
    report.payload_json = parsed.model_dump_json()

    db.commit()
    db.refresh(report)
    return _report_to_response(report)


def _build_local_half_time_plan(
    match_state: str,
    score_line: str,
    current_formation: str,
    current_playstyle: str,
    squad_players: list[Player],
    current_xi: list[dict],
    current_bench: list[dict],
) -> HalfTimeAdjustResponse:
    xi_names = {str(p.get("player_name", "")).lower() for p in current_xi}
    if current_bench:
        bench_pool = list(current_bench)
    else:
        bench_pool = [
            {
                "player_name": p.name,
                "position_slot": p.primary_position,
                "playstyle": p.playstyle,
                "overall_rating": p.overall_rating,
                "is_supersub": bool(p.is_supersub),
            }
            for p in squad_players
            if p.name.lower() not in xi_names
        ]

    def _find_starter(preferred_slots: list[str], fallback_idx: int) -> dict:
        for slot in preferred_slots:
            for s in current_xi:
                if str(s.get("position_slot", "")).upper() == slot:
                    return s
        if current_xi:
            return current_xi[min(fallback_idx, len(current_xi) - 1)]
        if squad_players:
            p = squad_players[min(fallback_idx, len(squad_players) - 1)]
            return {"player_name": p.name, "position_slot": p.primary_position, "playstyle": p.playstyle}
        return {"player_name": "Starter", "position_slot": preferred_slots[0], "playstyle": "Standard"}

    subs: list[HalfTimeSubstitution] = []
    used_sub_names: set[str] = set()

    def _pick_sub(preferred_positions: list[str], prioritize_supersub: bool = True) -> dict | None:
        candidates = [b for b in bench_pool if str(b.get("player_name", "")).lower() not in used_sub_names]
        if not candidates:
            return None
        candidates.sort(
            key=lambda b: (
                1 if str(b.get("position_slot", "")).upper() in preferred_positions else 0,
                1 if (prioritize_supersub and b.get("is_supersub")) else 0,
                int(b.get("overall_rating", 85)),
            ),
            reverse=True,
        )
        chosen = candidates[0]
        used_sub_names.add(str(chosen.get("player_name", "")).lower())
        return chosen

    if match_state == "winning":
        mentality = "Defensive (-1 Blue Bar) mulai menit 70"
        headline = f"Amankan keunggulan {score_line}: rapatkan poros tengah dan manfaatkan serangan balik segar."
        plan_targets = [
            (["DMF", "LCMF", "RCMF", "CMF"], ["DMF", "CMF", "CB"], "Menit 65+", "Menambah energi pressing dan menutup ruang antar-lini."),
            (["LB", "RB", "LCB", "RCB"], ["CB", "RB", "LB", "DMF"], "Menit 70+", "Menyegarkan lini belakang menghadapi gempuran menit akhir."),
            (["LWF", "RWF", "CF"], ["LWF", "RWF", "CF"], "Menit 68+", "Outlet serangan balik segar agar lawan tidak berani naik total."),
        ]
        inst_changes = [
            HalfTimeInstructionChange(
                action="Aktifkan",
                instruction_type="Defensive",
                player_name=str(_find_starter(["LB", "RB"], 1).get("player_name")),
                reason="Tahan bek sayap ofensif tetap di belakang untuk membentuk empat bek rapat.",
            ),
            HalfTimeInstructionChange(
                action="Aktifkan",
                instruction_type="Anchoring",
                player_name=str(_find_starter(["DMF", "LDMF", "CMF"], 5).get("player_name")),
                reason="Kunci poros tengah agar umpan terobosan lawan selalu terpotong.",
            ),
        ]
        tips = [
            "Jangan memaksakan umpan vertikal berisiko di area sendiri; manfaatkan sisi sayap untuk buang tekanan.",
            "Tahan tombol Match-Up dengan gelandang bertahan daripada menarik bek tengah keluar garis.",
            "Masukkan Super-sub cepat setelah menit 65 untuk mengancam ruang kosong di belakang garis tinggi lawan.",
        ]
    elif match_state == "losing":
        mentality = "Attacking (+1 Red Bar) sejak menit 55"
        headline = f"Kejar ketertinggalan {score_line}: aktifkan Super-sub lini depan lebih awal dan lebarkan serangan."
        plan_targets = [
            (["CF", "LCF", "RCF"], ["CF", "SS"], "Menit 55+", "Aktifkan boost Super-sub untuk penyelesaian klinis di kotak penalti."),
            (["LWF", "RWF"], ["LWF", "RWF", "AMF"], "Menit 58+", "Kecepatan segar menghancurkan stamina bek sayap lawan yang menurun."),
            (["LCMF", "RCMF", "AMF", "CMF"], ["AMF", "CMF"], "Menit 62+", "Menambah pasokan umpan terobosan dan tusukan lini kedua."),
        ]
        inst_changes = [
            HalfTimeInstructionChange(
                action="Aktifkan",
                instruction_type="Counter Target",
                player_name=str(_find_starter(["CF", "LWF", "RWF"], 10).get("player_name")),
                reason="Jaga ujung tombak tetap di garis tinggi agar setiap rebound langsung jadi peluang.",
            ),
            HalfTimeInstructionChange(
                action="Aktifkan",
                instruction_type="Offensive",
                player_name=str(_find_starter(["RB", "LB", "LCMF"], 4).get("player_name")),
                reason="Ciptakan overload di sisi sayap untuk membuka celah umpan tarik.",
            ),
        ]
        tips = [
            "Segera masukkan dua penyerang Super-sub di menit 55-60 sebelum lawan menutup blok rendah.",
            "Hindari memaksa kombinasi 1-2 lurus di tengah; gunakan switch bola diagonal ke sisi lemah lawan.",
            "Aktifkan one-two pass (L1 + X) dari gelandang ke kotak penalti untuk memancing bek lawan keluar.",
        ]
    else:
        mentality = "Balanced -> Attacking (+1) menit 65 jika masih buntu"
        headline = f"Pecah kebuntuan {score_line}: masukkan pembeda Super-sub menit 60 dan ubah ritme sisi sayap."
        plan_targets = [
            (["CF", "LWF", "RWF"], ["CF", "LWF", "RWF"], "Menit 60+", "Energi Super-sub mematahkan pertahanan lawan yang mulai lelah."),
            (["RWF", "LWF", "AMF"], ["RWF", "LWF", "AMF"], "Menit 62+", "Menambah variasi dribel 1v1 dan tembakan melengkung dari half-space."),
            (["LCMF", "RCMF", "CMF"], ["CMF", "AMF", "DMF"], "Menit 68+", "Segarkan lini tengah agar kontrol bola dan umpan kunci tetap presisi."),
        ]
        inst_changes = [
            HalfTimeInstructionChange(
                action="Aktifkan",
                instruction_type="Counter Target",
                player_name=str(_find_starter(["CF"], 10).get("player_name")),
                reason="Pertahankan ancaman vertikal tanpa menguras stamina striker saat bertahan.",
            ),
            HalfTimeInstructionChange(
                action="Aktifkan",
                instruction_type="Anchoring",
                player_name=str(_find_starter(["DMF", "LCMF"], 5).get("player_name")),
                reason="Jaga keseimbangan transisi saat kedua gelandang serang naik memecah kebuntuan.",
            ),
        ]
        tips = [
            "Ubah titik serangan dari tengah ke half-space sayap agar duet bek tengah lawan terpancing melebar.",
            "Gunakan Super-sub tepat menit 60 untuk memanfaatkan penurunan stamina lawan di 30 menit terakhir.",
            "Jangan terburu-buru menembak dari jarak jauh; cari extra pass di tepi kotak penalti.",
        ]

    for starter_slots, sub_positions, window, reason in plan_targets:
        sub_player = _pick_sub(sub_positions, prioritize_supersub=(match_state != "winning"))
        if not sub_player:
            continue
        starter = _find_starter(starter_slots, len(subs))
        subs.append(
            HalfTimeSubstitution(
                sub_out=str(starter.get("player_name")),
                sub_in=str(sub_player.get("player_name")),
                position_slot=str(starter.get("position_slot") or sub_player.get("position_slot") or "CF"),
                playstyle=str(sub_player.get("playstyle") or "Standard"),
                minute_window=window,
                is_supersub=bool(sub_player.get("is_supersub")),
                reason=reason,
            )
        )

    # Ensure individual instructions reference the incoming substitute if that starter is subbed off
    sub_out_map = {s.sub_out.lower(): s.sub_in for s in subs}
    inst_changes = [
        HalfTimeInstructionChange(
            action=chg.action,
            instruction_type=chg.instruction_type,
            player_name=sub_out_map.get(chg.player_name.lower(), chg.player_name),
            reason=chg.reason,
        )
        for chg in inst_changes
    ]

    return HalfTimeAdjustResponse(
        source="local_tactical",
        match_state=match_state,
        score_line=score_line,
        mentality_advice=mentality,
        headline_verdict=headline,
        substitutions=subs,
        instruction_changes=inst_changes,
        quick_tips=tips,
    )


@router.post("/half-time-adjust", response_model=HalfTimeAdjustResponse, status_code=status.HTTP_200_OK)
async def half_time_quick_adjust(
    match_state: str = Form("drawing"),
    score_line: str = Form("0-0"),
    current_formation: str = Form("4-3-3"),
    current_playstyle: str = Form("Long Ball Counter"),
    current_xi_json: str | None = Form(default=None),
    current_bench_json: str | None = Form(default=None),
    stats_image: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
) -> HalfTimeAdjustResponse:
    safe_state = match_state if match_state in ("winning", "drawing", "losing") else "drawing"
    clean_score = (score_line or "0-0").strip()[:12]
    squad_players = list(
        db.execute(select(Player).order_by(Player.overall_rating.desc(), Player.name.asc())).scalars().all()
    )
    active_manager = db.execute(select(Manager).where(Manager.is_active.is_(True))).scalar_one_or_none()

    current_xi = []
    current_bench = []
    try:
        if current_xi_json:
            parsed_xi = json.loads(current_xi_json)
            if isinstance(parsed_xi, list):
                current_xi = parsed_xi
    except ValueError:
        pass
    try:
        if current_bench_json:
            parsed_bench = json.loads(current_bench_json)
            if isinstance(parsed_bench, list):
                current_bench = parsed_bench
    except ValueError:
        pass

    prepared_stats = None
    if stats_image is not None and stats_image.filename:
        raw_bytes = await stats_image.read()
        if raw_bytes:
            try:
                prepared_stats = validate_and_prepare_image(
                    stats_image.filename, stats_image.content_type, raw_bytes
                )
            except ImageValidationError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

    # When an HT stats screenshot is provided and Gemini is configured, enrich with Vision AI!
    if prepared_stats is not None and settings.is_gemini_configured and len(squad_players) >= 4:
        try:
            return await asyncio.to_thread(
                analyze_half_time_with_gemini,
                match_state=safe_state,
                score_line=clean_score,
                current_formation=current_formation,
                current_playstyle=current_playstyle,
                squad_players=squad_players,
                stats_image=prepared_stats,
                active_manager=active_manager,
            )
        except (GeminiConfigurationError, GeminiAnalysisError):
            pass

    return _build_local_half_time_plan(
        match_state=safe_state,
        score_line=clean_score,
        current_formation=current_formation,
        current_playstyle=current_playstyle,
        squad_players=squad_players,
        current_xi=current_xi,
        current_bench=current_bench,
    )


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
