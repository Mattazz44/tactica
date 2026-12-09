import { useEffect, useMemo, useState } from "react";
import {
  Anchor,
  ArrowLeftRight,
  Crosshair,
  MoveUp,
  Shield,
  Target,
  Zap,
} from "lucide-react";
import { updateMatchResult, updateReportLineup } from "../lib/api";
import TacticalPitch from "./TacticalPitch";

const INSTRUCTION_ICONS = {
  Defensive: Shield,
  "Counter Target": Target,
  Anchoring: Anchor,
  Offensive: MoveUp,
  "Tight Marking": Crosshair,
  "Man Marking": Crosshair,
};

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default function AnalysisReportView({ report, onReportUpdated }) {
  const [pitchOrientation, setPitchOrientation] = useState("vertical");
  const [liveXI, setLiveXI] = useState(report?.starting_xi || []);
  const [liveSubs, setLiveSubs] = useState(report?.super_subs || []);
  const [selectedPlayerName, setSelectedPlayerName] = useState(
    report?.starting_xi?.[0]?.player_name || ""
  );

  const [swapMode, setSwapMode] = useState(false);
  const [swapSource, setSwapSource] = useState(null);
  const [hasLineupChanges, setHasLineupChanges] = useState(false);
  const [savingLineup, setSavingLineup] = useState(false);

  const [savingOutcome, setSavingOutcome] = useState(false);

  useEffect(() => {
    setLiveXI(report?.starting_xi || []);
    setLiveSubs(report?.super_subs || []);
    setSelectedPlayerName(report?.starting_xi?.[0]?.player_name || "");
    setSwapSource(null);
    setHasLineupChanges(false);
  }, [report?.report_id]);

  const avgOvr = useMemo(() => {
    if (!liveXI.length) return "0.0";
    const sum = liveXI.reduce((acc, p) => acc + Number(p.overall_rating || 0), 0);
    return (sum / liveXI.length).toFixed(1);
  }, [liveXI]);

  if (!report) return null;
  const isLandscape = pitchOrientation === "horizontal";

  function executeSwap(source, target) {
    if (source.group === target.group && source.index === target.index) {
      setSwapSource(null);
      return;
    }

    if (source.group === "xi" && target.group === "xi") {
      const nextXI = [...liveXI];
      const pA = nextXI[source.index];
      const pB = nextXI[target.index];
      nextXI[source.index] = {
        ...pB,
        position_slot: pA.position_slot,
      };
      nextXI[target.index] = {
        ...pA,
        position_slot: pB.position_slot,
      };
      setLiveXI(nextXI);
      setSelectedPlayerName(pB.player_name);
    } else {
      const xiIdx = source.group === "xi" ? source.index : target.index;
      const subIdx = source.group === "sub" ? source.index : target.index;
      const nextXI = [...liveXI];
      const nextSubs = [...liveSubs];
      const starter = nextXI[xiIdx];
      const sub = nextSubs[subIdx];

      nextXI[xiIdx] = {
        position_slot: starter.position_slot,
        player_name: sub.player_name,
        overall_rating: sub.overall_rating,
        playstyle: sub.playstyle,
        tactical_role_reason: sub.impact_reason || starter.tactical_role_reason,
      };
      nextSubs[subIdx] = {
        player_name: starter.player_name,
        overall_rating: starter.overall_rating,
        position_slot: starter.position_slot,
        playstyle: starter.playstyle,
        sub_timing: sub.sub_timing || "Menit 65+ (Rotasi Taktik)",
        impact_reason: starter.tactical_role_reason,
        is_supersub: false,
      };

      setLiveXI(nextXI);
      setLiveSubs(nextSubs);
      setSelectedPlayerName(sub.player_name);
    }

    setSwapSource(null);
    setHasLineupChanges(true);
  }

  function handlePitchNodeTap(index, player) {
    const clicked = {
      group: "xi",
      index,
      label: `${player.position_slot} ${player.player_name}`,
    };
    if (!swapSource) {
      setSwapSource(clicked);
    } else {
      executeSwap(swapSource, clicked);
    }
  }

  function handleBenchNodeTap(index, sub) {
    if (!swapMode) {
      setSwapMode(true);
      setSwapSource({
        group: "sub",
        index,
        label: `SUB ${sub.player_name}`,
      });
      return;
    }
    const clicked = {
      group: "sub",
      index,
      label: `SUB ${sub.player_name}`,
    };
    if (!swapSource) {
      setSwapSource(clicked);
    } else {
      executeSwap(swapSource, clicked);
    }
  }

  async function handleSaveLineup() {
    setSavingLineup(true);
    try {
      const updated = await updateReportLineup(report.report_id, {
        starting_xi: liveXI,
        super_subs: liveSubs,
      });
      setHasLineupChanges(false);
      onReportUpdated?.(updated);
    } finally {
      setSavingLineup(false);
    }
  }

  function handleResetLineup() {
    setLiveXI(report.starting_xi || []);
    setLiveSubs(report.super_subs || []);
    setSwapSource(null);
    setHasLineupChanges(false);
  }

  async function handleQuickOutcome(outcome) {
    setSavingOutcome(true);
    try {
      const nextVal = report.match_result === outcome ? null : outcome;
      const updated = await updateMatchResult(report.report_id, {
        match_result: nextVal,
        score_for: report.score_for,
        score_against: report.score_against,
        result_notes: report.result_notes,
      });
      onReportUpdated?.(updated);
    } finally {
      setSavingOutcome(false);
    }
  }

  const weaknesses = report.opponent_weaknesses || [];

  return (
    <div className="space-y-5">
      {/* Executive Tactical Summary Panel */}
      <section aria-label="Tactical summary" className="panel p-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                {report.analysis_mode === "quick_scout"
                  ? "Pre-Match Quick Scout"
                  : "Recommended Team Playstyle"}
              </span>
              {report.created_at && (
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {formatDate(report.created_at)}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">
              {report.recommended_team_playstyle.playstyle}
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              {report.recommended_team_playstyle.tactical_reason}
            </p>
          </div>

          <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 lg:border-l lg:border-line lg:pl-6">
            <div>
              <dt className="text-xs text-ink-muted">Formation</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                {report.recommended_formation}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">XI Avg OVR</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                {avgOvr}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Super-Subs</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                {liveSubs.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Squad Pool</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                {report.squad_size_used}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-6 border-t border-line pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {report.analysis_mode === "quick_scout"
                ? "Pre-Match Opponent Scouting"
                : "Match Diagnosis"}
            </h3>

            {/* Quick 1-Tap Match Outcome Logger */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-ink-muted">Match Result:</span>
              {["Win", "Draw", "Loss"].map((outcome) => {
                const active = report.match_result === outcome;
                return (
                  <button
                    key={outcome}
                    type="button"
                    disabled={savingOutcome}
                    aria-pressed={active}
                    onClick={() => handleQuickOutcome(outcome)}
                    className={`min-h-[44px] min-w-[54px] rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                      active
                        ? outcome === "Win"
                          ? "border-emerald-500/50 bg-accent text-accent-contrast"
                          : outcome === "Draw"
                            ? "border-amber-500/50 bg-amber-500 text-black"
                            : "border-red-500/50 bg-red-600 text-white"
                        : "border-line bg-muted text-ink-muted hover:text-ink"
                    }`}
                  >
                    {outcome}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-2.5 max-w-4xl text-sm leading-relaxed text-ink">
            {report.match_diagnosis}
          </p>
          {report.notes && (
            <p className="mt-2 text-xs text-ink-muted">Context note: {report.notes}</p>
          )}
        </div>
      </section>

      {/* Main Split Workspace: Tactical Details + Sticky 2D Pitch & Bench Plan */}
      <div
        className={
          isLandscape
            ? "space-y-5"
            : "grid grid-cols-1 gap-5 md:grid-cols-12 md:items-start"
        }
      >
        {/* Right Column (or Top in Landscape): 2D Tactical Pitch + Bench & Super-Sub Plan */}
        <div
          className={
            isLandscape
              ? "grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start"
              : "order-1 space-y-5 md:order-2 md:col-span-5 lg:top-8"
          }
        >
          <div className={isLandscape ? "lg:col-span-8" : ""}>
            <TacticalPitch
              formation={report.recommended_formation}
              startingXI={liveXI}
              individualInstructions={report.individual_instructions}
              orientation={pitchOrientation}
              onToggleOrientation={() =>
                setPitchOrientation((prev) => (prev === "vertical" ? "horizontal" : "vertical"))
              }
              selectedPlayerName={selectedPlayerName}
              onSelectPlayer={setSelectedPlayerName}
              swapMode={swapMode}
              onToggleSwapMode={() => {
                setSwapMode((prev) => !prev);
                setSwapSource(null);
              }}
              swapSource={swapSource}
              onPitchNodeTap={handlePitchNodeTap}
              hasLineupChanges={hasLineupChanges}
              onSaveLineup={handleSaveLineup}
              onResetLineup={handleResetLineup}
              savingLineup={savingLineup}
            />
          </div>

          {/* Bench & Super-Sub Plan Card (Right beside/below 2D Pitch, supports Tap-to-Swap!) */}
          <section
            aria-label="Bench and Super-Sub Plan"
            className={`panel p-5 sm:p-6 ${isLandscape ? "lg:col-span-4" : ""}`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-ink">Bench & Super-Sub Plan</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Tap any substitute to swap onto the 2D pitch.
                </p>
              </div>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {liveSubs.length} players
              </span>
            </div>

            {liveSubs.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                Add 12 to 16 players in My Squad so Tactica can prepare a 4 to 5-man Super-Sub
                bench without overlapping your Starting XI.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {liveSubs.map((sub, idx) => {
                  const isSwapPicked =
                    swapSource?.group === "sub" && swapSource?.index === idx;
                  return (
                    <li key={`${sub.player_name}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleBenchNodeTap(idx, sub)}
                        aria-pressed={isSwapPicked}
                        className={`flex min-h-[56px] w-full flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors ${
                          isSwapPicked
                            ? "border-amber-400 bg-amber-50 dark:bg-amber-950/40"
                            : "border-line bg-muted/50 hover:border-accent hover:bg-accent-soft"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
                              {sub.position_slot}
                            </span>
                            <span className="text-sm font-semibold text-ink">
                              {sub.player_name}
                            </span>
                            <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                              {sub.overall_rating}
                            </span>
                            {sub.is_supersub && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent-contrast">
                                <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                                Super-sub
                              </span>
                            )}
                          </div>
                          <ArrowLeftRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                          <span className="font-medium text-accent">{sub.playstyle}</span>
                          <span className="font-mono text-ink-muted">{sub.sub_timing}</span>
                        </div>

                        <p className="text-xs leading-relaxed text-ink-muted">
                          {sub.impact_reason}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Left Column: Opponent Weaknesses, Actionable Tips, Instructions, Starting XI */}
        <div
          className={
            isLandscape
              ? "grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start"
              : "order-2 space-y-5 md:order-1 md:col-span-7"
          }
        >
          <div className={isLandscape ? "space-y-5 lg:col-span-7" : "space-y-5"}>
            {/* Opponent Weaknesses (3 Points) */}
            {weaknesses.length > 0 && (
              <section className="panel p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">
                    Opponent Weaknesses to Exploit
                  </h3>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {weaknesses.length} gaps
                  </span>
                </div>

                <ul className="mt-4 divide-y divide-line">
                  {weaknesses.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3.5 py-3 first:pt-0 last:pb-0"
                    >
                      <span className="mt-0.5 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 tabular-nums">
                        W{idx + 1}
                      </span>
                      <span className="text-sm leading-relaxed text-ink">{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Next-Match Adjustments */}
            <section className="panel p-6">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">
                  {report.analysis_mode === "quick_scout"
                    ? "Kick-Off Gameplan Priorities"
                    : "Next-Match Adjustments"}
                </h3>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {report.actionable_tips.length} priorities
                </span>
              </div>

              <ol className="mt-4 divide-y divide-line">
                {report.actionable_tips.map((tip, index) => (
                  <li key={index} className="flex items-start gap-4 py-3.5 first:pt-0 last:pb-0">
                    <span className="mt-0.5 font-mono text-xs font-semibold text-accent tabular-nums">
                      0{index + 1}
                    </span>
                    <span className="text-sm leading-relaxed text-ink">{tip}</span>
                  </li>
                ))}
              </ol>
            </section>

            {/* Individual Instructions */}
            <section className="panel p-6">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">Individual Instructions</h3>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {report.individual_instructions.length} active
                </span>
              </div>

              {report.individual_instructions.length === 0 ? (
                <p className="mt-3 text-sm text-ink-muted">
                  No individual instructions are needed for this setup.
                </p>
              ) : (
                <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {report.individual_instructions.map((inst, idx) => {
                    const Icon = INSTRUCTION_ICONS[inst.instruction_type] || Shield;
                    const isFocused = selectedPlayerName === inst.player_name;
                    return (
                      <li key={`${inst.player_name}-${inst.instruction_type}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedPlayerName(inst.player_name)}
                          className={`flex min-h-[60px] h-full w-full items-start gap-3 rounded-xl p-4 text-left transition-colors ${
                            isFocused
                              ? "bg-accent-soft ring-1 ring-accent"
                              : "bg-muted/70 hover:bg-muted"
                          }`}
                        >
                          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <span className="block font-mono text-[11px] font-semibold text-accent">
                              {inst.instruction_type}
                            </span>
                            <span className="mt-0.5 block text-sm font-semibold text-ink">
                              {inst.player_name}
                            </span>
                            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                              {inst.reason}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Starting XI Table List */}
          <section className={`panel overflow-hidden ${isLandscape ? "lg:col-span-5" : ""}`}>
            <div className="flex items-baseline justify-between gap-2 px-6 pt-6 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">Starting XI</h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Selected strictly from your saved squad. Tap a player to inspect on the pitch.
                </p>
              </div>
              <span className="font-mono text-xs text-ink-muted tabular-nums">{liveXI.length}</span>
            </div>

            <ul className="divide-y divide-line border-t border-line">
              {liveXI.map((player, idx) => {
                const isSelected = selectedPlayerName === player.player_name;
                return (
                  <li key={`${player.position_slot}-${player.player_name}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => {
                        if (swapMode) {
                          handlePitchNodeTap(idx, player);
                        } else {
                          setSelectedPlayerName(player.player_name);
                        }
                      }}
                      aria-pressed={isSelected}
                      className={`flex min-h-[54px] w-full items-start gap-3.5 px-6 py-3.5 text-left transition-colors ${
                        isSelected ? "bg-accent-soft" : "hover:bg-muted/60"
                      }`}
                    >
                      <span className="mt-0.5 w-11 shrink-0 font-mono text-xs font-semibold text-accent">
                        {player.position_slot}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-ink">
                            {player.player_name}
                          </span>
                          <span className="shrink-0 font-mono text-sm font-semibold text-ink tabular-nums">
                            {player.overall_rating}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-ink-muted">
                          {player.playstyle}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                          {player.tactical_role_reason}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
