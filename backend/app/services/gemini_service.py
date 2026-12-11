import io
import json
import logging
import re
import time
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass

from google import genai
from google.genai import types
import httpx
from PIL import Image, ImageEnhance, ImageFilter, ImageOps, UnidentifiedImageError

from app.config import DEFAULT_GEMINI_FALLBACK_MODELS, settings
from app.models import Manager, Player
from app.schemas import (
    ExtractedPlayer,
    HalfTimeAdjustResponse,
    IndividualInstruction,
    ScoutRecommendResponse,
    SquadExtractionSchema,
    StartingXIPlayer,
    SuperSubRecommendation,
    TacticalAnalysisGeminiSchema,
)

MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_DIMENSION = 2560
MIN_UPSCALE_DIMENSION = 900

GEMINI_MODEL_FALLBACK_CHAIN: tuple[str, ...] = DEFAULT_GEMINI_FALLBACK_MODELS
MAX_RETRIES_PER_MODEL = 2
RETRY_BASE_DELAY_SECONDS = 1.0

logger = logging.getLogger(__name__)


class GeminiConfigurationError(RuntimeError):
    pass


class ImageValidationError(ValueError):
    pass


class GeminiAnalysisError(RuntimeError):
    pass


class NoPlayersDetectedError(ValueError):
    pass


@dataclass
class ImagePayload:
    filename: str
    content_type: str
    data: bytes


def normalize_name(name: str) -> str:
    decomposed = unicodedata.normalize("NFKD", name.strip())
    ascii_only = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    cleaned = re.sub(r"[^a-z0-9\s]", " ", ascii_only.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def validate_and_prepare_image(
    filename: str,
    content_type: str | None,
    raw_bytes: bytes,
    enhance_ocr: bool = True,
) -> ImagePayload:
    if not raw_bytes:
        raise ImageValidationError(f"Uploaded file '{filename}' is empty.")
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ImageValidationError(f"File '{filename}' exceeds the 15 MB limit.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as probe:
            probe.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise ImageValidationError(f"File '{filename}' is not a valid image.") from exc

    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            img = ImageOps.exif_transpose(opened).convert("RGB")
            width, height = img.size
            longest = max(width, height)

            if longest > MAX_DIMENSION:
                scale = MAX_DIMENSION / float(longest)
                new_size = (max(1, int(width * scale)), max(1, int(height * scale)))
                img = img.resize(new_size, Image.Resampling.LANCZOS)
            elif enhance_ocr and longest < MIN_UPSCALE_DIMENSION:
                scale = min(1.6, MIN_UPSCALE_DIMENSION / float(max(1, longest)))
                new_size = (max(1, int(width * scale)), max(1, int(height * scale)))
                img = img.resize(new_size, Image.Resampling.LANCZOS)

            if enhance_ocr:
                img = ImageEnhance.Contrast(img).enhance(1.08)
                img = img.filter(ImageFilter.UnsharpMask(radius=1.1, percent=125, threshold=3))

            out = io.BytesIO()
            pixel_count = img.size[0] * img.size[1]
            if pixel_count <= 2_200_000:
                img.save(out, format="PNG", optimize=True)
                resolved_mime = "image/png"
            else:
                # Disable chroma subsampling (subsampling=0) so small colored text edges stay sharp.
                img.save(out, format="JPEG", quality=94, subsampling=0)
                resolved_mime = "image/jpeg"

            prepared_bytes = out.getvalue()
    except OSError as exc:
        raise ImageValidationError(f"Could not process image '{filename}'.") from exc

    _ = content_type
    return ImagePayload(filename=filename, content_type=resolved_mime, data=prepared_bytes)


def _get_client() -> genai.Client:
    if not settings.is_gemini_configured:
        raise GeminiConfigurationError(
            "GEMINI_API_KEY is not configured. Copy .env.example to .env, add your Google AI Studio API key, and restart the backend."
        )
    return genai.Client(api_key=settings.gemini_api_key)


def _sanitize_text(text: str) -> str:
    return text.replace("\u2014", ", ").replace("\u2013", "-").strip()


def _is_retryable_overload_error(exc: Exception) -> bool:
    """Detect HTTP 503 (UNAVAILABLE) and HTTP 429 (RESOURCE_EXHAUSTED) or transient transport spikes."""
    if isinstance(exc, (httpx.TimeoutException, httpx.ConnectError, httpx.RemoteProtocolError)):
        return True

    code = getattr(exc, "code", None)
    if code in (429, 503):
        return True

    status_text = str(getattr(exc, "status", "") or "").upper()
    if status_text in ("UNAVAILABLE", "RESOURCE_EXHAUSTED"):
        return True

    msg = str(exc).upper()
    retry_tokens = (
        "503",
        "UNAVAILABLE",
        "429",
        "RESOURCE_EXHAUSTED",
        "HIGH DEMAND",
        "OVERLOADED",
        "TOO MANY REQUESTS",
    )
    return any(token in msg for token in retry_tokens)


def _is_fatal_auth_error(exc: Exception) -> bool:
    """Detect invalid API key errors where trying fallback models would also fail."""
    code = getattr(exc, "code", None)
    status_text = str(getattr(exc, "status", "") or "").upper()
    msg = str(exc).upper()
    return code == 401 or status_text == "UNAUTHENTICATED" or "API_KEY_INVALID" in msg


def generate_content_with_fallback(
    client: genai.Client,
    contents: list[object],
    schema_cls: type,
    temperature: float = 0.15,
    models: Sequence[str] | None = None,
    max_retries: int = MAX_RETRIES_PER_MODEL,
    base_delay: float = RETRY_BASE_DELAY_SECONDS,
):
    """
    Call client.models.generate_content with strict JSON schema output, automatic
    exponential backoff retry (1s, 2s) on 503/429 errors, and full model fallback chain.
    """
    model_chain = list(models or GEMINI_MODEL_FALLBACK_CHAIN)
    if not model_chain:
        raise GeminiAnalysisError("No Gemini models configured in fallback chain.")

    errors_by_model: dict[str, str] = {}

    for model_idx, model_name in enumerate(model_chain):
        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema_cls,
            temperature=temperature,
        )

        for attempt in range(max_retries + 1):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    # pyrefly: ignore[bad-argument-type]
                    contents=contents,
                    config=config,
                )
                parsed = _parse_structured_response(response, schema_cls)
                if model_idx > 0 or attempt > 0:
                    logger.info(
                        "Gemini request succeeded using model '%s' on attempt %d.",
                        model_name,
                        attempt + 1,
                    )
                return parsed
            except Exception as exc:
                if _is_fatal_auth_error(exc):
                    raise GeminiAnalysisError(
                        f"Gemini API authentication failed: {exc}"
                    ) from exc

                errors_by_model[model_name] = str(exc)

                if _is_retryable_overload_error(exc):
                    if attempt < max_retries:
                        delay = base_delay * (2 ** attempt)
                        logger.warning(
                            "Gemini model '%s' busy (503/429) on attempt %d/%d. Retrying in %.1fs...",
                            model_name,
                            attempt + 1,
                            max_retries + 1,
                            delay,
                        )
                        time.sleep(delay)
                        continue

                    logger.warning(
                        "Gemini model '%s' still unavailable after %d retries. Falling back to next model...",
                        model_name,
                        max_retries,
                    )
                    break

                logger.warning(
                    "Gemini model '%s' failed (%s). Falling back to next model in chain...",
                    model_name,
                    exc,
                )
                break

    summary = " | ".join(f"{m}: {err}" for m, err in errors_by_model.items())
    raise GeminiAnalysisError(
        f"All Gemini models in fallback chain ({', '.join(model_chain)}) failed to respond. Details: {summary}"
    )


def _generate_structured(
    client: genai.Client,
    contents: list[object],
    schema_cls: type,
    temperature: float = 0.15,
):
    return generate_content_with_fallback(
        client=client,
        contents=contents,
        schema_cls=schema_cls,
        temperature=temperature,
    )


def normalize_skills_and_supersub(skills: list[str] | None, is_supersub: bool) -> tuple[list[str], bool]:
    cleaned: list[str] = []
    seen: set[str] = set()
    detected_super = bool(is_supersub)

    for raw in skills or []:
        item = _sanitize_text(str(raw))
        if not item:
            continue
        low = item.lower().replace("_", "-")
        if low in ("super-sub", "supersub", "super sub", "pemain pengganti super"):
            detected_super = True
            item = "Super-sub"
            low = "super-sub"
        if low not in seen:
            seen.add(low)
            cleaned.append(item)

    if detected_super and "super-sub" not in seen:
        cleaned.insert(0, "Super-sub")
    elif not detected_super:
        cleaned = [s for s in cleaned if s.lower() != "super-sub"]

    return cleaned[:8], detected_super


def _create_pitch_zoom_crop(img_payload: ImagePayload) -> ImagePayload | None:
    """Create a 2x zoomed center-pitch PNG crop for landscape Game Plan screenshots so tiny faces and crests stay crisp."""
    try:
        with Image.open(io.BytesIO(img_payload.data)) as opened:
            img = opened.convert("RGB")
            w, h = img.size
            if w < 500 or h < 300 or w < int(h * 1.2):
                return None
            crop = img.crop((int(w * 0.15), 0, int(w * 0.85), h))
            target_w = min(1800, max(crop.width * 2, 1200))
            scale = target_w / float(max(1, crop.width))
            crop = crop.resize(
                (max(1, int(crop.width * scale)), max(1, int(crop.height * scale))),
                Image.Resampling.LANCZOS,
            )
            crop = ImageEnhance.Contrast(crop).enhance(1.06)
            crop = crop.filter(ImageFilter.UnsharpMask(radius=1.0, percent=120, threshold=2))
            buf = io.BytesIO()
            crop.save(buf, format="PNG", optimize=True)
            return ImagePayload(
                filename=f"{img_payload.filename} (center-zoom)",
                content_type="image/png",
                data=buf.getvalue(),
            )
    except OSError:
        return None


def extract_squad_from_images(images: list[ImagePayload]) -> list[ExtractedPlayer]:
    client = _get_client()

    prompt = (
        "You are an elite eFootball 2025/2026 OCR and player-card identification specialist supporting English and "
        "Indonesian menus (My Team / Tim Saya, Players / Daftar Pemain, Player Details, and Game Plan / Taktik Permainan).\n"
        "Inspect EVERY uploaded image closely (top to bottom, left to right) and extract EVERY distinct player card visible.\n"
        "STRICT IDENTIFICATION & ACCURACY RULES:\n"
        "1. WHEN PLAYER NAMES ARE PRINTED (My Team / Daftar Pemain): Read each name letter-by-letter, preserving authentic "
        "accents/diacritics (é, ü, ñ, ć, á, í, ó, ú, ø, š, ç, ğ) and spelling. Set name_text_visible=true and confidence='high'.\n"
        "2. WHEN NO PLAYER NAMES ARE PRINTED (Game Plan / Taktik Permainan pitch view): Use the zoomed crop image carefully!\n"
        "   - FIRST inspect the TINY CLUB CREST or COUNTRY FLAG at the bottom-left of each card:\n"
        "     * 'MRC' white crest = Madrid Chamartín B (Real Madrid)\n"
        "     * 'MDR' red-white-blue shield = Madrid Rosas RB (Atlético Madrid)\n"
        "     * Red-black vertical stripes = AC Milan; Blue-black stripes = Inter; Bavaria/Munich/PRAN classic crest = Bayern/Legend\n"
        "     * National flags: Spain, Germany, Austria, England, France, Brazil, Argentina, Netherlands, etc.\n"
        "   - SECOND inspect the card border (Gold = Epic/Legend, Green = POTW, Purple/Blue with 1-2 green booster hexagons = Show Time/Highlight/National).\n"
        "   - THIRD inspect hair color/style, jersey color, Captain 'C' badge, position slot, and exact OVR integer.\n"
        "   - NEVER contradict the visible club crest or flag (for example, an 'MRC' Real Madrid white jersey card CANNOT be a Barcelona player; an 'MDR' Atletico Madrid card CANNOT be a Newcastle player; a blond European Epic GK CANNOT be dark-haired Lev Yashin).\n"
        "   - Set name_text_visible=false and rate confidence honestly ('high', 'medium', or 'low').\n"
        "   - Return the footballer's full real name (e.g. 'Julián Álvarez', 'Fermín López', 'Dean Huijsen', 'David Alaba') rather than invented abbreviations.\n"
        "3. Extract overall_rating as an integer between 40 and 120.\n"
        "4. Map primary_position strictly to one of: CF, LWF, RWF, AMF, CMF, DMF, LB, RB, CB, GK. "
        "Map SS to CF or AMF; map LMF/RMF to LWF/RWF or CMF.\n"
        "5. Identify the authentic eFootball playstyle (Goal Poacher, Fox in the Box, Deep-Lying Forward, Target Man, "
        "Prolific Winger, Roaming Flank, Hole Player, Creative Playmaker, Classic No. 10, Box-to-Box, Anchor Man, "
        "Orchestrator, Destroyer, Build Up, Extra Frontman, Defensive Full-back, Offensive Full-back, Full-back Finisher, "
        "Offensive Goalkeeper, Defensive Goalkeeper).\n"
        "6. Extract 2 to 5 authentic eFootball player skills visible or signature to that player card.\n"
        "7. Set is_supersub to true if Super-sub (Pemain Pengganti Super) is visible or signature to the card.\n"
        "8. Write key_strengths as one concise analytical sentence without em dashes or hype.\n"
        "9. Deduplicate players appearing across the original image and its center zoom crop. Return an empty list only if no eFootball players exist."
    )

    contents: list[object] = [prompt]
    for idx, img in enumerate(images, start=1):
        contents.append(f"Squad image {idx} ({img.filename}):")
        contents.append(types.Part.from_bytes(data=img.data, mime_type=img.content_type))
        zoom_crop = _create_pitch_zoom_crop(img)
        if zoom_crop is not None:
            contents.append(
                f"Squad image {idx} zoomed center pitch crop (use this for sharp card faces, OVR numbers, and club/nation badges):"
            )
            contents.append(types.Part.from_bytes(data=zoom_crop.data, mime_type=zoom_crop.content_type))

    parsed = _generate_structured(client, contents, SquadExtractionSchema, temperature=0.1)

    cleaned_players: list[ExtractedPlayer] = []
    seen_names: set[str] = set()
    for p in parsed.players:
        norm = normalize_name(p.name)
        if not norm or norm in seen_names:
            continue
        seen_names.add(norm)
        clamped_ovr = max(40, min(120, int(p.overall_rating)))
        skills_list, super_flag = normalize_skills_and_supersub(p.skills, p.is_supersub)
        live_form_val = p.live_form if p.live_form in ("A", "B", "C", "D", "E") else "B"
        cleaned_players.append(
            ExtractedPlayer(
                name=_sanitize_text(p.name),
                overall_rating=clamped_ovr,
                primary_position=p.primary_position,
                playstyle=_sanitize_text(p.playstyle) or "Standard",
                skills=skills_list,
                is_supersub=super_flag,
                live_form=live_form_val,
                key_strengths=_sanitize_text(p.key_strengths) or "Balanced tactical contributor.",
                name_text_visible=bool(getattr(p, "name_text_visible", True)),
                confidence=getattr(p, "confidence", "high"),
            )
        )

    if not cleaned_players:
        raise NoPlayersDetectedError(
            "No readable eFootball players were detected. Capture a clearer frame of My Team -> Players (Tim Saya -> Pemain) or Game Plan."
        )

    return cleaned_players


def _match_player_to_squad(
    candidate_name: str,
    squad_by_norm: dict[str, Player],
    squad_list: list[Player],
    used_ids: set[int],
) -> Player | None:
    norm = normalize_name(candidate_name)
    if norm in squad_by_norm and squad_by_norm[norm].id not in used_ids:
        return squad_by_norm[norm]

    tokens = [t for t in norm.split() if len(t) >= 3]
    if not tokens:
        return None

    last_token = tokens[-1]
    candidates = [
        p
        for p in squad_list
        if p.id not in used_ids and (last_token in p.normalized_name.split() or norm in p.normalized_name)
    ]
    if len(candidates) == 1:
        return candidates[0]
    return None


def _pick_fallback_player(slot: str, squad_list: list[Player], used_ids: set[int]) -> Player:
    slot_upper = slot.upper()
    if "GK" in slot_upper:
        preferred_positions = ["GK"]
    elif "CB" in slot_upper:
        preferred_positions = ["CB", "DMF", "LB", "RB"]
    elif "LB" in slot_upper:
        preferred_positions = ["LB", "CB", "RB", "LWF"]
    elif "RB" in slot_upper:
        preferred_positions = ["RB", "CB", "LB", "RWF"]
    elif "DMF" in slot_upper:
        preferred_positions = ["DMF", "CMF", "CB"]
    elif "AMF" in slot_upper:
        preferred_positions = ["AMF", "CMF", "LWF", "RWF", "CF"]
    elif "CMF" in slot_upper:
        preferred_positions = ["CMF", "DMF", "AMF"]
    elif "LWF" in slot_upper or "LMF" in slot_upper:
        preferred_positions = ["LWF", "AMF", "CF", "RWF", "CMF"]
    elif "RWF" in slot_upper or "RMF" in slot_upper:
        preferred_positions = ["RWF", "AMF", "CF", "LWF", "CMF"]
    else:
        preferred_positions = ["CF", "LWF", "RWF", "AMF"]

    remaining = [p for p in squad_list if p.id not in used_ids]
    for pos in preferred_positions:
        matching = [p for p in remaining if p.primary_position == pos]
        if matching:
            return sorted(matching, key=lambda p: p.overall_rating, reverse=True)[0]
    return sorted(remaining, key=lambda p: p.overall_rating, reverse=True)[0]


def _serialize_squad_context(squad_players: list[Player]) -> list[dict[str, object]]:
    return [
        {
            "name": p.name,
            "overall_rating": p.overall_rating,
            "primary_position": p.primary_position,
            "playstyle": p.playstyle,
            "live_form": getattr(p, "live_form", "B") or "B",
            "is_supersub": bool(p.is_supersub),
            "skills": p.skills,
            "key_strengths": p.key_strengths,
        }
        for p in sorted(squad_players, key=lambda item: item.overall_rating, reverse=True)
    ]


def _serialize_manager_context(active_manager: Manager | None) -> str:
    if active_manager is None:
        return ""
    profs = active_manager.playstyle_proficiencies
    prof_text = ", ".join(f"{k}: {v}" for k, v in profs.items()) if profs else "Standard"
    return (
        f"\n\nACTIVE MANAGER PROFILE:\n"
        f"- Name: {active_manager.name}\n"
        f"- Booster: {active_manager.booster_stat}\n"
        f"- Team Playstyle Proficiencies: {prof_text}\n"
        f"Prefer recommending a Team Playstyle where this manager has strong proficiency (>= 80) when tactically viable.\n"
    )


def analyze_match_with_squad(
    match_stats_images: list[ImagePayload],
    gameplay_images: list[ImagePayload],
    squad_players: list[Player],
    notes: str | None = None,
    active_manager: Manager | None = None,
) -> TacticalAnalysisGeminiSchema:
    client = _get_client()
    squad_context = _serialize_squad_context(squad_players)

    prompt = (
        "You are Tactica, a senior eFootball tactical analyst. Analyze the uploaded match stats / opponent screenshots "
        "and build a complete match plan strictly using players from USER SQUAD ROSTER below.\n\n"
        f"USER SQUAD ROSTER (JSON):\n{json.dumps(squad_context, ensure_ascii=False, indent=2)}\n\n"
        "STRICT RULES:\n"
        "1. match_diagnosis: Objective analysis of the user's play style, statistical gaps (possession, shots, passing, "
        "interceptions, or mini-map spacing), and primary reasons for conceding or stalling.\n"
        "2. opponent_weaknesses: Provide EXACTLY 3 specific tactical weaknesses or exploitable spaces identified from the opponent's setup or match stats.\n"
        "3. recommended_team_playstyle: Choose one of Long Ball Counter, Quick Counter, Possession Game, Out Wide, or Long Ball with a concrete tactical_reason.\n"
        "4. recommended_formation: Recommend the optimal formation string (e.g. 4-2-1-3, 4-3-3, 4-2-2-2, 3-2-3-2, 4-2-3-1).\n"
        "5. starting_xi: Select EXACTLY 11 UNIQUE players EXCLUSIVELY from USER SQUAD ROSTER. Match player_name character-for-character. "
        "Maximize line synergy (e.g. Build Up + Destroyer CB pairing, Anchor Man DMF shield, complementary midfield/attack playstyles). "
        "Reserve dedicated is_supersub=true attackers for the bench when another strong starter is available.\n"
        "6. super_subs: Select 4 to 5 UNIQUE bench players from remaining USER SQUAD ROSTER (zero overlap with starting_xi; "
        "or all remaining players if roster size is 12 to 15). Prioritize players with is_supersub=true or 'Super-sub' in skills first, "
        "then high-impact pace/creative options. Set position_slot, sub_timing (e.g. 'Menit 60+ (Mengejar Gol)' or 'Menit 70+ (Mengunci Keunggulan)'), "
        "and impact_reason.\n"
        "7. individual_instructions: Provide 1 to 4 targeted instructions (Defensive, Counter Target, Anchoring, Offensive, Tight Marking, Man Marking) "
        "referencing players in starting_xi.\n"
        "8. actionable_tips: Provide EXACTLY 3 concrete in-game adjustments for the next match.\n"
        "9. Never use em dashes or marketing buzzwords."
    )

    if notes and notes.strip():
        prompt += f"\n\nUSER MATCH CONTEXT NOTES:\n{notes.strip()}"
    prompt += _serialize_manager_context(active_manager)

    contents: list[object] = [prompt]
    for idx, img in enumerate(match_stats_images, start=1):
        contents.append(f"Match stats / opponent formation screenshot {idx} ({img.filename}):")
        contents.append(types.Part.from_bytes(data=img.data, mime_type=img.content_type))

    for idx, img in enumerate(gameplay_images, start=1):
        contents.append(f"In-game gameplay & mini-map radar frame {idx} ({img.filename}):")
        contents.append(types.Part.from_bytes(data=img.data, mime_type=img.content_type))

    parsed = _generate_structured(client, contents, TacticalAnalysisGeminiSchema, temperature=0.2)
    return _enforce_squad_grounding(parsed, squad_players)


def quick_scout_opponent_with_squad(
    opponent_image: ImagePayload,
    squad_players: list[Player],
    notes: str | None = None,
    active_manager: Manager | None = None,
) -> TacticalAnalysisGeminiSchema:
    client = _get_client()
    squad_context = _serialize_squad_context(squad_players)

    prompt = (
        "You are Tactica in PRE-MATCH QUICK SCOUT mode. The match is about to kick off! "
        "Inspect this single pre-match opponent Game Plan / formation screenshot and immediately generate a counter-plan "
        "strictly using players from USER SQUAD ROSTER below.\n\n"
        f"USER SQUAD ROSTER (JSON):\n{json.dumps(squad_context, ensure_ascii=False, indent=2)}\n\n"
        "STRICT PRE-MATCH RULES:\n"
        "1. match_diagnosis: Concise pre-match scouting report identifying the opponent's formation, attacking threat zones, "
        "key danger cards visible on their pitch, and likely Team Playstyle.\n"
        "2. opponent_weaknesses: Provide EXACTLY 3 immediate tactical gaps to exploit in their formation (e.g. exposed flank space behind wing-backs, "
        "single DMF overload zone, slow center-back channel).\n"
        "3. recommended_team_playstyle: Best counter Team Playstyle (Long Ball Counter, Quick Counter, Possession Game, Out Wide, or Long Ball) and why it beats their shape.\n"
        "4. recommended_formation: Best counter-formation string (e.g. 4-2-1-3, 4-2-2-2, 4-3-3, 4-2-3-1, 3-2-3-2).\n"
        "5. starting_xi: Select EXACTLY 11 UNIQUE players EXCLUSIVELY from USER SQUAD ROSTER with optimal playstyle synergy to counter this opponent.\n"
        "6. super_subs: Select 4 to 5 UNIQUE bench players from remaining USER SQUAD ROSTER (prioritizing is_supersub=true) with specific sub_timing scenarios.\n"
        "7. individual_instructions: Provide 2 to 4 pre-match instructions (such as Tight Marking or Man Marking on their main danger forward/playmaker, "
        "Defensive on a full-back, Anchoring on DMF, or Counter Target on your striker), naming your Starting XI player and explaining who/what to mark in reason.\n"
        "8. actionable_tips: Provide EXACTLY 3 rapid kick-off gameplan priorities.\n"
        "9. Keep language sharp, direct, and completely free of em dashes."
    )

    if notes and notes.strip():
        prompt += f"\n\nPRE-MATCH NOTE:\n{notes.strip()}"
    prompt += _serialize_manager_context(active_manager)

    contents: list[object] = [
        prompt,
        f"Opponent Pre-Match Game Plan ({opponent_image.filename}):",
        types.Part.from_bytes(data=opponent_image.data, mime_type=opponent_image.content_type),
    ]

    parsed = _generate_structured(client, contents, TacticalAnalysisGeminiSchema, temperature=0.15)
    return _enforce_squad_grounding(parsed, squad_players)


def _enforce_squad_grounding(
    analysis: TacticalAnalysisGeminiSchema,
    squad_players: list[Player],
) -> TacticalAnalysisGeminiSchema:
    squad_by_norm = {p.normalized_name: p for p in squad_players}
    used_ids: set[int] = set()
    grounded_xi: list[StartingXIPlayer] = []
    name_remap: dict[str, str] = {}

    for item in analysis.starting_xi[:11]:
        matched = _match_player_to_squad(item.player_name, squad_by_norm, squad_players, used_ids)
        if matched is None:
            matched = _pick_fallback_player(item.position_slot, squad_players, used_ids)
            reason = (
                f"Selected from your saved roster to cover {item.position_slot} "
                f"with {matched.playstyle} profile."
            )
        else:
            reason = _sanitize_text(item.tactical_role_reason)

        used_ids.add(matched.id)
        name_remap[normalize_name(item.player_name)] = matched.name
        name_remap[matched.normalized_name] = matched.name

        grounded_xi.append(
            StartingXIPlayer(
                position_slot=item.position_slot.strip().upper(),
                player_name=matched.name,
                overall_rating=matched.overall_rating,
                playstyle=matched.playstyle,
                tactical_role_reason=reason,
            )
        )

    default_slots = ["GK", "LB", "LCB", "RCB", "RB", "DMF", "CMF", "AMF", "LWF", "RWF", "CF"]
    while len(grounded_xi) < 11:
        used_slots = {p.position_slot for p in grounded_xi}
        next_slot = next((s for s in default_slots if s not in used_slots), f"SLOT{len(grounded_xi) + 1}")
        fallback = _pick_fallback_player(next_slot, squad_players, used_ids)
        used_ids.add(fallback.id)
        name_remap[fallback.normalized_name] = fallback.name
        grounded_xi.append(
            StartingXIPlayer(
                position_slot=next_slot,
                player_name=fallback.name,
                overall_rating=fallback.overall_rating,
                playstyle=fallback.playstyle,
                tactical_role_reason=f"Added from your saved squad to complete the {next_slot} role.",
            )
        )

    xi_names = {p.player_name for p in grounded_xi}
    grounded_instructions: list[IndividualInstruction] = []
    for inst in analysis.individual_instructions:
        canonical = name_remap.get(normalize_name(inst.player_name))
        if not canonical:
            matched_xi = next(
                (p.player_name for p in grounded_xi if normalize_name(p.player_name) == normalize_name(inst.player_name)),
                None,
            )
            canonical = matched_xi
        if canonical and canonical in xi_names:
            grounded_instructions.append(
                IndividualInstruction(
                    instruction_type=inst.instruction_type,
                    player_name=canonical,
                    reason=_sanitize_text(inst.reason),
                )
            )

    grounded_subs: list[SuperSubRecommendation] = []
    sub_used_ids = set(used_ids)
    for sub in analysis.super_subs[:5]:
        matched_sub = _match_player_to_squad(sub.player_name, squad_by_norm, squad_players, sub_used_ids)
        if matched_sub is None:
            continue
        sub_used_ids.add(matched_sub.id)
        grounded_subs.append(
            SuperSubRecommendation(
                player_name=matched_sub.name,
                overall_rating=matched_sub.overall_rating,
                position_slot=sub.position_slot.strip().upper() or matched_sub.primary_position,
                playstyle=matched_sub.playstyle,
                sub_timing=_sanitize_text(sub.sub_timing) or "Menit 60+ (Babak Kedua)",
                impact_reason=_sanitize_text(sub.impact_reason),
                is_supersub=bool(matched_sub.is_supersub),
            )
        )

    # Auto-fill up to 4-5 bench / super-sub slots prioritizing tagged is_supersub=True players first.
    remaining_outfield = sorted(
        [p for p in squad_players if p.id not in sub_used_ids and p.primary_position != "GK"],
        key=lambda p: (bool(p.is_supersub), p.overall_rating),
        reverse=True,
    )
    remaining_gk = sorted(
        [p for p in squad_players if p.id not in sub_used_ids and p.primary_position == "GK"],
        key=lambda p: p.overall_rating,
        reverse=True,
    )
    bench_pool = remaining_outfield + remaining_gk
    target_sub_count = min(5, len([p for p in squad_players if p.id not in used_ids]))

    while len(grounded_subs) < target_sub_count and bench_pool:
        bench_player = bench_pool.pop(0)
        if bench_player.id in sub_used_ids:
            continue
        sub_used_ids.add(bench_player.id)
        timing = (
            "Menit 60+ (Super-sub Babak Kedua)"
            if bench_player.is_supersub
            else "Menit 65+ (Rotasi Stamina)"
        )
        reason = (
            f"Kartu Super-sub ({bench_player.playstyle}) untuk mengeksploitasi bek lawan yang kelelahan."
            if bench_player.is_supersub
            else f"Opsi segar {bench_player.playstyle} dari bangku cadangan untuk menjaga intensitas lini {bench_player.primary_position}."
        )
        grounded_subs.append(
            SuperSubRecommendation(
                player_name=bench_player.name,
                overall_rating=bench_player.overall_rating,
                position_slot=bench_player.primary_position,
                playstyle=bench_player.playstyle,
                sub_timing=timing,
                impact_reason=reason,
                is_supersub=bool(bench_player.is_supersub),
            )
        )

    cleaned_weaknesses = [_sanitize_text(w) for w in analysis.opponent_weaknesses if w.strip()][:3]
    default_weaknesses = [
        "Ruang transisi terbuka di belakang full-back lawan saat kehilangan bola.",
        "Jarak antar-lini tengah dan bek tengah melebar ketika ditekan cepat.",
        "Sisi lemah pertahanan lawan rentan terhadap kombinasi umpan terobosan diagonal.",
    ]
    for fallback_w in default_weaknesses:
        if len(cleaned_weaknesses) >= 3:
            break
        cleaned_weaknesses.append(fallback_w)

    cleaned_tips = [_sanitize_text(tip) for tip in analysis.actionable_tips if tip.strip()][:3]
    while len(cleaned_tips) < 3:
        cleaned_tips.append("Perhatikan jarak antar-lini di mini-map sebelum memaksakan umpan vertikal ke tengah.")

    analysis.match_diagnosis = _sanitize_text(analysis.match_diagnosis)
    analysis.opponent_weaknesses = cleaned_weaknesses
    analysis.recommended_team_playstyle.tactical_reason = _sanitize_text(
        analysis.recommended_team_playstyle.tactical_reason
    )
    analysis.recommended_formation = _sanitize_text(analysis.recommended_formation)
    analysis.starting_xi = grounded_xi
    analysis.super_subs = grounded_subs
    analysis.individual_instructions = grounded_instructions
    analysis.actionable_tips = cleaned_tips
    return analysis


def _parse_structured_response(response: object, schema_cls: type):
    parsed = getattr(response, "parsed", None)
    if parsed is not None:
        if isinstance(parsed, schema_cls):
            return parsed
        return schema_cls.model_validate(parsed)

    raw_text = getattr(response, "text", None)
    if not raw_text or not str(raw_text).strip():
        raise GeminiAnalysisError("Gemini returned an empty response.")

    cleaned_json = str(raw_text).strip()
    if cleaned_json.startswith("```"):
        cleaned_json = re.sub(r"^```(?:json)?\s*", "", cleaned_json, flags=re.IGNORECASE)
        cleaned_json = re.sub(r"\s*```$", "", cleaned_json)

    try:
        return schema_cls.model_validate_json(cleaned_json)
    except Exception as exc:
        raise GeminiAnalysisError(f"Failed to parse structured JSON output from Gemini: {exc}") from exc


def generate_scout_recommendations_with_gemini(
    squad_players: list[Player],
    playstyle_filter: str | None = None,
    position_filter: str | None = None,
    query: str | None = None,
    active_manager: Manager | None = None,
) -> ScoutRecommendResponse:
    client = _get_client()
    squad_context = _serialize_squad_context(squad_players)
    prompt = (
        "You are Tactica, an eFootball recruitment scout. Inspect the user's current SQLite squad below "
        "and recommend 4 to 6 real eFootball players (Standard GP, Featured, or Epic cards) NOT already in their squad "
        "that fill their biggest tactical gap.\n\n"
        f"CURRENT SQUAD (JSON):\n{json.dumps(squad_context, ensure_ascii=False, indent=2)}\n"
        f"{_serialize_manager_context(active_manager)}\n"
        f"FILTERS: playstyle={playstyle_filter or 'Any'}, position={position_filter or 'Any'}, query={query or 'None'}\n\n"
        "RULES:\n"
        "1. Set source='gemini'.\n"
        "2. Write gap_headline, gap_reason, and each candidate's fit_reason in concise Indonesian (no em dashes).\n"
        "3. key_attrs must contain 3 compact stat strings like ['DEF 93', 'INT 92', 'PHY 90'].\n"
        "4. Exclude players already owned in CURRENT SQUAD.\n"
    )
    parsed = _generate_structured(client, [prompt], ScoutRecommendResponse, temperature=0.25)
    parsed.source = "gemini"
    parsed.gap_headline = _sanitize_text(parsed.gap_headline)
    parsed.gap_reason = _sanitize_text(parsed.gap_reason)
    for cand in parsed.candidates:
        cand.fit_reason = _sanitize_text(cand.fit_reason)
    return parsed


def analyze_half_time_with_gemini(
    match_state: str,
    score_line: str,
    current_formation: str,
    current_playstyle: str,
    squad_players: list[Player],
    stats_image: ImagePayload | None = None,
    active_manager: Manager | None = None,
) -> HalfTimeAdjustResponse:
    client = _get_client()
    squad_context = _serialize_squad_context(squad_players)
    prompt = (
        "You are Tactica in HALF-TIME QUICK ADJUSTER mode (120-second eFootball break). "
        "Give immediate second-half substitutions (prioritizing Super-sub cards from the user's roster) "
        "and Individual Instruction tweaks.\n\n"
        f"MATCH STATE: {match_state} (score {score_line}), current setup: {current_formation} {current_playstyle}\n"
        f"USER SQUAD (JSON):\n{json.dumps(squad_context, ensure_ascii=False, indent=2)}\n"
        f"{_serialize_manager_context(active_manager)}\n"
        "RULES:\n"
        "1. Set source='gemini', match_state and score_line matching input.\n"
        "2. Provide up to 3 concrete substitutions using exact player names from USER SQUAD (prioritize is_supersub=true).\n"
        "3. Provide 2 to 3 concrete instruction_changes (action='Aktifkan' or 'Matikan').\n"
        "4. Write mentality_advice, headline_verdict, reasons, and 3 quick_tips in sharp Indonesian (no em dashes).\n"
    )
    contents: list[object] = [prompt]
    if stats_image is not None:
        contents.append(f"Half-Time Match Stats Screenshot ({stats_image.filename}):")
        contents.append(types.Part.from_bytes(data=stats_image.data, mime_type=stats_image.content_type))

    parsed = _generate_structured(client, contents, HalfTimeAdjustResponse, temperature=0.2)
    parsed.source = "gemini"
    parsed.headline_verdict = _sanitize_text(parsed.headline_verdict)
    parsed.mentality_advice = _sanitize_text(parsed.mentality_advice)
    parsed.quick_tips = [_sanitize_text(t) for t in parsed.quick_tips][:3]
    return parsed
