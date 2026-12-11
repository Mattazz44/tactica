from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

VALID_POSITIONS = ("CF", "LWF", "RWF", "AMF", "CMF", "DMF", "LB", "RB", "CB", "GK")

PrimaryPosition = Literal[
    "CF", "LWF", "RWF", "AMF", "CMF", "DMF", "LB", "RB", "CB", "GK"
]

TeamPlaystyleName = Literal[
    "Long Ball Counter",
    "Quick Counter",
    "Possession Game",
    "Out Wide",
    "Long Ball",
]

InstructionType = Literal[
    "Defensive",
    "Counter Target",
    "Anchoring",
    "Offensive",
    "Tight Marking",
    "Man Marking",
]

MatchOutcomeType = Literal["Win", "Draw", "Loss"]
AnalysisModeType = Literal["full", "quick_scout"]
LiveFormGrade = Literal["A", "B", "C", "D", "E"]
HalfTimeMatchState = Literal["winning", "drawing", "losing"]
RecognitionConfidence = Literal["high", "medium", "low"]


class ExtractedPlayer(BaseModel):
    name: str = Field(
        description="Exact player name spelled accurately including accents and initials (e.g. K. Mbappé, L. Modrić, R. Araújo)."
    )
    overall_rating: int = Field(description="Player overall rating integer, typically 60 to 110.")
    primary_position: PrimaryPosition = Field(
        description="Primary playing position mapped to CF, LWF, RWF, AMF, CMF, DMF, LB, RB, CB, or GK."
    )
    playstyle: str = Field(
        description="eFootball player playstyle such as Goal Poacher, Anchor Man, Build Up, or Destroyer."
    )
    skills: list[str] = Field(
        default_factory=list,
        description="2 to 5 authentic eFootball player skills visible or signature to this card, such as Super-sub, Double Touch, Through Passing, First-time Shot, Interception, Blocker.",
    )
    is_supersub: bool = Field(
        default=False,
        description="True if the player has the Super-sub skill or is explicitly tagged as a Super-sub card.",
    )
    live_form: LiveFormGrade = Field(
        default="B",
        description="Weekly Live Update condition letter visible on the card (A, B, C, D, or E). Default B if not shown.",
    )
    key_strengths: str = Field(
        description="One concise sentence summarizing the player's main tactical strengths."
    )
    name_text_visible: bool = Field(
        default=True,
        description="True only if the player's name letters are physically printed on the screenshot.",
    )
    confidence: RecognitionConfidence = Field(
        default="high",
        description="Confidence in player identity: high, medium, or low.",
    )


class ClueExtractedPlayer(BaseModel):
    """Clue-first Gemini schema: forces inspection of club crest, flag, card border, and appearance BEFORE outputting name."""

    overall_rating: int = Field(description="Player OVR integer printed on the card, typically 60 to 110.")
    primary_position: PrimaryPosition = Field(
        description="Primary playing position mapped strictly to CF, LWF, RWF, AMF, CMF, DMF, LB, RB, CB, or GK."
    )
    card_border_clue: str = Field(
        default="",
        description="Card rarity/border seen on screen (e.g. Epic Gold, POTW Green, Show Time/Highlight Purple-Blue, Standard).",
    )
    club_or_nation_clue: str = Field(
        default="",
        description="Exact club crest letters (e.g. MRC=Real Madrid, MDR=Atletico Madrid, AC Milan, Bayern) or exact country flag visible at bottom-left of the card.",
    )
    visual_appearance_clue: str = Field(
        default="",
        description="Brief visual traits: hair color/style, jersey color, Captain C badge if shown.",
    )
    name_text_visible: bool = Field(
        default=True,
        description="True ONLY if the player's name text is physically printed on the screenshot. False on Game Plan pitch cards that only show portraits.",
    )
    name: str = Field(
        description="Exact real professional footballer full name matching ALL clues above (never contradict the visible club crest or country flag)."
    )
    confidence: RecognitionConfidence = Field(
        default="high",
        description="Honest identity certainty: high (printed name or unmistakable match), medium (likely match from face/crest), or low (uncertain small face without printed text).",
    )
    playstyle: str = Field(
        description="eFootball player playstyle such as Goal Poacher, Anchor Man, Build Up, or Destroyer."
    )
    skills: list[str] = Field(
        default_factory=list,
        description="2 to 5 authentic eFootball player skills visible or signature to this card.",
    )
    is_supersub: bool = Field(
        default=False,
        description="True if Super-sub is visible or signature to the card.",
    )
    live_form: LiveFormGrade = Field(
        default="B",
        description="Weekly Live Update condition letter visible on the card (A, B, C, D, or E). Default B if not shown.",
    )
    key_strengths: str = Field(
        description="One concise analytical sentence summarizing the player's main tactical strengths."
    )


class SquadExtractionSchema(BaseModel):
    players: list[ClueExtractedPlayer] = Field(
        description="All distinct players detected across the uploaded squad screenshots (top to bottom, left to right)."
    )


class PlayerUpsertRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    overall_rating: int = Field(ge=40, le=120)
    primary_position: PrimaryPosition
    playstyle: str = Field(min_length=1, max_length=80)
    key_strengths: str = Field(min_length=1, max_length=400)
    skills: list[str] = Field(default_factory=list)
    is_supersub: bool = False
    live_form: LiveFormGrade = "B"
    image_url: str | None = Field(default=None, max_length=4096)


class PlayerQuickUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    overall_rating: int | None = Field(default=None, ge=40, le=120)
    primary_position: PrimaryPosition | None = None
    playstyle: str | None = Field(default=None, min_length=1, max_length=80)
    key_strengths: str | None = Field(default=None, min_length=1, max_length=400)
    skills: list[str] | None = None
    is_supersub: bool | None = None
    live_form: LiveFormGrade | None = None
    image_url: str | None = Field(default=None, max_length=4096)


class PlayerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    overall_rating: int
    primary_position: PrimaryPosition
    playstyle: str
    key_strengths: str
    image_url: str | None = None
    skills: list[str] = Field(default_factory=list)
    is_supersub: bool = False
    live_form: LiveFormGrade = "B"
    created_at: datetime
    updated_at: datetime


class SquadListResponse(BaseModel):
    total: int
    filtered_count: int
    supersub_count: int = 0
    position_counts: dict[str, int]
    players: list[PlayerOut]


class SquadUploadResponse(BaseModel):
    created_count: int
    updated_count: int
    squad_total: int
    no_name_warning: bool = False
    uncertain_players: list[str] = Field(default_factory=list)
    extracted_players: list[PlayerOut]


class SquadRefreshImagesResponse(BaseModel):
    checked_count: int
    updated_count: int
    failed_count: int
    squad_total: int
    players: list[PlayerOut]


class PlayerDeleteResponse(BaseModel):
    deleted_id: int
    deleted_name: str
    remaining_total: int


class TeamPlaystyleRecommendation(BaseModel):
    playstyle: TeamPlaystyleName = Field(
        description="Recommended eFootball Team Playstyle."
    )
    tactical_reason: str = Field(
        description="Clear tactical justification for this Team Playstyle based on the match and squad."
    )


class StartingXIPlayer(BaseModel):
    position_slot: str = Field(
        description="Specific formation slot label such as GK, LB, LCB, RCB, RB, DMF, LDMF, RDMF, CMF, AMF, LWF, RWF, CF, LCF, RCF, LMF, RMF."
    )
    player_name: str = Field(
        description="Exact player name selected from the user's SQLite squad."
    )
    overall_rating: int = Field(
        description="Player's overall rating from the user's squad."
    )
    playstyle: str = Field(
        description="Player's playstyle from the user's squad."
    )
    tactical_role_reason: str = Field(
        description="Specific tactical reason for starting this player in this slot and how they pair with teammates."
    )


class IndividualInstruction(BaseModel):
    instruction_type: InstructionType = Field(
        description="One of Defensive, Counter Target, Anchoring, Offensive, Tight Marking, or Man Marking."
    )
    player_name: str = Field(
        description="Exact player name from the recommended Starting XI (or target assignment explained in reason)."
    )
    reason: str = Field(
        description="Concrete tactical reason for assigning this instruction."
    )


class SuperSubRecommendation(BaseModel):
    player_name: str = Field(
        description="Exact player name from the user's squad database (not in Starting XI) best suited as a second-half substitute."
    )
    overall_rating: int = Field(
        description="Player's overall rating from the user's squad."
    )
    position_slot: str = Field(
        description="Target formation slot or role to sub into (e.g. CF, LWF, AMF, CMF, DMF, CB)."
    )
    playstyle: str = Field(
        description="Player's playstyle from the user's squad."
    )
    sub_timing: str = Field(
        description="Specific substitution timing and match state, e.g. '60+ min (Chasing a goal)' or '70+ min (Protecting a lead)'."
    )
    impact_reason: str = Field(
        description="Why this player changes the match off the bench against the opponent's setup."
    )
    is_supersub: bool = Field(
        default=False,
        description="True if this player carries the Super-sub trait in the user's squad.",
    )

    @model_validator(mode="before")
    @classmethod
    def upgrade_legacy_sub_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            upgraded = dict(data)
            if "position_slot" not in upgraded:
                upgraded["position_slot"] = (
                    upgraded.get("target_slot")
                    or upgraded.get("primary_position")
                    or "CF"
                )
            if "sub_timing" not in upgraded:
                upgraded["sub_timing"] = upgraded.get("minute_window") or "60+ min"
            return upgraded
        return data


class TacticalAnalysisGeminiSchema(BaseModel):
    match_diagnosis: str = Field(
        description="Objective analysis of gameplay tendencies or pre-match tactical matchup."
    )
    opponent_weaknesses: list[str] = Field(
        default_factory=list,
        description="Exactly 3 specific tactical weaknesses or exploitable spaces in the opponent's formation or stats.",
    )
    recommended_team_playstyle: TeamPlaystyleRecommendation
    recommended_formation: str = Field(
        description="Recommended formation string such as 4-2-1-3, 4-3-3, 4-2-2-2, or 3-2-3-2."
    )
    starting_xi: list[StartingXIPlayer] = Field(
        description="Exactly 11 distinct players selected exclusively from the user's squad database."
    )
    super_subs: list[SuperSubRecommendation] = Field(
        default_factory=list,
        description="4 to 5 second-half bench & Super-Sub players selected from remaining squad players (zero overlap with starting_xi), prioritizing is_supersub=True.",
    )
    individual_instructions: list[IndividualInstruction] = Field(
        description="1 to 4 targeted individual instructions applied to players in the Starting XI."
    )
    actionable_tips: list[str] = Field(
        description="Exactly 3 concrete gameplay habit adjustments for the match."
    )


# Backward-compatible alias used across routers and tests.
MatchAnalysisGeminiSchema = TacticalAnalysisGeminiSchema


class TacticalAnalysisResponse(TacticalAnalysisGeminiSchema):
    report_id: int
    analysis_mode: AnalysisModeType = "full"
    created_at: datetime
    squad_size_used: int
    notes: str | None = None
    match_result: MatchOutcomeType | None = None
    score_for: int | None = None
    score_against: int | None = None
    result_notes: str | None = None
    opponent_formation: str | None = None
    opponent_playstyle: str | None = None


MatchAnalysisResponse = TacticalAnalysisResponse


class MatchResultUpdateRequest(BaseModel):
    match_result: MatchOutcomeType | None = None
    score_for: int | None = Field(default=None, ge=0, le=99)
    score_against: int | None = Field(default=None, ge=0, le=99)
    result_notes: str | None = Field(default=None, max_length=300)
    opponent_formation: str | None = Field(default=None, max_length=24)
    opponent_playstyle: str | None = Field(default=None, max_length=48)


class LineupSwapUpdateRequest(BaseModel):
    starting_xi: list[StartingXIPlayer] = Field(min_length=11, max_length=11)
    super_subs: list[SuperSubRecommendation] = Field(default_factory=list)
    recommended_formation: str | None = Field(default=None, max_length=24)
    recommended_playstyle: TeamPlaystyleName | None = None
    individual_instructions: list[IndividualInstruction] | None = None


class OpponentMatchupStat(BaseModel):
    opponent_label: str
    opponent_formation: str
    opponent_playstyle: str
    matches: int
    wins: int
    draws: int
    losses: int
    win_rate: float
    best_counter_formation: str | None = None
    best_counter_playstyle: str | None = None


class AnalyticsSummary(BaseModel):
    total_reports: int
    logged_matches: int
    wins: int
    draws: int
    losses: int
    win_rate: float | None = None
    most_effective_formation: str | None = None
    most_effective_formation_record: str | None = None
    best_team_playstyle: str | None = None
    best_team_playstyle_record: str | None = None
    opponent_matchups: list[OpponentMatchupStat] = Field(default_factory=list)


class MatchReportListResponse(BaseModel):
    total: int
    analytics: AnalyticsSummary
    reports: list[TacticalAnalysisResponse]


class ManagerCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    booster_stat: str = Field(default="+1 Speed", min_length=1, max_length=80)
    playstyle_proficiencies: dict[str, int] = Field(default_factory=dict)
    is_active: bool = True


class ManagerOut(BaseModel):
    id: int
    name: str
    booster_stat: str
    playstyle_proficiencies: dict[str, int]
    is_active: bool
    created_at: datetime


class ManagerListResponse(BaseModel):
    total: int
    active_manager: ManagerOut | None = None
    managers: list[ManagerOut]


class GamePlanUpsertRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    formation: str = Field(default="4-3-3", min_length=3, max_length=24)
    team_playstyle: TeamPlaystyleName = "Long Ball Counter"
    manager_id: int | None = None
    starting_xi: list[StartingXIPlayer] = Field(min_length=11, max_length=11)
    super_subs: list[SuperSubRecommendation] = Field(default_factory=list)
    individual_instructions: list[IndividualInstruction] = Field(default_factory=list)
    is_active: bool = True


class GamePlanOut(BaseModel):
    id: int
    name: str
    formation: str
    team_playstyle: TeamPlaystyleName
    manager_id: int | None = None
    starting_xi: list[StartingXIPlayer]
    super_subs: list[SuperSubRecommendation]
    individual_instructions: list[IndividualInstruction]
    is_active: bool
    created_at: datetime
    updated_at: datetime


class GamePlanListResponse(BaseModel):
    total: int
    active_plan_id: int | None = None
    plans: list[GamePlanOut]


class ScoutWishlistCreateRequest(BaseModel):
    player_name: str = Field(min_length=1, max_length=120)
    position: str = Field(min_length=2, max_length=12)
    playstyle: str = Field(min_length=1, max_length=80)
    target_role: str = Field(default="", max_length=200)
    priority: Literal["High", "Medium"] = "High"
    match_score: int = Field(default=92, ge=50, le=99)


class ScoutWishlistItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    player_name: str
    position: str
    playstyle: str
    target_role: str
    priority: str
    match_score: int
    created_at: datetime


class ScoutWishlistListResponse(BaseModel):
    total: int
    items: list[ScoutWishlistItemOut]


class ScoutCandidateRecommendation(BaseModel):
    player_name: str
    position: str
    playstyle: str
    card_tier: str = Field(default="Standard GP / Featured")
    height_cm: str = Field(default="185 cm")
    key_attrs: list[str] = Field(default_factory=list)
    match_score: int = Field(ge=60, le=99)
    fit_reason: str


class ScoutRecommendRequest(BaseModel):
    playstyle_filter: str | None = Field(default=None, max_length=60)
    position_filter: str | None = Field(default=None, max_length=16)
    query: str | None = Field(default=None, max_length=120)


class ScoutRecommendResponse(BaseModel):
    source: Literal["gemini", "local_tactical"]
    gap_headline: str
    gap_reason: str
    candidates: list[ScoutCandidateRecommendation]


class HalfTimeSubstitution(BaseModel):
    sub_out: str
    sub_in: str
    position_slot: str
    playstyle: str
    minute_window: str
    is_supersub: bool = False
    reason: str


class HalfTimeInstructionChange(BaseModel):
    action: Literal["Aktifkan", "Matikan"]
    instruction_type: InstructionType
    player_name: str
    reason: str


class HalfTimeAdjustResponse(BaseModel):
    source: Literal["gemini", "local_tactical"]
    match_state: HalfTimeMatchState
    score_line: str
    mentality_advice: str
    headline_verdict: str
    substitutions: list[HalfTimeSubstitution]
    instruction_changes: list[HalfTimeInstructionChange]
    quick_tips: list[str]
