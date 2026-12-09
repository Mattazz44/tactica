import { useMemo } from "react";
import { Anchor, MoveUp, RotateCw, Shield, Target } from "lucide-react";
import { getShortPlayerName, layoutStartingXI } from "../lib/formations";

const INSTRUCTION_META = {
  Defensive: {
    code: "DEF",
    icon: Shield,
    pill: "bg-[#1D4ED8] text-white",
    chip: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-500/30",
  },
  "Counter Target": {
    code: "CTR",
    icon: Target,
    pill: "bg-[#B45309] text-white",
    chip: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-500/30",
  },
  Anchoring: {
    code: "ANC",
    icon: Anchor,
    pill: "bg-[#15803D] text-white",
    chip: "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-500/30",
  },
  Offensive: {
    code: "OFF",
    icon: MoveUp,
    pill: "bg-[#BE123C] text-white",
    chip: "bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-500/30",
  },
};

function VerticalPitchLines() {
  return (
    <svg
      viewBox="0 0 680 1000"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((band) =>
        band % 2 === 0 ? (
          <rect key={band} x="0" y={band * 100} width="680" height="100" fill="#000000" opacity="0.09" />
        ) : null
      )}
      <g fill="none" stroke="rgba(255, 255, 255, 0.28)" strokeWidth="2">
        <rect x="28" y="28" width="624" height="944" rx="4" />
        <line x1="28" y1="500" x2="652" y2="500" />
        <circle cx="340" cy="500" r="80" />
        <circle cx="340" cy="500" r="3.5" fill="rgba(255, 255, 255, 0.4)" />
        <rect x="148" y="28" width="384" height="152" />
        <rect x="238" y="28" width="204" height="56" />
        <path d="M 274 180 A 74 74 0 0 0 406 180" />
        <rect x="148" y="820" width="384" height="152" />
        <rect x="238" y="916" width="204" height="56" />
        <path d="M 274 820 A 74 74 0 0 1 406 820" />
      </g>
    </svg>
  );
}

function HorizontalPitchLines() {
  return (
    <svg
      viewBox="0 0 1050 680"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((band) =>
        band % 2 === 0 ? (
          <rect key={band} x={band * 105} y="0" width="105" height="680" fill="#000000" opacity="0.09" />
        ) : null
      )}
      <g fill="none" stroke="rgba(255, 255, 255, 0.28)" strokeWidth="2">
        <rect x="28" y="28" width="994" height="624" rx="4" />
        <line x1="525" y1="28" x2="525" y2="652" />
        <circle cx="525" cy="340" r="80" />
        <circle cx="525" cy="340" r="3.5" fill="rgba(255, 255, 255, 0.4)" />
        <rect x="28" y="148" width="152" height="384" />
        <rect x="28" y="238" width="56" height="204" />
        <path d="M 180 274 A 74 74 0 0 1 180 406" />
        <rect x="870" y="148" width="152" height="384" />
        <rect x="966" y="238" width="56" height="204" />
        <path d="M 870 274 A 74 74 0 0 0 870 406" />
      </g>
    </svg>
  );
}

export default function TacticalPitch({
  formation,
  playstyle,
  startingXI = [],
  individualInstructions = [],
  orientation = "vertical",
  onToggleOrientation,
  selectedPlayerName,
  onSelectPlayer,
}) {
  const instructionsByPlayer = useMemo(() => {
    const map = new Map();
    for (const inst of individualInstructions) {
      const key = inst.player_name.toLowerCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(inst);
    }
    return map;
  }, [individualInstructions]);

  const nodes = useMemo(
    () => layoutStartingXI(startingXI, orientation),
    [startingXI, orientation]
  );

  const selectedPlayer = useMemo(() => {
    if (!selectedPlayerName) return startingXI[0] || null;
    return (
      startingXI.find((p) => p.player_name === selectedPlayerName) || startingXI[0] || null
    );
  }, [startingXI, selectedPlayerName]);

  const selectedInstructions = selectedPlayer
    ? instructionsByPlayer.get(selectedPlayer.player_name.toLowerCase()) || []
    : [];

  return (
    <section aria-label="2D Tactical Pitch Visualization" className="panel p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h3 className="text-sm font-semibold text-ink">Tactical Pitch</h3>
          <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent tabular-nums">
            {formation}
          </span>
        </div>

        {onToggleOrientation && (
          <button
            type="button"
            onClick={onToggleOrientation}
            aria-label={`Switch pitch to ${orientation === "vertical" ? "landscape" : "vertical"} view`}
            className="hidden min-h-[36px] items-center gap-1.5 rounded-lg bg-muted px-3 text-xs font-medium text-ink transition-colors hover:bg-muted-hover md:inline-flex"
          >
            <RotateCw className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>{orientation === "vertical" ? "Landscape" : "Vertical"}</span>
          </button>
        )}
      </div>

      {/* Minimalist Opta-Style SVG Pitch */}
      <div
        className={`relative w-full overflow-hidden rounded-xl bg-[#14532D] dark:bg-[#0D261C] ${
          orientation === "horizontal" ? "aspect-[105/68]" : "aspect-[68/95]"
        }`}
      >
        {orientation === "horizontal" ? <HorizontalPitchLines /> : <VerticalPitchLines />}

        <div className="relative h-full w-full">
          {nodes.map((node) => {
            const { player } = node;
            const playerInst = instructionsByPlayer.get(player.player_name.toLowerCase()) || [];
            const isSelected = selectedPlayer?.player_name === player.player_name;

            return (
              <button
                key={node.key}
                type="button"
                onClick={() => onSelectPlayer?.(player.player_name)}
                aria-pressed={isSelected}
                aria-label={`${player.position_slot} ${player.player_name}, OVR ${player.overall_rating}, ${player.playstyle}`}
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
                className={`group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 focus-visible:rounded-xl ${
                  isSelected ? "z-20" : "z-10"
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full font-mono text-xs font-bold tabular-nums shadow-sm transition-colors sm:h-10 sm:w-10 ${
                      isSelected
                        ? "bg-accent text-accent-contrast ring-2 ring-white"
                        : "bg-white text-[#0F172A] group-hover:bg-slate-100 dark:bg-[#121215] dark:text-[#F8FAFC] dark:ring-1 dark:ring-white/35 dark:group-hover:bg-[#18181B]"
                    }`}
                  >
                    {player.overall_rating}
                  </span>

                  {playerInst.length > 0 && (
                    <span
                      title={`${playerInst[0].instruction_type}: ${playerInst[0].reason}`}
                      className={`absolute -right-2.5 -top-1.5 rounded px-1 py-0.2 font-mono text-[9px] font-bold leading-tight shadow-sm ${
                        (INSTRUCTION_META[playerInst[0].instruction_type] || INSTRUCTION_META.Defensive)
                          .pill
                      }`}
                    >
                      {(INSTRUCTION_META[playerInst[0].instruction_type] || INSTRUCTION_META.Defensive)
                        .code}
                    </span>
                  )}
                </span>

                <span
                  className={`max-w-[84px] truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium leading-tight tracking-tight ${
                    isSelected
                      ? "bg-[#09090B] text-white ring-1 ring-white/40"
                      : "bg-[#09090B]/80 text-white"
                  }`}
                >
                  <span className="mr-1 font-mono text-[9px] text-emerald-300">
                    {player.position_slot}
                  </span>
                  {getShortPlayerName(player.player_name)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Player Tactical Inspector */}
      {selectedPlayer && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent">
                {selectedPlayer.position_slot}
              </span>
              <span className="text-sm font-semibold text-ink">{selectedPlayer.player_name}</span>
              <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
                OVR {selectedPlayer.overall_rating}
              </span>
            </div>
            <span className="text-xs font-medium text-accent">{selectedPlayer.playstyle}</span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            {selectedPlayer.tactical_role_reason}
          </p>

          {selectedInstructions.length > 0 && (
            <div className="mt-3 space-y-2">
              {selectedInstructions.map((inst, idx) => {
                const meta = INSTRUCTION_META[inst.instruction_type] || INSTRUCTION_META.Defensive;
                const Icon = meta.icon;
                return (
                  <div key={`${inst.instruction_type}-${idx}`} className="flex items-start gap-2 text-xs">
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${meta.chip}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {inst.instruction_type}
                    </span>
                    <span className="text-ink-muted">{inst.reason}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Subtle Instruction Legend */}
      {individualInstructions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-3 text-[11px] text-ink-muted">
          <span className="font-medium text-ink">Instructions:</span>
          {Object.entries(INSTRUCTION_META).map(([label, meta]) => (
            <span key={label} className="inline-flex items-center gap-1">
              <span className={`rounded px-1 font-mono text-[9px] font-bold ${meta.pill}`}>
                {meta.code}
              </span>
              <span>{label}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
