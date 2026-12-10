import { useEffect, useMemo, useRef, useState } from "react";
import { Anchor, ArrowUp, Check, ChevronDown, Shield } from "lucide-react";
import { updateReportLineup } from "../lib/api";
import {
  deriveDynamicInstructions,
  evaluatePlaystyleSynergy,
  getShortPlayerName,
  layoutStartingXI,
} from "../lib/formations";
import JerseyBadge from "./JerseyBadge";

const TEAM_PLAYSTYLE_OPTIONS = [
  { name: "Long Ball Counter", hint: "Blok rendah & transisi vertikal cepat" },
  { name: "Quick Counter", hint: "Pressing tinggi & serangan kilat" },
  { name: "Possession Game", hint: "Kontrol tempo & segitiga umpan pendek" },
  { name: "Out Wide", hint: "Overlap sayap & umpan silang akurat" },
  { name: "Long Ball", hint: "Umpan jauh langsung ke target udara" },
];

function PlaystyleCustomDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(() =>
    Math.max(0, TEAM_PLAYSTYLE_OPTIONS.findIndex((opt) => opt.name === value))
  );
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);

  useEffect(() => {
    if (!open) return;
    function onOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = (prev + 1) % TEAM_PLAYSTYLE_OPTIONS.length;
          optionRefs.current[next]?.focus();
          return next;
        });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = (prev - 1 + TEAM_PLAYSTYLE_OPTIONS.length) % TEAM_PLAYSTYLE_OPTIONS.length;
          optionRefs.current[next]?.focus();
          return next;
        });
      }
    }
    window.addEventListener("mousedown", onOutsideClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onOutsideClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function selectOption(name) {
    onChange(name);
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        id="pitch-playstyle-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls="pitch-playstyle-menu"
        aria-label={`Team Playstyle: ${value}`}
        onClick={() => {
          const idx = Math.max(0, TEAM_PLAYSTYLE_OPTIONS.findIndex((o) => o.name === value));
          setFocusedIndex(idx);
          setOpen((prev) => !prev);
        }}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:bg-canvas"
      >
        <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
        <span>{value}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-ink-muted transition-transform duration-200 ${
            open ? "rotate-180 text-ink" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id="pitch-playstyle-menu"
          role="listbox"
          aria-label="Pilih Team Playstyle"
          className="absolute left-0 top-[calc(100%+8px)] z-50 w-64 rounded-xl border border-line bg-surface p-1.5 shadow-popover"
        >
          {TEAM_PLAYSTYLE_OPTIONS.map((opt, idx) => {
            const isActive = opt.name === value;
            return (
              <button
                key={opt.name}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isActive}
                tabIndex={focusedIndex === idx ? 0 : -1}
                onClick={() => selectOption(opt.name)}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                  isActive
                    ? "bg-pitch/70 text-ink"
                    : "text-ink hover:bg-canvas"
                }`}
              >
                <div className="min-w-0">
                  <p className={`truncate text-xs ${isActive ? "font-semibold" : "font-medium"}`}>
                    {opt.name}
                  </p>
                  <p className="truncate text-[11px] text-ink-muted">{opt.hint}</p>
                </div>
                {isActive && (
                  <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Clean 4-3-3 demo lineup matching 03_Pitch_Formasi when SQLite has fewer than 11 players
const DEMO_STARTING_XI = [
  { position_slot: "GK", player_name: "Courtois", overall_rating: 89, playstyle: "Defensive Goalkeeper", tactical_role_reason: "Solid shot-stopping and box command." },
  { position_slot: "LB", player_name: "T. Hernández", overall_rating: 86, playstyle: "Offensive Full-back", tactical_role_reason: "Overlaps rapidly on left transitions." },
  { position_slot: "LCB", player_name: "R. Araújo", overall_rating: 85, playstyle: "Destroyer", tactical_role_reason: "Aggressive front-foot duels against strikers." },
  { position_slot: "RCB", player_name: "Van Dijk", overall_rating: 90, playstyle: "Build Up", tactical_role_reason: "Calm cover and aerial dominance." },
  { position_slot: "RB", player_name: "Alexander-Arnold", overall_rating: 87, playstyle: "Offensive Full-back", tactical_role_reason: "Early diagonal switches to wingers." },
  { position_slot: "DMF", player_name: "Rodri", overall_rating: 91, playstyle: "Anchor Man", tactical_role_reason: "Screens Zone 14 and shields center-backs." },
  { position_slot: "LCMF", player_name: "Bellingham", overall_rating: 90, playstyle: "Hole Player", tactical_role_reason: "Late vertical runs into penalty box." },
  { position_slot: "RCMF", player_name: "De Bruyne", overall_rating: 89, playstyle: "Creative Playmaker", tactical_role_reason: "Through-ball supplier into half-spaces." },
  { position_slot: "LWF", player_name: "Vinícius Jr.", overall_rating: 91, playstyle: "Prolific Winger", tactical_role_reason: "Direct 1v1 wing isolation." },
  { position_slot: "RWF", player_name: "Salah", overall_rating: 90, playstyle: "Roaming Flank", tactical_role_reason: "Cuts inside onto left foot." },
  { position_slot: "CF", player_name: "K. Mbappé", overall_rating: 92, playstyle: "Goal Poacher", tactical_role_reason: "Attacks space behind high defensive lines." },
];

const DEMO_BENCH = [
  { position_slot: "CF", player_name: "E. Haaland", overall_rating: 91, playstyle: "Fox in the Box", is_supersub: true, sub_timing: "Menit 60+", impact_reason: "Clinical second-half finisher." },
  { position_slot: "RWF", player_name: "L. Yamal", overall_rating: 88, playstyle: "Prolific Winger", is_supersub: true, sub_timing: "Menit 65+", impact_reason: "Fresh wing agility against tired full-backs." },
  { position_slot: "CB", player_name: "Rüdiger", overall_rating: 85, playstyle: "Destroyer", is_supersub: false, sub_timing: "Menit 70+", impact_reason: "Defensive reinforcement." },
  { position_slot: "CMF", player_name: "Valverde", overall_rating: 87, playstyle: "Box-to-Box", is_supersub: false, sub_timing: "Menit 70+", impact_reason: "Midfield pressing energy." },
  { position_slot: "RB", player_name: "Kimmich", overall_rating: 86, playstyle: "Orchestrator", is_supersub: false, sub_timing: "Menit 75+", impact_reason: "Late tempo control." },
];

const DEMO_INSTRUCTIONS = [
  { instruction_type: "Counter Target", player_name: "K. Mbappé", reason: "Tetap di garis depan untuk transisi kilat." },
  { instruction_type: "Anchoring", player_name: "Rodri", reason: "Menjaga poros tengah di depan duet bek tengah." },
];

function buildXIModelFromSquad(squadPlayers) {
  const slots = ["GK", "LB", "LCB", "RCB", "RB", "DMF", "LCMF", "RCMF", "LWF", "RWF", "CF"];
  const used = new Set();
  const pick = (preferred) => {
    const remaining = squadPlayers.filter((p) => !used.has(p.id));
    for (const pos of preferred) {
      const match = remaining.find((p) => p.primary_position === pos);
      if (match) {
        used.add(match.id);
        return match;
      }
    }
    const fallback = remaining[0];
    if (fallback) used.add(fallback.id);
    return fallback;
  };

  const slotPref = {
    GK: ["GK"],
    LB: ["LB", "CB", "RB"],
    LCB: ["CB", "DMF", "LB"],
    RCB: ["CB", "DMF", "RB"],
    RB: ["RB", "CB", "LB"],
    DMF: ["DMF", "CMF", "CB"],
    LCMF: ["CMF", "AMF", "DMF"],
    RCMF: ["CMF", "AMF", "DMF"],
    LWF: ["LWF", "AMF", "CF"],
    RWF: ["RWF", "AMF", "CF"],
    CF: ["CF", "LWF", "RWF", "AMF"],
  };

  const xi = slots
    .map((slot) => {
      const p = pick(slotPref[slot]);
      if (!p) return null;
      return {
        position_slot: slot,
        player_name: p.name,
        overall_rating: p.overall_rating,
        playstyle: p.playstyle,
        tactical_role_reason: p.key_strengths || `${p.playstyle} di posisi ${slot}.`,
      };
    })
    .filter(Boolean);

  const bench = squadPlayers
    .filter((p) => !used.has(p.id))
    .sort((a, b) => Number(b.is_supersub) - Number(a.is_supersub) || b.overall_rating - a.overall_rating)
    .slice(0, 5)
    .map((p) => ({
      position_slot: p.primary_position,
      player_name: p.name,
      overall_rating: p.overall_rating,
      playstyle: p.playstyle,
      is_supersub: Boolean(p.is_supersub),
      sub_timing: p.is_supersub ? "Menit 60+ (Super-sub)" : "Menit 70+ (Rotasi)",
      impact_reason: p.key_strengths || "Opsi pergantian babak kedua.",
    }));

  const cf = xi.find((p) => p.position_slot === "CF");
  const dmf = xi.find((p) => p.position_slot === "DMF");
  const instructions = [];
  if (cf) {
    instructions.push({
      instruction_type: "Counter Target",
      player_name: cf.player_name,
      reason: "Menjaga ancaman serangan balik di garis pertahanan lawan.",
    });
  }
  if (dmf) {
    instructions.push({
      instruction_type: "Anchoring",
      player_name: dmf.player_name,
      reason: "Menjaga poros tengah di depan duet bek tengah.",
    });
  }
  return { xi, bench, instructions };
}

export default function PitchView({
  activeReport,
  squadPlayers = [],
  onReportUpdated,
  onRegisterPrimaryAction,
  onAddNotification,
  onOpenSquad,
}) {
  const sourceState = useMemo(() => {
    if (activeReport && activeReport.starting_xi?.length === 11) {
      return {
        mode: "report",
        formation: activeReport.recommended_formation || "4-3-3",
        playstyle: activeReport.recommended_team_playstyle?.playstyle || "Long Ball Counter",
        xi: activeReport.starting_xi,
        bench: activeReport.super_subs || [],
        instructions: activeReport.individual_instructions || [],
      };
    }
    if (squadPlayers.length >= 11) {
      const built = buildXIModelFromSquad(squadPlayers);
      return {
        mode: "squad",
        formation: "4-3-3",
        playstyle: "Long Ball Counter",
        xi: built.xi,
        bench: built.bench,
        instructions: built.instructions,
      };
    }
    return {
      mode: "demo",
      formation: "4-3-3",
      playstyle: "Long Ball Counter",
      xi: DEMO_STARTING_XI,
      bench: DEMO_BENCH,
      instructions: DEMO_INSTRUCTIONS,
    };
  }, [activeReport, squadPlayers]);

  const [workingXI, setWorkingXI] = useState(sourceState.xi);
  const [workingBench, setWorkingBench] = useState(sourceState.bench);
  const [selectedPlaystyle, setSelectedPlaystyle] = useState(sourceState.playstyle);
  const [playstyleOverridden, setPlaystyleOverridden] = useState(false);
  const [swapSource, setSwapSource] = useState(null);
  const [recentSwaps, setRecentSwaps] = useState([]);
  const [barsAnimated, setBarsAnimated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    setWorkingXI(sourceState.xi);
    setWorkingBench(sourceState.bench);
    setSelectedPlaystyle(sourceState.playstyle);
    setPlaystyleOverridden(false);
    setSwapSource(null);
  }, [sourceState]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setBarsAnimated(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (recentSwaps.length === 0) return;
    const timer = setTimeout(() => setRecentSwaps([]), 680);
    return () => clearTimeout(timer);
  }, [recentSwaps]);

  const nodes = useMemo(() => layoutStartingXI(workingXI, "vertical"), [workingXI]);
  const synergyRows = useMemo(
    () => evaluatePlaystyleSynergy(workingXI, selectedPlaystyle),
    [workingXI, selectedPlaystyle]
  );

  const activeInstructions = useMemo(() => {
    if (!playstyleOverridden && sourceState.mode === "report" && sourceState.instructions.length > 0) {
      return sourceState.instructions;
    }
    return deriveDynamicInstructions(workingXI, selectedPlaystyle);
  }, [playstyleOverridden, sourceState.mode, sourceState.instructions, workingXI, selectedPlaystyle]);

  const collectiveStrength = useMemo(() => {
    const all = [...workingXI, ...workingBench];
    const sum = all.reduce((acc, p) => acc + Number(p.overall_rating || 85), 0);
    return Math.round(sum * 2.18);
  }, [workingXI, workingBench]);

  const instructionsMap = useMemo(() => {
    const map = new Map();
    for (const inst of activeInstructions) {
      const key = String(inst.player_name || "").toLowerCase();
      if (!map.has(key)) map.set(key, inst);
    }
    return map;
  }, [activeInstructions]);

  function handlePlaystyleChange(nextStyle) {
    setSelectedPlaystyle(nextStyle);
    setPlaystyleOverridden(true);
    setStatusMsg(`Analisis Line Synergy & Instruksi Individu diperbarui untuk ${nextStyle}.`);
  }

  function handleTapPlayer(group, index) {
    if (!swapSource) {
      setSwapSource({ group, index });
      return;
    }
    if (swapSource.group === group && swapSource.index === index) {
      setSwapSource(null);
      return;
    }

    if (swapSource.group === "xi" && group === "xi") {
      const next = workingXI.map((p) => ({ ...p }));
      const a = next[swapSource.index];
      const b = next[index];
      next[swapSource.index] = { ...b, position_slot: a.position_slot };
      next[index] = { ...a, position_slot: b.position_slot };
      setWorkingXI(next);
      setPlaystyleOverridden(true);
      setRecentSwaps([`xi-${swapSource.index}`, `xi-${index}`]);
      setStatusMsg(`Posisi ${a.player_name} dan ${b.player_name} ditukar.`);
    } else {
      const xiIdx = swapSource.group === "xi" ? swapSource.index : index;
      const benchIdx = swapSource.group === "bench" ? swapSource.index : index;
      const nextXI = workingXI.map((p) => ({ ...p }));
      const nextBench = workingBench.map((b) => ({ ...b }));
      const starter = nextXI[xiIdx];
      const sub = nextBench[benchIdx];
      if (starter && sub) {
        nextXI[xiIdx] = {
          position_slot: starter.position_slot,
          player_name: sub.player_name,
          overall_rating: sub.overall_rating,
          playstyle: sub.playstyle,
          tactical_role_reason: sub.impact_reason || starter.tactical_role_reason,
        };
        nextBench[benchIdx] = {
          ...sub,
          position_slot: starter.position_slot,
          player_name: starter.player_name,
          overall_rating: starter.overall_rating,
          playstyle: starter.playstyle,
          is_supersub: false,
        };
        setWorkingXI(nextXI);
        setWorkingBench(nextBench);
        setPlaystyleOverridden(true);
        setRecentSwaps([`xi-${xiIdx}`, `bench-${benchIdx}`]);
        setStatusMsg(`${sub.player_name} masuk Starting XI menggantikan ${starter.player_name}.`);
      }
    }
    setSwapSource(null);
  }

  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: saving ? "Menyimpan..." : "Simpan lineup",
      disabled: saving,
      onClick: async () => {
        setSaving(true);
        try {
          if (activeReport?.report_id) {
            const updated = await updateReportLineup(activeReport.report_id, {
              starting_xi: workingXI,
              super_subs: workingBench,
            });
            onReportUpdated?.(updated);
          }
          const msg = `Formasi ${sourceState.formation} ${selectedPlaystyle} disimpan`;
          setStatusMsg(msg);
          onAddNotification?.(msg);
        } catch (err) {
          setStatusMsg(err.message || "Gagal menyimpan lineup ke server.");
        } finally {
          setSaving(false);
        }
      },
    });
  }, [
    onRegisterPrimaryAction,
    saving,
    activeReport,
    workingXI,
    workingBench,
    sourceState.formation,
    selectedPlaystyle,
    onReportUpdated,
    onAddNotification,
  ]);

  const legendItems = activeInstructions.slice(0, 3);

  return (
    <div className="space-y-4">
      {sourceState.mode === "demo" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-ink-muted">
          <span>
            Menampilkan <strong>Demo Pitch 4-3-3</strong>. Unggah minimal 11 pemain di{" "}
            <strong>My Squad</strong> untuk menampilkan skuad Anda sendiri.
          </span>
          <button
            type="button"
            onClick={onOpenSquad}
            className="inline-flex min-h-[44px] items-center rounded-full px-2 font-semibold text-accent-dark underline-offset-2 hover:underline"
          >
            Buka My Squad
          </button>
        </div>
      )}

      {/* 2-Column Workspace matching 03_Pitch_Formasi */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-11">
        {/* LEFT COLUMN: 2D Pastel-Mint Tactical Pitch + External Tactical Legend Bar */}
        <section
          aria-label="2D Tactical Pitch Visualization"
          className="space-y-3 lg:col-span-5"
        >
          <div className="relative min-h-[540px] aspect-[524/676] w-full overflow-hidden rounded-2xl border border-[#D4E5DD] bg-pitch">
            <svg
              viewBox="0 0 524 676"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <rect x="16" y="16" width="492" height="644" rx="10" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" />
              <line x1="16" y1="338" x2="508" y2="338" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" />
              <circle cx="262" cy="338" r="58" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" />
              <circle cx="262" cy="338" r="3.5" fill="#FFFFFF" />
              {/* Top penalty area */}
              <rect x="136" y="16" width="252" height="92" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" />
              <rect x="200" y="16" width="124" height="34" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.9" />
              {/* Bottom penalty area with generous breathing room around GK */}
              <rect x="136" y="544" width="252" height="116" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" />
              <rect x="200" y="618" width="124" height="42" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.9" />
            </svg>

            {/* 11 Interactive Starting XI Nodes */}
            {nodes.map((node) => {
              const { player, index } = node;
              const isSelected = swapSource?.group === "xi" && swapSource?.index === index;
              const isSwapped = recentSwaps.includes(`xi-${index}`);
              const inst = instructionsMap.get(String(player.player_name || "").toLowerCase());
              const isCtr = inst?.instruction_type === "Counter Target";
              const isAnc = inst?.instruction_type === "Anchoring";
              const isDef = inst?.instruction_type === "Defensive";
              const isOff = inst?.instruction_type === "Offensive";

              return (
                <button
                  key={node.key}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${player.position_slot} ${player.player_name}, OVR ${player.overall_rating}, ${player.playstyle}`}
                  onClick={() => handleTapPlayer("xi", index)}
                  style={{ left: `${node.x}%`, top: `${node.y}%` }}
                  className={`group absolute flex min-h-[48px] min-w-[48px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 transition-all duration-300 ease-out ${
                    isSelected
                      ? "z-20 scale-[1.07]"
                      : isSwapped
                        ? "z-20 scale-[1.04]"
                        : "z-10 hover:scale-[1.04]"
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <JerseyBadge
                      name={player.player_name}
                      position={player.position_slot}
                      size="lg"
                      className={`transition-all duration-300 ease-out ${
                        isSelected
                          ? "ring-4 ring-accent/45"
                          : isSwapped
                            ? "ring-4 ring-accent/35"
                            : "group-hover:ring-4 group-hover:ring-white/80"
                      }`}
                    />

                    {/* Dark OVR rating pill bottom-right */}
                    <span className="absolute -bottom-1 -right-2 rounded-full bg-ink px-1.5 py-0.5 font-mono text-[10.5px] font-bold leading-none text-white tabular-nums">
                      {player.overall_rating}
                    </span>

                    {/* Visual Individual Instruction Badge pinned top-left (-top-2 -left-2 z-20) */}
                    {isCtr && (
                      <span
                        title={`Counter Target: ${inst.reason}`}
                        className="absolute -left-2 -top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white bg-[#DC2626] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white shadow-sm"
                      >
                        <ArrowUp className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                        CTR
                      </span>
                    )}
                    {isAnc && (
                      <span
                        title={`Anchoring: ${inst.reason}`}
                        className="absolute -left-2 -top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white bg-[#2563EB] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white shadow-sm"
                      >
                        <Anchor className="h-2.5 w-2.5 stroke-[2.5]" aria-hidden="true" />
                        ANC
                      </span>
                    )}
                    {isDef && (
                      <span
                        title={`Defensive: ${inst.reason}`}
                        className="absolute -left-2 -top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white bg-[#334155] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white shadow-sm"
                      >
                        <Shield className="h-2.5 w-2.5 stroke-[2.5]" aria-hidden="true" />
                        DEF
                      </span>
                    )}
                    {isOff && (
                      <span
                        title={`Offensive: ${inst.reason}`}
                        className="absolute -left-2 -top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white bg-accent-dark px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white shadow-sm"
                      >
                        <ArrowUp className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                        OFF
                      </span>
                    )}
                    {inst && !isCtr && !isAnc && !isDef && !isOff && (
                      <span
                        title={`${inst.instruction_type}: ${inst.reason}`}
                        className="absolute -left-2 -top-2 z-20 inline-flex items-center rounded-full border border-white bg-ink px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white shadow-sm"
                      >
                        {inst.instruction_type.slice(0, 3).toUpperCase()}
                      </span>
                    )}
                  </span>

                  <span className="max-w-[104px] truncate rounded px-1 text-center text-[11.5px] font-semibold leading-tight text-ink">
                    {getShortPlayerName(player.player_name)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tactical Instruction Legend placed cleanly OUTSIDE the pitch box (zero GK overlap!) */}
          {legendItems.length > 0 && (
            <div
              aria-label="Legenda instruksi individu"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-ink"
            >
              <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">
                Instruksi Individu
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {legendItems.map((inst) => (
                  <span
                    key={`${inst.instruction_type}-${inst.player_name}`}
                    className="inline-flex items-center gap-1.5 font-medium text-ink"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        inst.instruction_type === "Counter Target"
                          ? "bg-[#DC2626]"
                          : inst.instruction_type === "Anchoring"
                            ? "bg-[#2563EB]"
                            : inst.instruction_type === "Defensive"
                              ? "bg-[#334155]"
                              : inst.instruction_type === "Offensive"
                                ? "bg-accent-dark"
                                : "bg-ink"
                      }`}
                    />
                    <span>
                      {inst.instruction_type} ({getShortPlayerName(inst.player_name)})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Formation Header + Playstyle + Collective Strength + Line Synergy + Bench */}
        <section className="space-y-6 lg:col-span-7">
          {/* Header Row */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[26px] font-bold tracking-tight text-ink">
                  Formasi {sourceState.formation}
                </h1>

                {/* Custom Team Playstyle Dropdown (zero native OS select!) */}
                <PlaystyleCustomDropdown
                  value={selectedPlaystyle}
                  onChange={handlePlaystyleChange}
                />
              </div>

              {/* Collective Strength Badge */}
              <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-2 text-xs">
                <span className="font-medium text-ink-muted">Collective Strength:</span>
                <span className="font-mono text-[13px] font-bold text-ink tabular-nums">
                  {collectiveStrength}
                </span>
              </div>
            </div>

            <p className="text-[13.5px] text-ink-muted">
              {swapSource
                ? "Pemain terpilih. Sekarang tap pemain lain di pitch atau di daftar Bench untuk menukar posisi."
                : statusMsg || "Tap satu pemain di pitch, lalu tap pemain lain atau bench untuk menukar posisi."}
            </p>
            {statusMsg && !swapSource && (
              <span role="status" className="sr-only">
                {statusMsg}
              </span>
            )}
          </div>

          {/* LINE SYNERGY Section */}
          <div className="space-y-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-muted">
              LINE SYNERGY
            </h2>
            <div className="divide-y divide-muted">
              {synergyRows.map((row) => (
                <div
                  key={row.line}
                  className="flex items-center gap-4 py-2.5 sm:gap-5"
                >
                  <span className="w-20 shrink-0 text-sm font-semibold text-ink">
                    {row.line}
                  </span>
                  <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-line">
                    <div
                      className={`h-full rounded-full transition-[width,background-color] duration-500 ease-out ${
                        row.status === "caution" ? "bg-[#D97706]" : "bg-accent"
                      }`}
                      style={{ width: barsAnimated ? `${row.score}%` : "0%" }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono text-base font-bold text-ink tabular-nums">
                    {row.score}
                  </span>
                  <span
                    className={`hidden w-32 shrink-0 text-right text-xs font-medium sm:inline ${
                      row.status === "caution"
                        ? "text-[#92400E]"
                        : row.status === "optimal"
                          ? "text-accent-dark"
                          : "text-ink-muted"
                    }`}
                  >
                    {row.statusText}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* BENCH Section */}
          <section aria-label="Bench and Super-Sub Plan" className="space-y-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-muted">
              BENCH
            </h2>
            {workingBench.length === 0 ? (
              <p className="rounded-xl border border-line bg-surface p-4 text-xs text-ink-muted">
                Tambahkan lebih dari 11 pemain di My Squad untuk menampilkan opsi Bench dan Super-sub.
              </p>
            ) : (
              <ul className="divide-y divide-muted">
                {workingBench.map((sub, idx) => {
                  const isSelected = swapSource?.group === "bench" && swapSource?.index === idx;
                  const isSwapped = recentSwaps.includes(`bench-${idx}`);
                  return (
                    <li key={`${sub.player_name}-${idx}`}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleTapPlayer("bench", idx)}
                        className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-all duration-300 ease-out ${
                          isSelected
                            ? "bg-pitch ring-2 ring-accent/50"
                            : isSwapped
                              ? "bg-pitch/80 ring-2 ring-accent/40"
                              : "hover:-translate-y-0.5 hover:bg-surface"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <JerseyBadge
                            name={sub.player_name}
                            position={sub.position_slot}
                            size="sm"
                            showInitials={false}
                          />
                          <span className="w-9 shrink-0 font-mono text-xs text-ink-muted">
                            {sub.position_slot}
                          </span>
                          <span className="truncate text-[14.5px] font-semibold text-ink">
                            {sub.player_name}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          {sub.is_supersub && (
                            <span className="rounded-full bg-supersub-bg px-2.5 py-1 text-xs font-medium text-supersub-ink">
                              Super-sub
                            </span>
                          )}
                          <span className="w-8 text-right font-mono text-base font-bold text-ink tabular-nums">
                            {sub.overall_rating}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </section>
      </div>
    </div>
  );
}
