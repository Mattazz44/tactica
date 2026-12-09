import { useEffect, useMemo, useState } from "react";
import { Anchor, MoveUp, Shield, Target } from "lucide-react";
import TacticalPitch from "./TacticalPitch";

const INSTRUCTION_ICONS = {
  Defensive: Shield,
  "Counter Target": Target,
  Anchoring: Anchor,
  Offensive: MoveUp,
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

export default function AnalysisReportView({ report }) {
  const [pitchOrientation, setPitchOrientation] = useState("vertical");
  const [selectedPlayerName, setSelectedPlayerName] = useState(
    report?.starting_xi?.[0]?.player_name || ""
  );

  useEffect(() => {
    setSelectedPlayerName(report?.starting_xi?.[0]?.player_name || "");
  }, [report?.report_id]);

  const avgOvr = useMemo(() => {
    if (!report?.starting_xi?.length) return "0.0";
    const sum = report.starting_xi.reduce((acc, p) => acc + Number(p.overall_rating || 0), 0);
    return (sum / report.starting_xi.length).toFixed(1);
  }, [report]);

  if (!report) return null;
  const isLandscape = pitchOrientation === "horizontal";

  return (
    <div className="space-y-5">
      {/* Unified Executive Tactical Summary Panel */}
      <section aria-label="Tactical summary" className="panel p-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                Recommended Team Playstyle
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
              <dt className="text-xs text-ink-muted">Instructions</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                {report.individual_instructions.length}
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Match Diagnosis
            </h3>
            {report.notes && (
              <span className="rounded-md bg-muted px-2.5 py-1 text-xs text-ink-muted">
                {report.notes}
              </span>
            )}
          </div>
          <p className="mt-2 max-w-4xl text-sm leading-relaxed text-ink">
            {report.match_diagnosis}
          </p>
        </div>
      </section>

      {/* Split Workspace: Tactical Details + Sticky 2D Pitch */}
      <div
        className={
          isLandscape
            ? "space-y-5"
            : "grid grid-cols-1 gap-5 md:grid-cols-12 md:items-start"
        }
      >
        {/* 2D Pitch */}
        <div
          className={
            isLandscape
              ? "w-full"
              : "order-1 md:order-2 md:col-span-5 md:sticky md:top-20 lg:top-8"
          }
        >
          <TacticalPitch
            formation={report.recommended_formation}
            playstyle={report.recommended_team_playstyle.playstyle}
            startingXI={report.starting_xi}
            individualInstructions={report.individual_instructions}
            orientation={pitchOrientation}
            onToggleOrientation={() =>
              setPitchOrientation((prev) => (prev === "vertical" ? "horizontal" : "vertical"))
            }
            selectedPlayerName={selectedPlayerName}
            onSelectPlayer={setSelectedPlayerName}
          />
        </div>

        {/* Tactical Action Plan + Instructions + Starting XI */}
        <div
          className={
            isLandscape
              ? "grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start"
              : "order-2 space-y-5 md:order-1 md:col-span-7"
          }
        >
          <div className={isLandscape ? "space-y-5 lg:col-span-7" : "space-y-5"}>
            {/* Next-Match Adjustments */}
            <section className="panel p-6">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">Next-Match Adjustments</h3>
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

            {/* Super-Sub Impact Bench */}
            <section className="panel p-6">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Super-Sub Impact Bench</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Second-half impact substitutes from your remaining squad.
                  </p>
                </div>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {report.super_subs?.length || 0} subs
                </span>
              </div>

              {!report.super_subs || report.super_subs.length === 0 ? (
                <p className="mt-3 text-xs text-ink-muted">
                  Add more than 11 players in My Squad to receive tailored Super-Sub recommendations.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-line">
                  {report.super_subs.map((sub, idx) => (
                    <li
                      key={`${sub.player_name}-${idx}`}
                      className="flex flex-col gap-1.5 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
                            {sub.primary_position}
                          </span>
                          <span className="text-sm font-semibold text-ink">{sub.player_name}</span>
                          <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                            {sub.overall_rating}
                          </span>
                          <span className="text-xs font-medium text-accent">{sub.playstyle}</span>
                        </div>
                        <p className="text-xs leading-relaxed text-ink-muted">{sub.impact_reason}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-ink-muted sm:flex-col sm:items-end sm:gap-1">
                        <span className="rounded-md bg-muted px-2 py-0.5 font-semibold text-ink">
                          For {sub.target_slot}
                        </span>
                        <span className="tabular-nums">{sub.minute_window}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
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
                          className={`flex h-full w-full items-start gap-3 rounded-xl p-4 text-left transition-colors ${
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
                  Selected strictly from your saved squad. Click a player to inspect on the pitch.
                </p>
              </div>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {report.starting_xi.length}
              </span>
            </div>

            <ul className="divide-y divide-line border-t border-line">
              {report.starting_xi.map((player, idx) => {
                const isSelected = selectedPlayerName === player.player_name;
                return (
                  <li key={`${player.position_slot}-${player.player_name}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedPlayerName(player.player_name)}
                      aria-pressed={isSelected}
                      className={`flex min-h-[52px] w-full items-start gap-3.5 px-6 py-3.5 text-left transition-colors ${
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
