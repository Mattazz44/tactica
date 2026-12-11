import { useEffect, useMemo, useRef, useState } from "react";
import {
  Anchor,
  ArrowRight,
  ArrowUp,
  BarChart3,
  ClipboardList,
  Compass,
  Cpu,
  Layers,
  LayoutGrid,
  ScanLine,
  Upload,
} from "lucide-react";
import {
  canonicalSlot,
  evaluateLineSynergy,
  getShortPlayerName,
  layoutStartingXI,
} from "../lib/formations";
import JerseyBadge from "./JerseyBadge";

const HERO_PITCH_NODES = [
  { num: "7", pos: "LWF", x: 18, y: 19 },
  { num: "9", pos: "CF", x: 50, y: 12.5 },
  { num: "11", pos: "RWF", x: 82, y: 19 },
  { num: "5", pos: "CMF", x: 33, y: 42 },
  { num: "17", pos: "CMF", x: 67, y: 42 },
  { num: "16", pos: "DMF", x: 50, y: 56 },
  { num: "19", pos: "LB", x: 14, y: 70 },
  { num: "4", pos: "LCB", x: 35, y: 73.5 },
  { num: "4", pos: "RCB", x: 65, y: 73.5 },
  { num: "66", pos: "RB", x: 86, y: 70 },
  { num: "1", pos: "GK", x: 50, y: 88 },
];

const LANDING_NAV_ITEMS = [
  { id: "fitur", href: "#fitur", label: "Fitur" },
  { id: "cara-kerja", href: "#cara-kerja", label: "Cara Kerja" },
  { id: "tactical-board", href: "#tactical-board", label: "Tactical Board" },
];

const FEATURE_MODULES = [
  {
    id: "squad",
    title: "Ekstrak Skuad OCR",
    desc: "Pindai screenshot layar My Team eFootball otomatis ke database lokal lengkap dengan OVR, playstyle, dan kondisi mingguan.",
    icon: ScanLine,
    tag: "My Squad",
  },
  {
    id: "analyzer",
    title: "Diagnosis Taktik AI",
    desc: "Unggah statistik akhir laga dan formasi lawan untuk mendapatkan rekomendasi Team Playstyle serta 3 poin perbaikan konkret.",
    icon: BarChart3,
    tag: "Match Analyzer",
  },
  {
    id: "scout",
    title: "Quick Scout",
    desc: "Temukan kombinasi playstyle dan profil atribut pemain yang pas untuk menambal celah lini pertahanan maupun serangan skuad.",
    icon: Compass,
    tag: "Scout",
  },
  {
    id: "reports",
    title: "Riwayat Laporan",
    desc: "Catat skor akhir pertandingan, lacak Win Rate, efektivitas formasi, dan grafik tren performa skuad secara rapi.",
    icon: ClipboardList,
    tag: "Reports",
  },
];

const WORKFLOW_STEPS = [
  {
    layerIndex: 0,
    num: "01",
    badge: "LAYER 01 · INPUT",
    title: "Upload Screenshot Skuad & Laga",
    desc: "Unggah tangkapan layar daftar My Team, Match Stats, atau Game Plan lawan langsung dari tablet, HP, maupun PC.",
    icon: Upload,
  },
  {
    layerIndex: 1,
    num: "02",
    badge: "LAYER 02 · AI ENGINE",
    title: "Pemrosesan AI & Pembacaan Taktik",
    desc: "Gemini Vision mengekstrak atribut pemain, kondisi mingguan A/B, dan memetakan celah formasi lawan terhadap skuad Anda.",
    icon: Cpu,
  },
  {
    layerIndex: 2,
    num: "03",
    badge: "LAYER 03 · OUTPUT",
    title: "Papan Taktik 2D Tersusun Otomatis",
    desc: "Dapatkan Starting XI optimal, instruksi individu (Counter Target & Anchoring), dan rencana Super-sub siap pakai di pitch.",
    icon: LayoutGrid,
  },
];

const PREVIEW_XI = [
  { position_slot: "GK", player_name: "Courtois", overall_rating: 89, playstyle: "Defensive Goalkeeper" },
  { position_slot: "LB", player_name: "T. Hernández", overall_rating: 86, playstyle: "Offensive Full-back" },
  { position_slot: "LCB", player_name: "R. Araújo", overall_rating: 85, playstyle: "Destroyer" },
  { position_slot: "RCB", player_name: "Van Dijk", overall_rating: 90, playstyle: "Build Up" },
  { position_slot: "RB", player_name: "Alexander-Arnold", overall_rating: 87, playstyle: "Offensive Full-back" },
  { position_slot: "DMF", player_name: "Rodri", overall_rating: 91, playstyle: "Anchor Man" },
  { position_slot: "LCMF", player_name: "Bellingham", overall_rating: 90, playstyle: "Hole Player" },
  { position_slot: "RCMF", player_name: "De Bruyne", overall_rating: 89, playstyle: "Creative Playmaker" },
  { position_slot: "LWF", player_name: "Vinícius Jr.", overall_rating: 91, playstyle: "Prolific Winger" },
  { position_slot: "RWF", player_name: "Salah", overall_rating: 90, playstyle: "Roaming Flank" },
  { position_slot: "CF", player_name: "K. Mbappé", overall_rating: 92, playstyle: "Goal Poacher" },
];

const PREVIEW_BENCH = [
  { position_slot: "CF", player_name: "E. Haaland", overall_rating: 91, playstyle: "Fox in the Box", is_supersub: true },
  { position_slot: "RWF", player_name: "L. Yamal", overall_rating: 88, playstyle: "Prolific Winger", is_supersub: true },
  { position_slot: "CB", player_name: "Rüdiger", overall_rating: 85, playstyle: "Destroyer", is_supersub: false },
];

const PREVIEW_INSTRUCTIONS = [
  { instruction_type: "Counter Target", player_name: "K. Mbappé" },
  { instruction_type: "Anchoring", player_name: "Rodri" },
];

function computePreviewSynergy(xi) {
  const baseEval = evaluateLineSynergy(xi);
  const byLineOvr = { Defense: [], Midfield: [], Attack: [] };

  for (const p of xi) {
    const slot = canonicalSlot(p.position_slot);
    const ovr = Number(p.overall_rating || 85);
    if (["LB", "LWB", "LCB", "CCB", "CB", "RCB", "RB", "RWB", "GK"].includes(slot)) {
      byLineOvr.Defense.push(ovr);
    } else if (["LDMF", "DMF", "RDMF", "LMF", "LCMF", "CMF", "RCMF", "RMF"].includes(slot)) {
      byLineOvr.Midfield.push(ovr);
    } else {
      byLineOvr.Attack.push(ovr);
    }
  }

  return baseEval.map((item) => {
    const arr = byLineOvr[item.line] || [];
    const avg = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 86;
    const bonus = item.status === "optimal" ? 2 : item.status === "balanced" ? 0 : -4;
    const score = Math.max(68, Math.min(98, Math.round(avg + bonus)));
    const statusText = item.status === "caution" ? "perlu imbangan" : "posisi pas";
    return { ...item, score, statusText };
  });
}

export default function LandingView({ onEnterWorkspace }) {
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const [fiturInView, setFiturInView] = useState(false);
  const [explodedInView, setExplodedInView] = useState(false);
  const [manualExploded, setManualExploded] = useState(true);
  const [activeLayer, setActiveLayer] = useState(2);

  const [boardInView, setBoardInView] = useState(false);
  const [previewXI, setPreviewXI] = useState(PREVIEW_XI);
  const [previewBench, setPreviewBench] = useState(PREVIEW_BENCH);
  const [swapPick, setSwapPick] = useState(null);
  const [recentSwaps, setRecentSwaps] = useState([]);

  const fiturRef = useRef(null);
  const workflowRef = useRef(null);
  const boardRef = useRef(null);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 12);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      setFiturInView(true);
      setExplodedInView(true);
      setBoardInView(true);
      return;
    }

    const sectionIds = ["fitur", "cara-kerja", "tactical-board"];
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: 0.05 }
    );

    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (el) sectionObserver.observe(el);
    }

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === fiturRef.current) setFiturInView(true);
          if (entry.target === workflowRef.current) setExplodedInView(true);
          if (entry.target === boardRef.current) setBoardInView(true);
        }
      },
      { threshold: 0.14 }
    );

    if (fiturRef.current) revealObserver.observe(fiturRef.current);
    if (workflowRef.current) revealObserver.observe(workflowRef.current);
    if (boardRef.current) revealObserver.observe(boardRef.current);

    return () => {
      sectionObserver.disconnect();
      revealObserver.disconnect();
    };
  }, []);

  useEffect(() => {
    if (recentSwaps.length === 0) return;
    const t = setTimeout(() => setRecentSwaps([]), 650);
    return () => clearTimeout(t);
  }, [recentSwaps]);

  const isExploded = manualExploded && explodedInView;
  const previewNodes = useMemo(() => layoutStartingXI(previewXI, "vertical"), [previewXI]);
  const previewSynergy = useMemo(() => computePreviewSynergy(previewXI), [previewXI]);

  function handlePreviewTap(group, index) {
    if (!swapPick) {
      setSwapPick({ group, index });
      return;
    }
    if (swapPick.group === group && swapPick.index === index) {
      setSwapPick(null);
      return;
    }

    if (swapPick.group === "xi" && group === "xi") {
      const next = previewXI.map((p) => ({ ...p }));
      const a = next[swapPick.index];
      const b = next[index];
      next[swapPick.index] = { ...b, position_slot: a.position_slot };
      next[index] = { ...a, position_slot: b.position_slot };
      setPreviewXI(next);
      setRecentSwaps([`xi-${swapPick.index}`, `xi-${index}`]);
    } else {
      const xiIdx = swapPick.group === "xi" ? swapPick.index : index;
      const benchIdx = swapPick.group === "bench" ? swapPick.index : index;
      const nextXI = previewXI.map((p) => ({ ...p }));
      const nextBench = previewBench.map((b) => ({ ...b }));
      const starter = nextXI[xiIdx];
      const sub = nextBench[benchIdx];
      if (starter && sub) {
        nextXI[xiIdx] = {
          position_slot: starter.position_slot,
          player_name: sub.player_name,
          overall_rating: sub.overall_rating,
          playstyle: sub.playstyle,
        };
        nextBench[benchIdx] = {
          ...sub,
          position_slot: starter.position_slot,
          player_name: starter.player_name,
          overall_rating: starter.overall_rating,
          playstyle: starter.playstyle,
          is_supersub: false,
        };
        setPreviewXI(nextXI);
        setPreviewBench(nextBench);
        setRecentSwaps([`xi-${xiIdx}`, `bench-${benchIdx}`]);
      }
    }
    setSwapPick(null);
  }

  function scrollToSection(e, id) {
    e.preventDefault();
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveSection(id);
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-surface text-ink">
      {/* Sticky Minimalist Top Navbar with smooth translucent blur on scroll */}
      <header
        className={`sticky top-0 z-40 border-b transition-all duration-300 ${
          scrolled
            ? "border-line/85 bg-surface/85 backdrop-blur-md"
            : "border-line bg-surface"
        }`}
      >
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8 md:px-14">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
              setActiveSection("");
            }}
            className="inline-flex min-h-[44px] min-w-[44px] items-center text-xl font-bold tracking-tight text-ink transition-opacity hover:opacity-75"
          >
            Tactica
          </a>

          <nav aria-label="Landing navigation" className="hidden items-center gap-2 md:flex">
            {LANDING_NAV_ITEMS.map((item) => {
              const isCurrent = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => scrollToSection(e, item.id)}
                  className={`relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 text-sm transition-colors duration-200 ${
                    isCurrent
                      ? "bg-pitch/70 font-semibold text-ink"
                      : "font-medium text-ink-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => onEnterWorkspace("pitch")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-ink px-5 text-[13.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95"
          >
            <span>Buka Ruang Taktik</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* HERO SECTION (Synced cleanly with user's polished 00_Landing_Page) */}
        <section className="mx-auto max-w-[1280px] px-5 pb-14 pt-10 sm:px-8 md:px-14 md:pb-16 md:pt-12">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-5 lg:col-span-7">
              <p className="text-[13px] font-semibold tracking-tight text-accent-dark">
                AI Squad &amp; Tactical Analyst untuk eFootball
              </p>

              <h1 className="max-w-xl text-3xl font-bold leading-[1.15] tracking-[-0.025em] text-ink sm:text-[44px]">
                Ubah Screenshot Skuad Jadi Strategi Menang.
              </h1>

              <p className="max-w-lg text-[15.5px] leading-relaxed text-ink-muted">
                Ekstrak daftar pemain otomatis dari layar My Team, bedah celah formasi lawan lewat
                analisis AI, dan susun Starting XI paling sinergis di papan taktik 2D.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onEnterWorkspace("squad")}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-6 text-[13.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95"
                >
                  Mulai Analisis Skuad
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace("pitch")}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-line-strong bg-surface px-6 text-[13.5px] font-semibold text-ink transition-all duration-200 hover:-translate-y-0.5 hover:bg-canvas"
                >
                  Lihat Demo Pitch
                </button>
              </div>
            </div>

            {/* Right Column: Clean pastel-mint Mini 4-3-3 Pitch */}
            <div className="lg:col-span-5">
              <div
                role="img"
                aria-label="Preview mini papan taktik 2D formasi 4-3-3"
                className="pitch-turf relative aspect-[468/376] w-full overflow-hidden rounded-2xl border border-[#D4E5DD]"
              >
                <svg
                  viewBox="0 0 468 376"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <rect pathLength="1" x="14" y="14" width="440" height="348" rx="10" stroke="#FFFFFF" strokeWidth="1.5" className="animate-pitch-line" />
                  <line pathLength="1" x1="14" y1="188" x2="454" y2="188" stroke="#FFFFFF" strokeWidth="1.5" className="animate-pitch-line" />
                  <circle pathLength="1" cx="234" cy="188" r="44" stroke="#FFFFFF" strokeWidth="1.5" className="animate-pitch-line" />
                  <rect pathLength="1" x="128" y="14" width="212" height="62" stroke="#FFFFFF" strokeWidth="1.5" className="animate-pitch-line" />
                  <rect pathLength="1" x="128" y="300" width="212" height="62" stroke="#FFFFFF" strokeWidth="1.5" className="animate-pitch-line" />
                </svg>

                {HERO_PITCH_NODES.map((node, idx) => (
                  <div
                    key={`${node.pos}-${idx}`}
                    style={{ left: `${node.x}%`, top: `${node.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                  >
                    <JerseyBadge
                      name={node.pos}
                      position={node.pos}
                      number={node.num}
                      size="sm"
                      showInitials={false}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 1: #fitur (4 Core Modules Grid) */}
        <section
          id="fitur"
          ref={fiturRef}
          aria-labelledby="fitur-heading"
          className="scroll-mt-24 border-t border-line bg-surface py-16"
        >
          <div className="mx-auto max-w-[1280px] space-y-8 px-5 sm:px-8 md:px-14">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-accent-dark">
                  FITUR UTAMA
                </p>
                <h2 id="fitur-heading" className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
                  Empat modul taktik dalam satu ruang kerja bersih.
                </h2>
              </div>
              <p className="max-w-md text-sm text-ink-muted">
                Dioptimalkan untuk layar tablet landscape, smartphone, dan desktop via Wi-Fi lokal.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURE_MODULES.map((mod, idx) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    style={{
                      transitionDelay: fiturInView ? `${idx * 45}ms` : "0ms",
                      transitionTimingFunction: "var(--ease-sport)",
                    }}
                    onClick={() => onEnterWorkspace(mod.id)}
                    className={`press-tactile group flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 text-left transition-[transform,opacity,border-color,background-color] duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:bg-canvas/50 ${
                      fiturInView ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-pitch text-accent-dark transition-transform duration-200 group-hover:scale-105">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-ink-muted">
                          {mod.tag}
                        </span>
                      </div>
                      <h3 className="mt-5 text-[15.5px] font-semibold tracking-tight text-ink">
                        {mod.title}
                      </h3>
                      <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                        {mod.desc}
                      </p>
                    </div>

                    <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-accent-dark">
                      <span>Buka modul</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 2: #cara-kerja (Interactive 3-Layer Exploded View) */}
        <section
          id="cara-kerja"
          ref={workflowRef}
          aria-labelledby="cara-kerja-heading"
          className="scroll-mt-24 border-t border-line bg-canvas py-16 md:py-20"
        >
          <div className="mx-auto max-w-[1280px] space-y-10 px-5 sm:px-8 md:px-14">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-accent-dark">
                  CARA KERJA · EXPLODED VIEW
                </p>
                <h2 id="cara-kerja-heading" className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
                  Dari screenshot mentah menjadi papan taktik siap main.
                </h2>
              </div>

              <button
                type="button"
                aria-pressed={manualExploded}
                onClick={() => {
                  setExplodedInView(true);
                  setManualExploded((prev) => !prev);
                }}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-full border px-4 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 sm:self-auto ${
                  manualExploded
                    ? "border-accent/50 bg-pitch text-accent-dark"
                    : "border-line bg-surface text-ink hover:bg-muted"
                }`}
              >
                <Layers className="h-4 w-4 text-accent-dark" aria-hidden="true" />
                <span>{manualExploded ? "Exploded View: Aktif" : "Exploded View: Collapsed"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left: 3 Step Interactive Controller */}
              <div className="space-y-3 lg:col-span-5">
                {WORKFLOW_STEPS.map((step) => {
                  const Icon = step.icon;
                  const isFocused = activeLayer === step.layerIndex;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      aria-pressed={isFocused}
                      onMouseEnter={() => setActiveLayer(step.layerIndex)}
                      onFocus={() => setActiveLayer(step.layerIndex)}
                      onClick={() => {
                        setActiveLayer(step.layerIndex);
                        setExplodedInView(true);
                        setManualExploded(true);
                      }}
                      className={`flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition-all duration-200 ease-out ${
                        isFocused
                          ? "border-accent bg-surface ring-2 ring-accent/20"
                          : "border-line bg-surface/75 hover:-translate-y-0.5 hover:border-line-strong hover:bg-surface"
                      }`}
                    >
                      <span
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${
                          isFocused ? "bg-ink text-white" : "bg-pitch text-accent-dark"
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-accent-dark">
                            {step.badge}
                          </span>
                        </div>
                        <h3 className="mt-1 text-[15px] font-semibold text-ink">{step.title}</h3>
                        <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
                          {step.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Straight 2D Layered Overlapping Cascade (Zero 3D tilt) */}
              <div
                data-testid="exploded-stage-2d"
                className="relative flex min-h-[420px] items-center justify-center rounded-2xl border border-line bg-surface px-6 py-10 sm:min-h-[450px] sm:px-12 lg:col-span-7"
              >
                <div
                  data-testid="exploded-stack-2d"
                  className="flex w-full max-w-[440px] flex-col"
                >
                  {/* LAYER 03 (Paling Atas / Depan): 2D Tactical Pitch Output */}
                  <button
                    type="button"
                    aria-label="Fokus Layer 3: Output Papan Taktik 2D"
                    onMouseEnter={() => setActiveLayer(2)}
                    onFocus={() => setActiveLayer(2)}
                    onClick={() => setActiveLayer(2)}
                    className={`relative w-full rounded-2xl border bg-white p-4 text-left shadow-md transition-all duration-300 ease-out sm:p-5 ${
                      activeLayer === 2
                        ? "z-30 -translate-y-2 border-accent ring-2 ring-accent/20 shadow-lg"
                        : "z-20 translate-y-0 border-line hover:border-line-strong"
                    } ${
                      isExploded
                        ? "translate-x-2 sm:translate-x-4"
                        : "translate-x-0 scale-100"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-ink">
                        LAYER 03 · 2D TACTICAL OUTPUT
                      </span>
                      <span className="rounded-full bg-pitch px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-accent-dark">
                        4-3-3 · LBC
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#D4E5DD] bg-pitch px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <JerseyBadge name="K. Mbappé" position="CF" number="9" size="sm" showInitials={false} />
                        <JerseyBadge name="Rodri" position="DMF" number="16" size="sm" showInitials={false} />
                        <JerseyBadge name="Van Dijk" position="CB" number="4" size="sm" showInitials={false} />
                        <JerseyBadge name="Courtois" position="GK" number="1" size="sm" showInitials={false} />
                      </div>
                      <div className="text-right">
                        <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-accent-dark">
                          Line Synergy
                        </p>
                        <p className="font-mono text-base font-bold text-ink tabular-nums">
                          91 · Optimal
                        </p>
                      </div>
                    </div>
                  </button>

                  {/* LAYER 02 (Tengah): AI Processing & Extraction */}
                  <button
                    type="button"
                    aria-label="Fokus Layer 2: Pemrosesan AI Taktik"
                    onMouseEnter={() => setActiveLayer(1)}
                    onFocus={() => setActiveLayer(1)}
                    onClick={() => setActiveLayer(1)}
                    className={`relative w-full rounded-2xl border bg-white p-4 text-left shadow-md transition-all duration-300 ease-out sm:p-5 ${
                      isExploded
                        ? "-mt-10 translate-x-0 scale-100"
                        : "-mt-24 translate-x-0 scale-[0.96]"
                    } ${
                      activeLayer === 1
                        ? "z-30 -translate-y-2 border-accent ring-2 ring-accent/20 shadow-lg"
                        : "z-20 translate-y-0 border-line hover:border-line-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-accent-dark">
                        LAYER 02 · GEMINI VISION ENGINE
                      </span>
                      <span className="rounded-full bg-accent-dark px-2.5 py-0.5 text-[10.5px] font-semibold text-white">
                        OCR + Taktik
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="flex items-center justify-between rounded-xl border border-line bg-canvas px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">K. Mbappé</p>
                          <p className="truncate text-[10.5px] text-ink-muted">Goal Poacher</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-xs font-bold text-ink">92</span>
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-accent-dark font-mono text-[10px] font-bold text-white">
                            A
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-line bg-canvas px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">Rodri</p>
                          <p className="truncate text-[10.5px] text-ink-muted">Anchor Man</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-xs font-bold text-ink">91</span>
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-accent-dark font-mono text-[10px] font-bold text-white">
                            A
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* LAYER 01 (Paling Bawah / Belakang): Screenshot Upload Input Card */}
                  <button
                    type="button"
                    aria-label="Fokus Layer 1: Upload Screenshot Skuad dan Statistik"
                    onMouseEnter={() => setActiveLayer(0)}
                    onFocus={() => setActiveLayer(0)}
                    onClick={() => setActiveLayer(0)}
                    className={`relative w-full rounded-2xl border bg-white p-4 text-left shadow-md transition-all duration-300 ease-out sm:p-5 ${
                      isExploded
                        ? "-mt-10 -translate-x-2 scale-100 sm:-translate-x-4"
                        : "-mt-24 translate-x-0 scale-[0.92]"
                    } ${
                      activeLayer === 0
                        ? "z-30 -translate-y-2 border-accent ring-2 ring-accent/20 shadow-lg"
                        : "z-10 translate-y-0 border-line hover:border-line-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.07em] text-ink-muted">
                        LAYER 01 · SCREENSHOT INPUT
                      </span>
                      <span className="rounded-full bg-canvas px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink-muted">
                        PNG / JPG
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-accent/60 bg-pitch/45 px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-accent-dark">
                          <Upload className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-ink">
                            My Team + Match Stats eFootball
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            Upload galeri atau Live Capture tablet
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-surface px-2 py-1 font-mono text-[10.5px] font-semibold text-accent-dark">
                        2 file siap
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: #tactical-board (Interactive 4-3-3 Pitch + Line Synergy Preview) */}
        <section
          id="tactical-board"
          ref={boardRef}
          aria-labelledby="tactical-board-heading"
          className="scroll-mt-24 border-t border-line bg-surface py-16 md:py-20"
        >
          <div className="mx-auto max-w-[1280px] space-y-8 px-5 sm:px-8 md:px-14">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-accent-dark">
                  TACTICAL BOARD PREVIEW
                </p>
                <h2 id="tactical-board-heading" className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
                  Coba langsung papan formasi 4-3-3 sebelum masuk ruang taktik.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace("pitch")}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 self-start rounded-full bg-ink px-5 text-[13.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 sm:self-auto"
              >
                <span>Buka Ruang Taktik Lengkap</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 items-start gap-8 rounded-2xl border border-line bg-canvas p-5 sm:p-8 lg:grid-cols-12 lg:gap-10">
              {/* Interactive Preview 2D Pitch + External Legend Below */}
              <div className="space-y-3 lg:col-span-5">
                <div className="pitch-turf relative min-h-[540px] aspect-[524/676] w-full overflow-hidden rounded-2xl border border-[#D4E5DD]">
                  <svg
                    viewBox="0 0 524 676"
                    fill="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    <rect pathLength="1" x="16" y="16" width="492" height="644" rx="10" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className={boardInView ? "animate-pitch-line" : ""} />
                    <line pathLength="1" x1="16" y1="338" x2="508" y2="338" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className={boardInView ? "animate-pitch-line" : ""} />
                    <circle pathLength="1" cx="262" cy="338" r="58" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className={boardInView ? "animate-pitch-line" : ""} />
                    <circle cx="262" cy="338" r="3.5" fill="#FFFFFF" />
                    <rect pathLength="1" x="136" y="16" width="252" height="92" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className={boardInView ? "animate-pitch-line" : ""} />
                    <rect pathLength="1" x="200" y="16" width="124" height="34" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.9" className={boardInView ? "animate-pitch-line" : ""} />
                    <rect pathLength="1" x="136" y="544" width="252" height="116" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.95" className={boardInView ? "animate-pitch-line" : ""} />
                    <rect pathLength="1" x="200" y="618" width="124" height="42" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.9" className={boardInView ? "animate-pitch-line" : ""} />
                  </svg>

                  {previewNodes.map((node) => {
                    const { player, index } = node;
                    const isSelected = swapPick?.group === "xi" && swapPick?.index === index;
                    const isSwapped = recentSwaps.includes(`xi-${index}`);
                    const inst = PREVIEW_INSTRUCTIONS.find(
                      (i) => i.player_name.toLowerCase() === player.player_name.toLowerCase()
                    );

                    return (
                      <button
                        key={node.key}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={`Demo ${player.position_slot} ${player.player_name} OVR ${player.overall_rating}`}
                        onClick={() => handlePreviewTap("xi", index)}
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
                              isSelected || isSwapped
                                ? "ring-4 ring-accent/40"
                                : "group-hover:ring-4 group-hover:ring-white/80"
                            }`}
                          />
                          <span className="absolute -bottom-1 -right-2 rounded-full bg-ink px-1.5 py-0.5 font-mono text-[10.5px] font-bold leading-none text-white tabular-nums">
                            {player.overall_rating}
                          </span>
                          {inst?.instruction_type === "Counter Target" && (
                            <span className="absolute -left-2 -top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white bg-[#DC2626] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white shadow-sm">
                              <ArrowUp className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                              CTR
                            </span>
                          )}
                          {inst?.instruction_type === "Anchoring" && (
                            <span className="absolute -left-2 -top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white bg-[#2563EB] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white shadow-sm">
                              <Anchor className="h-2.5 w-2.5 stroke-[2.5]" aria-hidden="true" />
                              ANC
                            </span>
                          )}
                        </span>
                        <span className="max-w-[104px] truncate text-center text-[11.5px] font-semibold leading-tight text-ink">
                          {getShortPlayerName(player.player_name)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* External Tactical Legend Bar below preview pitch */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-ink">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">
                    Instruksi Individu
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="h-2 w-2 rounded-full bg-[#DC2626]" aria-hidden="true" />
                      Counter Target (Mbappé)
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="h-2 w-2 rounded-full bg-[#2563EB]" aria-hidden="true" />
                      Anchoring (Rodri)
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Live Synergy + Bench Swap Demo */}
              <div className="space-y-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-2xl font-bold tracking-tight text-ink">Formasi 4-3-3</h3>
                    <span className="rounded-full bg-pitch px-3.5 py-1.5 text-xs font-semibold text-accent-dark">
                      Long Ball Counter
                    </span>
                  </div>
                  <span className="rounded-full border border-line bg-surface px-3.5 py-1.5 font-mono text-xs font-semibold text-ink tabular-nums">
                    Contoh Interaktif
                  </span>
                </div>

                <p className="text-[13.5px] text-ink-muted">
                  {swapPick
                    ? "Pemain terpilih. Klik pemain lain di lapangan atau di Bench untuk mencoba pertukaran posisi."
                    : "Tap dua pemain di lapangan atau tukar dengan pemain Bench di bawah untuk melihat pembaruan Line Synergy secara langsung."}
                </p>

                {/* Animated Line Synergy Bars */}
                <div className="rounded-2xl border border-line bg-surface p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-muted">
                    LINE SYNERGY
                  </p>
                  <div className="mt-2 divide-y divide-muted">
                    {previewSynergy.map((row) => (
                      <div key={row.line} className="flex items-center gap-4 py-3">
                        <span className="w-20 shrink-0 text-sm font-semibold text-ink">
                          {row.line}
                        </span>
                        <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-line">
                          <div
                            className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
                            style={{ width: boardInView ? `${row.score}%` : "0%" }}
                          />
                        </div>
                        <span className="w-8 shrink-0 text-right font-mono text-base font-bold text-ink tabular-nums">
                          {row.score}
                        </span>
                        <span className="hidden w-24 shrink-0 text-right text-xs text-ink-muted sm:inline">
                          {row.statusText}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mini Interactive Bench Preview */}
                <div className="rounded-2xl border border-line bg-surface p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink-muted">
                    BENCH &amp; SUPER-SUB
                  </p>
                  <ul className="mt-2 divide-y divide-muted">
                    {previewBench.map((sub, idx) => {
                      const isSelected = swapPick?.group === "bench" && swapPick?.index === idx;
                      const isSwapped = recentSwaps.includes(`bench-${idx}`);
                      return (
                        <li key={`${sub.player_name}-${idx}`}>
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => handlePreviewTap("bench", idx)}
                            className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-all duration-300 ease-out ${
                              isSelected || isSwapped
                                ? "bg-pitch ring-2 ring-accent/40"
                                : "hover:-translate-y-0.5 hover:bg-canvas"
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
                              <span className="truncate text-sm font-semibold text-ink">
                                {sub.player_name}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2.5">
                              {sub.is_supersub && (
                                <span className="rounded-full bg-supersub-bg px-2.5 py-0.5 text-xs font-medium text-supersub-ink">
                                  Super-sub
                                </span>
                              )}
                              <span className="w-7 text-right font-mono text-sm font-bold text-ink tabular-nums">
                                {sub.overall_rating}
                              </span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimalist Landing Footer */}
      <footer className="border-t border-line bg-canvas">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-5 py-7 sm:flex-row sm:px-8 md:px-14">
          <div className="flex items-center gap-3">
            <span className="text-base font-bold tracking-tight text-ink">Tactica</span>
            <span className="text-xs text-ink-muted">
              AI Squad &amp; Tactical Analyst untuk eFootball
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {LANDING_NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => scrollToSection(e, item.id)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-3 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => onEnterWorkspace("squad")}
              className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-4 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95"
            >
              Mulai Sekarang
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
