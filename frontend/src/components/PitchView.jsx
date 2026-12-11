import { useEffect, useMemo, useRef, useState } from "react";
import { Anchor, ArrowUp, Check, ChevronDown, Plus, Shield, ShieldCheck, Trash2, X } from "lucide-react";
import { updateReportLineup } from "../lib/api";
import {
  deriveDynamicInstructions,
  evaluatePlaystyleSynergy,
  FORMATION_OPTIONS,
  getShortPlayerName,
  layoutStartingXI,
  remapStartingXIToFormation,
} from "../lib/formations";
import { useAnimatedNumber } from "../lib/useMotion";
import JerseyBadge from "./JerseyBadge";

function ScoreboardValue({ value, duration = 340, className = "" }) {
  const animated = useAnimatedNumber(value, duration);
  return <span className={className}>{animated}</span>;
}

const TEAM_PLAYSTYLE_OPTIONS = [
  { name: "Long Ball Counter", hint: "Blok rendah & transisi vertikal cepat" },
  { name: "Quick Counter", hint: "Pressing tinggi & serangan kilat" },
  { name: "Possession Game", hint: "Kontrol tempo & segitiga umpan pendek" },
  { name: "Out Wide", hint: "Overlap sayap & umpan silang akurat" },
  { name: "Long Ball", hint: "Umpan jauh langsung ke target udara" },
];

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

function CustomOptionDropdown({
  id,
  ariaLabel,
  triggerContent,
  triggerClassName,
  options,
  value,
  onChange,
  menuWidthClass = "w-64",
}) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(() =>
    Math.max(0, options.findIndex((opt) => opt.value === value))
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
          const next = (prev + 1) % options.length;
          optionRefs.current[next]?.focus();
          return next;
        });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = (prev - 1 + options.length) % options.length;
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
  }, [open, options.length]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        id={`${id}-trigger`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-label={ariaLabel}
        onClick={() => {
          const idx = Math.max(0, options.findIndex((o) => o.value === value));
          setFocusedIndex(idx);
          setOpen((prev) => !prev);
        }}
        className={triggerClassName}
      >
        {triggerContent(open)}
      </button>

      {open && (
        <div
          id={`${id}-menu`}
          role="listbox"
          aria-label={ariaLabel}
          className={`animate-popover-enter absolute left-0 top-[calc(100%+8px)] z-50 ${menuWidthClass} rounded-xl border border-line bg-surface p-1.5 shadow-popover`}
        >
          {options.map((opt, idx) => {
            const isActive = opt.value === value;
            return (
              <button
                key={opt.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isActive}
                tabIndex={focusedIndex === idx ? 0 : -1}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                  isActive ? "bg-pitch/70 text-ink" : "text-ink hover:bg-canvas"
                }`}
              >
                <div className="min-w-0">
                  <p className={`truncate text-xs ${isActive ? "font-semibold" : "font-medium"}`}>
                    {opt.label}
                  </p>
                  {opt.hint && <p className="truncate text-[11px] text-ink-muted">{opt.hint}</p>}
                </div>
                {isActive && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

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

  const instructions = deriveDynamicInstructions(xi, "Long Ball Counter");
  return { xi, bench, instructions };
}

export default function PitchView({
  activeReport,
  squadPlayers = [],
  activeManager = null,
  gamePlans = [],
  activeGamePlan = null,
  pendingHalfTimeSubs = null,
  onConsumeHalfTimeSubs,
  onSelectGamePlan,
  onSaveGamePlan,
  onDeleteGamePlan,
  onOpenManagersModal,
  onPitchContextChange,
  onReportUpdated,
  onRegisterPrimaryAction,
  onAddNotification,
  onOpenSquad,
}) {
  const sourceState = useMemo(() => {
    if (activeGamePlan && activeGamePlan.starting_xi?.length === 11) {
      return {
        mode: "plan",
        planId: activeGamePlan.id,
        formation: activeGamePlan.formation || "4-3-3",
        playstyle: activeGamePlan.team_playstyle || "Long Ball Counter",
        xi: activeGamePlan.starting_xi,
        bench: activeGamePlan.super_subs || [],
        instructions: activeGamePlan.individual_instructions || [],
      };
    }
    if (activeReport && activeReport.starting_xi?.length === 11) {
      return {
        mode: "report",
        planId: null,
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
        planId: null,
        formation: "4-3-3",
        playstyle: "Long Ball Counter",
        xi: built.xi,
        bench: built.bench,
        instructions: built.instructions,
      };
    }
    return {
      mode: "demo",
      planId: null,
      formation: "4-3-3",
      playstyle: "Long Ball Counter",
      xi: DEMO_STARTING_XI,
      bench: DEMO_BENCH,
      instructions: DEMO_INSTRUCTIONS,
    };
  }, [activeGamePlan, activeReport, squadPlayers]);

  const [workingXI, setWorkingXI] = useState(sourceState.xi);
  const [workingBench, setWorkingBench] = useState(sourceState.bench);
  const [selectedFormation, setSelectedFormation] = useState(sourceState.formation);
  const [selectedPlaystyle, setSelectedPlaystyle] = useState(sourceState.playstyle);
  const [playstyleOverridden, setPlaystyleOverridden] = useState(false);
  const [swapSource, setSwapSource] = useState(null);
  const [recentSwaps, setRecentSwaps] = useState([]);
  const [tacticPulse, setTacticPulse] = useState(0);
  const [barsAnimated, setBarsAnimated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planNameDraft, setPlanNameDraft] = useState("");
  const consumedHalfTimeRef = useRef(null);

  useEffect(() => {
    setWorkingXI(sourceState.xi);
    setWorkingBench(sourceState.bench);
    setSelectedFormation(sourceState.formation);
    setSelectedPlaystyle(sourceState.playstyle);
    setPlaystyleOverridden(false);
    setSwapSource(null);
  }, [sourceState]);

  // Apply Half-Time substitutions cleanly when user clicks "Terapkan ke Pitch" from Match Analyzer
  useEffect(() => {
    if (!pendingHalfTimeSubs || pendingHalfTimeSubs.length === 0) return;
    if (consumedHalfTimeRef.current === pendingHalfTimeSubs) return;
    consumedHalfTimeRef.current = pendingHalfTimeSubs;

    const nextXI = workingXI.map((p) => ({ ...p }));
    const nextBench = workingBench.map((b) => ({ ...b }));
    const swappedNames = [];
    const swappedKeys = [];

    for (const sub of pendingHalfTimeSubs) {
      const xiIdx = nextXI.findIndex(
        (p) => p.player_name.toLowerCase() === String(sub.sub_out || "").toLowerCase()
      );
      if (xiIdx === -1) continue;

      const starter = nextXI[xiIdx];
      const benchIdx = nextBench.findIndex(
        (b) => b.player_name.toLowerCase() === String(sub.sub_in || "").toLowerCase()
      );

      if (benchIdx !== -1) {
        const incoming = nextBench[benchIdx];
        nextXI[xiIdx] = {
          position_slot: starter.position_slot,
          player_name: incoming.player_name,
          overall_rating: incoming.overall_rating,
          playstyle: incoming.playstyle,
          tactical_role_reason: sub.reason || starter.tactical_role_reason,
        };
        nextBench[benchIdx] = {
          ...incoming,
          position_slot: starter.position_slot,
          player_name: starter.player_name,
          overall_rating: starter.overall_rating,
          playstyle: starter.playstyle,
          is_supersub: false,
        };
        swappedNames.push(incoming.player_name);
        swappedKeys.push(`xi-${xiIdx}`, `bench-${benchIdx}`);
      } else {
        const squadMatch = squadPlayers.find(
          (p) => p.name.toLowerCase() === String(sub.sub_in || "").toLowerCase()
        );
        if (squadMatch) {
          nextXI[xiIdx] = {
            position_slot: starter.position_slot,
            player_name: squadMatch.name,
            overall_rating: squadMatch.overall_rating,
            playstyle: squadMatch.playstyle,
            tactical_role_reason: sub.reason || starter.tactical_role_reason,
          };
          swappedNames.push(squadMatch.name);
          swappedKeys.push(`xi-${xiIdx}`);
        }
      }
    }

    if (swappedNames.length > 0) {
      setWorkingXI(nextXI);
      setWorkingBench(nextBench);
      setRecentSwaps(swappedKeys);
      setPlaystyleOverridden(true);
      setStatusMsg(`Pergantian Half-Time (${swappedNames.join(", ")}) diterapkan ke Pitch.`);
    }
    onConsumeHalfTimeSubs?.();
  }, [pendingHalfTimeSubs, workingXI, workingBench, squadPlayers, onConsumeHalfTimeSubs]);

  useEffect(() => {
    if (!planModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setPlanModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [planModalOpen]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setBarsAnimated(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (recentSwaps.length === 0) return;
    const timer = setTimeout(() => setRecentSwaps([]), 680);
    return () => clearTimeout(timer);
  }, [recentSwaps]);

  useEffect(() => {
    if (tacticPulse === 0) return;
    const timer = setTimeout(() => setTacticPulse(0), 1150);
    return () => clearTimeout(timer);
  }, [tacticPulse]);

  useEffect(() => {
    onPitchContextChange?.({
      formation: selectedFormation,
      playstyle: selectedPlaystyle,
      xi: workingXI,
      bench: workingBench,
    });
  }, [onPitchContextChange, selectedFormation, selectedPlaystyle, workingXI, workingBench]);

  const squadFormByName = useMemo(() => {
    const map = new Map();
    for (const p of squadPlayers) {
      map.set(String(p.name || "").toLowerCase().trim(), String(p.live_form || "B").toUpperCase());
    }
    return map;
  }, [squadPlayers]);

  const outOfFormStarters = useMemo(
    () =>
      workingXI.filter((p) => {
        const f = squadFormByName.get(String(p.player_name || "").toLowerCase().trim());
        return f === "D" || f === "E";
      }),
    [workingXI, squadFormByName]
  );

  const nodes = useMemo(() => layoutStartingXI(workingXI, "vertical"), [workingXI]);
  const synergyRows = useMemo(
    () => evaluatePlaystyleSynergy(workingXI, selectedPlaystyle),
    [workingXI, selectedPlaystyle]
  );

  const activeInstructions = useMemo(() => {
    if (!playstyleOverridden && sourceState.instructions.length > 0) {
      return sourceState.instructions;
    }
    return deriveDynamicInstructions(workingXI, selectedPlaystyle);
  }, [playstyleOverridden, sourceState.instructions, workingXI, selectedPlaystyle]);

  const managerProficiency = useMemo(() => {
    if (!activeManager?.playstyle_proficiencies) return null;
    return activeManager.playstyle_proficiencies[selectedPlaystyle] ?? null;
  }, [activeManager, selectedPlaystyle]);

  const collectiveStrength = useMemo(() => {
    const all = [...workingXI, ...workingBench];
    const sum = all.reduce((acc, p) => acc + Number(p.overall_rating || 85), 0);
    const base = Math.round(sum * 2.18);
    if (managerProficiency === null) return base;
    if (managerProficiency >= 85) return base + 28;
    if (managerProficiency >= 80) return base + 14;
    if (managerProficiency < 72) return Math.max(2500, base - 24);
    return base;
  }, [workingXI, workingBench, managerProficiency]);

  const instructionsMap = useMemo(() => {
    const map = new Map();
    for (const inst of activeInstructions) {
      const key = String(inst.player_name || "").toLowerCase();
      if (!map.has(key)) map.set(key, inst);
    }
    return map;
  }, [activeInstructions]);

  const tacticalLinks = useMemo(() => {
    if (nodes.length < 4) return [];
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // Mode A: When user taps a player on Pitch, reveal their live passing/defensive triangle
    if (swapSource?.group === "xi") {
      const origin = nodes[swapSource.index];
      if (!origin) return [];
      const nearest = nodes
        .filter((n) => n.index !== origin.index)
        .sort((a, b) => dist(origin, a) - dist(origin, b))
        .slice(0, 3);
      return nearest.map((target) => ({
        id: `sel-${origin.index}-${target.index}`,
        x1: origin.x,
        y1: origin.y,
        x2: target.x,
        y2: target.y,
        emphasis: true,
      }));
    }

    // Mode B: Brief 1.1s tactical spine highlight when formation or playstyle changes
    if (tacticPulse > 0) {
      const midAnchor =
        nodes.find((n) => n.player.position_slot.includes("DMF")) ||
        nodes.find((n) => n.player.position_slot.includes("CMF")) ||
        nodes[5];
      if (!midAnchor) return [];
      const neighbors = nodes
        .filter((n) => n.index !== midAnchor.index && n.player.position_slot !== "GK")
        .sort((a, b) => dist(midAnchor, a) - dist(midAnchor, b))
        .slice(0, 4);
      return neighbors.map((target) => ({
        id: `pulse-${tacticPulse}-${midAnchor.index}-${target.index}`,
        x1: midAnchor.x,
        y1: midAnchor.y,
        x2: target.x,
        y2: target.y,
        emphasis: false,
      }));
    }

    return [];
  }, [nodes, swapSource, tacticPulse]);

  const animatedStrength = useAnimatedNumber(collectiveStrength, 360);

  function handleFormationChange(nextForm) {
    setSelectedFormation(nextForm);
    setWorkingXI((prev) => remapStartingXIToFormation(prev, nextForm));
    setPlaystyleOverridden(true);
    setSwapSource(null);
    setTacticPulse((n) => n + 1);
    setStatusMsg(`Formasi diubah ke ${nextForm} dan 11 pemain dipetakan ulang otomatis.`);
  }

  function handlePlaystyleChange(nextStyle) {
    setSelectedPlaystyle(nextStyle);
    setPlaystyleOverridden(true);
    setTacticPulse((n) => n + 1);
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

  async function handleSavePresetSubmit(e) {
    e.preventDefault();
    const cleanName = planNameDraft.trim();
    if (!cleanName || !onSaveGamePlan) return;
    setSaving(true);
    try {
      await onSaveGamePlan({
        name: cleanName,
        formation: selectedFormation,
        team_playstyle: selectedPlaystyle,
        manager_id: activeManager?.id || null,
        starting_xi: workingXI,
        super_subs: workingBench,
        individual_instructions: activeInstructions,
        is_active: true,
      });
      setPlanModalOpen(false);
      setPlanNameDraft("");
      const msg = `Game Plan "${cleanName}" (${selectedFormation} ${selectedPlaystyle}) tersimpan`;
      setStatusMsg(msg);
      onAddNotification?.(msg);
    } catch (err) {
      setStatusMsg(err.message || "Gagal menyimpan Game Plan.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: saving ? "Menyimpan..." : "Simpan lineup",
      disabled: saving,
      onClick: async () => {
        setSaving(true);
        try {
          if (activeGamePlan && onSaveGamePlan) {
            await onSaveGamePlan({
              name: activeGamePlan.name,
              formation: selectedFormation,
              team_playstyle: selectedPlaystyle,
              manager_id: activeManager?.id || null,
              starting_xi: workingXI,
              super_subs: workingBench,
              individual_instructions: activeInstructions,
              is_active: true,
            });
          } else if (activeReport?.report_id) {
            const updated = await updateReportLineup(activeReport.report_id, {
              starting_xi: workingXI,
              super_subs: workingBench,
              recommended_formation: selectedFormation,
              recommended_playstyle: selectedPlaystyle,
              individual_instructions: activeInstructions,
            });
            onReportUpdated?.(updated);
          } else if (onSaveGamePlan) {
            await onSaveGamePlan({
              name: "Plan A · Utama",
              formation: selectedFormation,
              team_playstyle: selectedPlaystyle,
              manager_id: activeManager?.id || null,
              starting_xi: workingXI,
              super_subs: workingBench,
              individual_instructions: activeInstructions,
              is_active: true,
            });
          }
          const msg = `Formasi ${selectedFormation} ${selectedPlaystyle} disimpan`;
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
    activeGamePlan,
    activeReport,
    activeManager,
    workingXI,
    workingBench,
    activeInstructions,
    selectedFormation,
    selectedPlaystyle,
    onSaveGamePlan,
    onReportUpdated,
    onAddNotification,
  ]);

  const legendItems = activeInstructions.slice(0, 3);
  const formationDropdownItems = useMemo(
    () => FORMATION_OPTIONS.map((f) => ({ value: f.id, label: `Formasi ${f.label}`, hint: f.hint })),
    []
  );
  const playstyleDropdownItems = useMemo(
    () => TEAM_PLAYSTYLE_OPTIONS.map((p) => ({ value: p.name, label: p.name, hint: p.hint })),
    []
  );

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

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-11">
        {/* LEFT COLUMN: 2D Pastel-Mint Tactical Pitch + External Tactical Legend Bar */}
        <section
          aria-label="2D Tactical Pitch Visualization"
          className="space-y-3 lg:col-span-5"
        >
          <div className="pitch-turf relative min-h-[540px] aspect-[524/676] w-full overflow-hidden rounded-2xl border border-[#D4E5DD]">
            <svg
              viewBox="0 0 524 676"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <rect pathLength="1" x="16" y="16" width="492" height="644" rx="10" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className="animate-pitch-line" />
              <line pathLength="1" x1="16" y1="338" x2="508" y2="338" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className="animate-pitch-line" />
              <circle pathLength="1" cx="262" cy="338" r="58" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className="animate-pitch-line" />
              <circle cx="262" cy="338" r="3.5" fill="#FFFFFF" />
              <rect pathLength="1" x="136" y="16" width="252" height="92" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className="animate-pitch-line" />
              <rect pathLength="1" x="200" y="16" width="124" height="34" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.9" className="animate-pitch-line" />
              <rect pathLength="1" x="136" y="544" width="252" height="116" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className="animate-pitch-line" />
              <rect pathLength="1" x="200" y="618" width="124" height="42" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.9" className="animate-pitch-line" />
            </svg>

            {/* Dynamic Tactical Synergy Connector Lines (active on tap or playstyle/formation shift) */}
            {tacticalLinks.length > 0 && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
              >
                {tacticalLinks.map((lnk) => (
                  <line
                    key={lnk.id}
                    pathLength="1"
                    x1={lnk.x1}
                    y1={lnk.y1}
                    x2={lnk.x2}
                    y2={lnk.y2}
                    stroke="#047857"
                    strokeOpacity={lnk.emphasis ? 0.34 : 0.24}
                    strokeWidth={lnk.emphasis ? 0.45 : 0.38}
                    strokeLinecap="round"
                    className="animate-tactical-link"
                  />
                ))}
              </svg>
            )}

            {nodes.map((node) => {
              const { player, index } = node;
              const isSelected = swapSource?.group === "xi" && swapSource?.index === index;
              const isSwapped = recentSwaps.includes(`xi-${index}`);
              const inst = instructionsMap.get(String(player.player_name || "").toLowerCase());
              const isCtr = inst?.instruction_type === "Counter Target";
              const isAnc = inst?.instruction_type === "Anchoring";
              const isDef = inst?.instruction_type === "Defensive";
              const isOff = inst?.instruction_type === "Offensive";
              const liveForm = squadFormByName.get(String(player.player_name || "").toLowerCase().trim());
              const isLowForm = liveForm === "D" || liveForm === "E";

              return (
                <button
                  key={`xi-player-${player.player_name || index}`}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${player.position_slot} ${player.player_name}, OVR ${player.overall_rating}, ${player.playstyle}`}
                  onClick={() => handleTapPlayer("xi", index)}
                  style={{ left: `${node.x}%`, top: `${node.y}%` }}
                  className={`pitch-node-motion group absolute flex min-h-[48px] min-w-[48px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 ${
                    isSelected
                      ? "z-20 scale-[1.07]"
                      : isSwapped
                        ? "z-20 scale-[1.04]"
                        : "z-10 hover:scale-[1.04]"
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    {(isSelected || isSwapped) && (
                      <span
                        key={isSwapped ? `ripple-${index}` : `sel-ring-${index}`}
                        aria-hidden="true"
                        className="animate-swap-ripple pointer-events-none absolute inset-0 rounded-full border-2 border-accent"
                      />
                    )}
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

                    {/* Low Live Form warning badge (D/E) top-right */}
                    {isLowForm && (
                      <span
                        title={`Live Update Form ${liveForm} - pertimbangkan rotasi dari Bench`}
                        className={`absolute -right-2 -top-2 z-20 inline-flex h-5 w-5 items-center justify-center rounded-full border border-white font-mono text-[9.5px] font-bold ${
                          liveForm === "E"
                            ? "bg-[#DC2626] text-white"
                            : "bg-supersub-bg text-supersub-ink"
                        }`}
                      >
                        {liveForm}
                      </span>
                    )}

                    {/* Individual Instruction Badge pinned top-left (-top-2 -left-2 z-20) */}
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

                  <span className="max-w-[78px] truncate rounded px-1 text-center text-[11px] font-semibold leading-tight text-ink sm:max-w-[100px] sm:text-[11.5px]">
                    {getShortPlayerName(player.player_name)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* External Tactical Instruction Legend Bar */}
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

        {/* RIGHT COLUMN: Formation & Playstyle Controls + Game Plans + Line Synergy + Bench */}
        <section className="space-y-5 lg:col-span-7">
          {/* Header Row: Custom Formation Dropdown + Custom Playstyle Dropdown + Collective Strength */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <CustomOptionDropdown
                  id="pitch-formation"
                  ariaLabel={`Pilih Formasi: ${selectedFormation}`}
                  options={formationDropdownItems}
                  value={selectedFormation}
                  onChange={handleFormationChange}
                  menuWidthClass="w-60"
                  triggerClassName="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-1.5 text-[24px] font-bold tracking-tight text-ink transition-colors hover:bg-surface"
                  triggerContent={(open) => (
                    <>
                      <span>Formasi {selectedFormation}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-ink-muted transition-transform duration-200 ${
                          open ? "rotate-180 text-ink" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </>
                  )}
                />

                <CustomOptionDropdown
                  id="pitch-playstyle"
                  ariaLabel={`Team Playstyle: ${selectedPlaystyle}`}
                  options={playstyleDropdownItems}
                  value={selectedPlaystyle}
                  onChange={handlePlaystyleChange}
                  menuWidthClass="w-64"
                  triggerClassName="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:bg-canvas"
                  triggerContent={(open) => (
                    <>
                      <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                      <span>{selectedPlaystyle}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-ink-muted transition-transform duration-200 ${
                          open ? "rotate-180 text-ink" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </>
                  )}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenManagersModal}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                    managerProficiency !== null && managerProficiency < 75
                      ? "border-amber-300 bg-supersub-bg text-supersub-ink"
                      : "border-line bg-surface text-ink hover:bg-muted"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-accent-dark" aria-hidden="true" />
                  <span>
                    {activeManager
                      ? `${activeManager.name}${managerProficiency ? ` (${managerProficiency})` : ""}`
                      : "Pilih Manager"}
                  </span>
                </button>

                <div className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs">
                  <span className="font-medium text-ink-muted">Strength:</span>
                  <span className="font-mono text-[13px] font-bold text-ink tabular-nums">
                    {animatedStrength}
                  </span>
                </div>
              </div>
            </div>

            {/* Compact Multi-Game Plan Preset Strip */}
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              {gamePlans.map((plan) => {
                const isActivePlan = activeGamePlan?.id === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`inline-flex shrink-0 items-center rounded-full border transition-colors ${
                      isActivePlan
                        ? "border-ink bg-ink text-white"
                        : "border-line bg-surface text-ink hover:bg-muted"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectGamePlan?.(plan)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 pl-3.5 pr-2 text-xs font-semibold"
                    >
                      <span>{plan.name}</span>
                      <span
                        className={`font-mono text-[10.5px] ${
                          isActivePlan ? "text-[#94A3B8]" : "text-ink-muted"
                        }`}
                      >
                        {plan.formation}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus Game Plan ${plan.name}`}
                      onClick={() => onDeleteGamePlan?.(plan.id)}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-r-full transition-colors ${
                        isActivePlan
                          ? "text-[#94A3B8] hover:text-white"
                          : "text-ink-muted hover:text-red-700"
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setPlanNameDraft(`Plan ${String.fromCharCode(65 + gamePlans.length)} · ${selectedFormation}`);
                  setPlanModalOpen(true);
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-dashed border-line-strong bg-surface px-3.5 text-xs font-medium text-ink-muted transition-colors hover:border-ink hover:text-ink"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Simpan Slot Plan</span>
              </button>
            </div>

            <p
              className={`text-[13px] ${
                outOfFormStarters.length > 0 && !swapSource && !statusMsg
                  ? "font-medium text-[#92400E]"
                  : "text-ink-muted"
              }`}
            >
              {swapSource
                ? "Pemain terpilih. Sekarang tap pemain lain di pitch atau di daftar Bench untuk menukar posisi."
                : outOfFormStarters.length > 0 && !statusMsg
                  ? `${outOfFormStarters.length} starter sedang kondisi D/E (${outOfFormStarters.map((p) => getShortPlayerName(p.player_name)).join(", ")}). Pertimbangkan rotasi dari Bench.`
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
                <div key={row.line} className="flex items-center gap-4 py-2.5 sm:gap-5">
                  <span className="w-20 shrink-0 text-sm font-semibold text-ink">{row.line}</span>
                  <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-line">
                    <div
                      className={`h-full rounded-full transition-[width,background-color] duration-500 ease-out ${
                        row.status === "caution" ? "bg-[#D97706]" : "bg-accent"
                      }`}
                      style={{ width: barsAnimated ? `${row.score}%` : "0%" }}
                    />
                  </div>
                  <ScoreboardValue
                    value={row.score}
                    duration={340}
                    className="w-8 shrink-0 text-right font-mono text-base font-bold text-ink tabular-nums"
                  />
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

      {/* Save Game Plan Slot Modal */}
      {planModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-plan-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPlanModalOpen(false);
          }}
        >
          <div className="panel w-full max-w-md p-6 shadow-popover">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="save-plan-modal-title" className="text-base font-bold text-ink">
                  Simpan Slot Game Plan
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Simpan susunan {selectedFormation} · {selectedPlaystyle} ke preset database lokal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                aria-label="Tutup dialog simpan plan"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSavePresetSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="game-plan-name" className="block text-xs font-medium text-ink">
                  Nama Game Plan
                </label>
                <input
                  id="game-plan-name"
                  type="text"
                  required
                  value={planNameDraft}
                  onChange={(e) => setPlanNameDraft(e.target.value)}
                  placeholder="contoh: Plan A · Division 1, Anti-Possession"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="min-h-[44px] rounded-full border border-line bg-surface px-4 text-xs font-medium text-ink hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || !planNameDraft.trim()}
                  className="min-h-[44px] rounded-full bg-ink px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Preset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
