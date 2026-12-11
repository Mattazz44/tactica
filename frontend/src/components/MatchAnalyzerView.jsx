import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight, Camera, LayoutGrid, Timer, Upload, X } from "lucide-react";
import { analyzeMatch, fetchHalfTimeAdjust, quickScoutOpponent } from "../lib/api";
import LiveCaptureModal from "./LiveCaptureModal";

const HT_STATES = [
  { id: "winning", label: "Unggul", defaultScore: "1-0" },
  { id: "drawing", label: "Imbang Buntu", defaultScore: "0-0" },
  { id: "losing", label: "Tertinggal", defaultScore: "0-1" },
];

function CleanDashedDropzone({
  id,
  title,
  description,
  icon: Icon,
  files,
  onFilesChange,
  onOpenCamera,
  maxFiles = 5,
  disabled = false,
  scanning = false,
  compact = false,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
    if (!incoming.length) return;
    onFilesChange([...files, ...incoming].slice(0, maxFiles));
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!disabled) addFiles(e.dataTransfer.files);
      }}
      className={`relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border-[1.5px] border-dashed px-6 text-center transition-colors ${
        compact ? "py-5" : "py-7"
      } ${
        dragging || files.length > 0
          ? "border-accent bg-[#F5FBF8]"
          : "border-[#10B981]/60 bg-surface hover:border-accent"
      }`}
    >
      {scanning && files.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-accent/[0.04]"
        >
          <div className="animate-scan-sweep h-6 w-full bg-gradient-to-b from-transparent via-accent/30 to-transparent">
            <div className="h-[1.5px] w-full bg-accent" />
          </div>
        </div>
      )}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple={maxFiles > 1}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />

      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-pitch text-accent-dark transition-opacity hover:opacity-85 disabled:opacity-50"
        aria-label={`Unggah ${title}`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </button>

      <h2 className="mt-3 text-[15px] font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-xs text-[12.5px] leading-relaxed text-ink-muted">{description}</p>

      {files.length > 0 ? (
        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
          {files.map((file, idx) => (
            <span
              key={`${file.name}-${idx}`}
              className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-pitch py-1 pl-3 pr-1.5 font-mono text-xs text-accent-dark"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              <span className="max-w-[180px] truncate">{file.name} · Terunggah</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Hapus ${file.name}`}
                onClick={() => onFilesChange(files.filter((_, i) => i !== idx))}
                className="-my-2 -mr-1.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-accent-dark hover:bg-surface"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-canvas px-4 text-xs font-medium text-ink transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-muted"
          >
            Pilih File
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onOpenCamera}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 text-xs font-medium text-ink transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-muted"
          >
            <Camera className="h-3.5 w-3.5 text-accent-dark" aria-hidden="true" />
            <span>Kamera</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function MatchAnalyzerView({
  squadCount,
  activeReport,
  pitchContext,
  onAnalysisComplete,
  onApplyHalfTimeSubs,
  onOpenPitch,
  onOpenSquad,
  onRegisterPrimaryAction,
  onAddNotification,
}) {
  const [mode, setMode] = useState("post_match"); // "post_match" | "pre_match" | "half_time"
  const [statsFiles, setStatsFiles] = useState([]);
  const [opponentFiles, setOpponentFiles] = useState([]);
  const [notes, setNotes] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [captureTarget, setCaptureTarget] = useState(null);

  // Half-Time Quick Adjuster state
  const [htState, setHtState] = useState("drawing");
  const [htScore, setHtScore] = useState("0-0");
  const [htImageFiles, setHtImageFiles] = useState([]);
  const [htPlan, setHtPlan] = useState(null);

  const squadReady = squadCount >= 11;
  const currentFormation = pitchContext?.formation || activeReport?.recommended_formation || "4-3-3";
  const currentPlaystyle =
    pitchContext?.playstyle || activeReport?.recommended_team_playstyle?.playstyle || "Long Ball Counter";

  const canRunFull =
    squadReady &&
    !analyzing &&
    (mode === "post_match" ? statsFiles.length > 0 : opponentFiles.length > 0 || statsFiles.length > 0);

  async function runHalfTimePlan() {
    if (analyzing) return;
    setAnalyzing(true);
    setError("");
    try {
      const plan = await fetchHalfTimeAdjust({
        matchState: htState,
        scoreLine: htScore.trim() || "0-0",
        currentFormation,
        currentPlaystyle,
        currentXI: pitchContext?.xi || [],
        currentBench: pitchContext?.bench || [],
        statsImage: htImageFiles[0] || null,
      });
      setHtPlan(plan);
      onAddNotification?.(`Rencana Half-Time (${plan.score_line}) siap diterapkan`);
    } catch (err) {
      setError(err.message || "Gagal menyusun penyesuaian Half-Time.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function runAnalysis() {
    if (mode === "half_time") {
      await runHalfTimePlan();
      return;
    }

    if (!canRunFull) {
      if (!squadReady) {
        setError(`Minimal 11 pemain diperlukan di My Squad (saat ini ${squadCount}).`);
      } else {
        setError("Unggah minimal 1 screenshot statistik pertandingan atau formasi lawan terlebih dahulu.");
      }
      return;
    }

    setAnalyzing(true);
    setError("");
    try {
      let report;
      if (mode === "pre_match") {
        const oppImg = opponentFiles[0] || statsFiles[0];
        report = await quickScoutOpponent({ opponentImage: oppImg, notes });
      } else {
        report = await analyzeMatch({
          matchStatsImages: statsFiles,
          gameplayImages: opponentFiles,
          notes,
        });
      }
      setStatsFiles([]);
      setOpponentFiles([]);
      onAnalysisComplete?.(report);
      onAddNotification?.(
        `Analisis Match (${report.recommended_formation} ${report.recommended_team_playstyle?.playstyle}) selesai`
      );
    } catch (err) {
      setError(err.message || "Gagal menganalisis screenshot pertandingan.");
    } finally {
      setAnalyzing(false);
    }
  }

  // Register SINGLE Primary CTA in bottom-right navbar
  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: analyzing
        ? "Memproses..."
        : mode === "half_time"
          ? "Susun Rencana Half-Time"
          : "Analisis Pertandingan",
      disabled: analyzing,
      onClick: runAnalysis,
    });
  }, [
    onRegisterPrimaryAction,
    analyzing,
    canRunFull,
    mode,
    statsFiles,
    opponentFiles,
    notes,
    squadReady,
    squadCount,
    htState,
    htScore,
    htImageFiles,
    currentFormation,
    currentPlaystyle,
    pitchContext,
  ]);

  const diagnosisFormation = activeReport?.recommended_formation || "4-3-3";
  const diagnosisPlaystyle = activeReport?.recommended_team_playstyle?.playstyle || "Long Ball Counter";
  const diagnosisSummary = activeReport?.match_diagnosis || "";
  const diagnosisTips = activeReport?.actionable_tips || [];

  return (
    <div className="space-y-5">
      {/* Header matching 04_Match_Analyzer */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-ink">Match Analyzer</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {mode === "half_time"
              ? "Mode cepat jeda babak pertama (~120 detik) untuk pergantian Super-sub & penyesuaian instruksi."
              : "Unggah screenshot statistik pertandingan & formasi lawan untuk diagnosis taktik AI."}
          </p>
        </div>

        {/* Clean 3-Mode Segmented Switcher (Post-Match / Pre-Match / Half-Time) */}
        <div
          role="tablist"
          aria-label="Mode analisis pertandingan"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1"
        >
          {[
            { id: "post_match", label: "Post-Match" },
            { id: "pre_match", label: "Pre-Match" },
            { id: "half_time", label: "Half-Time" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              onClick={() => {
                setMode(tab.id);
                setError("");
              }}
              className={`min-h-[44px] rounded-full px-3.5 text-[13px] transition-colors sm:px-4 ${
                mode === tab.id
                  ? "bg-ink font-semibold text-white"
                  : "font-medium text-ink-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {!squadReady && mode !== "half_time" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>
            Skuad lokal saat ini berisi <strong>{squadCount}</strong> pemain. Tambahkan minimal{" "}
            <strong>{11 - squadCount}</strong> pemain lagi di My Squad agar AI menyusun Starting XI dari pemain Anda.
          </span>
          <button
            type="button"
            onClick={onOpenSquad}
            className="inline-flex min-h-[44px] items-center rounded-full bg-ink px-4 text-xs font-semibold text-white"
          >
            Buka My Squad
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* HALF-TIME QUICK ADJUSTER MODE */}
      {mode === "half_time" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: 10-Second Match State Input */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="panel space-y-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Timer className="h-4 w-4 text-accent-dark" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-ink">Kondisi Jeda Babak 1</h2>
                </div>
                <span className="rounded-full bg-pitch px-2.5 py-0.5 font-mono text-[11px] font-semibold text-accent-dark">
                  {currentFormation} · {currentPlaystyle === "Long Ball Counter" ? "LBC" : currentPlaystyle}
                </span>
              </div>

              <div role="group" aria-label="Status skor babak pertama" className="grid grid-cols-3 gap-2">
                {HT_STATES.map((item) => {
                  const active = htState === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setHtState(item.id);
                        setHtScore(item.defaultScore);
                      }}
                      className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-all ${
                        active
                          ? "border-ink bg-ink text-white"
                          : "border-line bg-canvas text-ink hover:bg-muted"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="ht-score-input" className="block text-xs font-medium text-ink-muted">
                  Skor Sementara (Kamu - Lawan)
                </label>
                <input
                  id="ht-score-input"
                  type="text"
                  value={htScore}
                  onChange={(e) => setHtScore(e.target.value)}
                  placeholder="contoh: 0-1 atau 1-0"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm font-bold text-ink focus:border-accent"
                />
              </div>
            </div>

            <CleanDashedDropzone
              id="ht-stats-upload"
              title="Foto Match Stats HT (Opsional)"
              description="Tanpa foto pun langsung keluar instan; tambahkan foto statistik HT untuk analisis Vision."
              icon={Upload}
              files={htImageFiles}
              onFilesChange={setHtImageFiles}
              onOpenCamera={() => setCaptureTarget("ht")}
              maxFiles={1}
              disabled={analyzing}
              scanning={analyzing}
              compact
            />
          </div>

          {/* Right Column: Half-Time Tactical Plan Output */}
          <section aria-label="Rencana Penyesuaian Half-Time" className="panel flex flex-col justify-between p-6 lg:col-span-7">
            {analyzing ? (
              <div role="status" aria-live="polite" className="flex flex-1 flex-col items-center justify-center py-14 text-center">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-accent" />
                <p className="mt-4 text-sm font-semibold text-ink">Menyusun rencana babak kedua...</p>
              </div>
            ) : htPlan ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-pitch px-5 py-4">
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-accent-dark">
                      MENTALITAS TIM BABAK KEDUA
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold tracking-tight text-ink">
                      {htPlan.mentality_advice}
                    </h2>
                    <p className="mt-1 text-xs text-[#475569]">{htPlan.headline_verdict}</p>
                  </div>
                  <span className="rounded-full bg-accent-dark px-3 py-1 font-mono text-xs font-bold text-white">
                    HT {htPlan.score_line}
                  </span>
                </div>

                {/* Recommended Substitutions */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-ink">
                      Rekomendasi Pergantian Super-sub
                    </h3>
                    {htPlan.substitutions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onApplyHalfTimeSubs?.(htPlan.substitutions)}
                        className="inline-flex min-h-[44px] items-center rounded-full bg-pitch px-3.5 text-xs font-semibold text-accent-dark transition-colors hover:opacity-85"
                      >
                        Terapkan ke Pitch &rsaquo;
                      </button>
                    )}
                  </div>

                  {htPlan.substitutions.length === 0 ? (
                    <p className="rounded-xl border border-line bg-canvas p-4 text-xs text-ink-muted">
                      Tambahkan pemain cadangan / Super-sub di My Squad untuk menerima saran pergantian babak kedua.
                    </p>
                  ) : (
                    <ul className="divide-y divide-muted rounded-xl border border-line bg-canvas/40">
                      {htPlan.substitutions.map((sub, idx) => (
                        <li key={`${sub.sub_in}-${idx}`} className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="rounded bg-muted px-1.5 py-0.5 font-mono font-bold text-ink-muted">
                                {sub.position_slot}
                              </span>
                              <span className="text-ink-muted line-through">{sub.sub_out}</span>
                              <ArrowRight className="h-3 w-3 text-accent-dark" aria-hidden="true" />
                              <span className="font-semibold text-ink">{sub.sub_in}</span>
                              {sub.is_supersub && (
                                <span className="rounded-full bg-supersub-bg px-2 py-0.5 text-[10.5px] font-semibold text-supersub-ink">
                                  Super-sub
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-[#475569]">{sub.reason}</p>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-semibold text-accent-dark">
                            {sub.minute_window}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Individual Instruction Tweaks */}
                {htPlan.instruction_changes.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-ink">Penyesuaian Instruksi Individu</h3>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {htPlan.instruction_changes.map((chg, idx) => (
                        <div key={idx} className="rounded-xl border border-line bg-canvas p-3.5">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="rounded-full bg-ink px-2 py-0.5 text-[10.5px] font-semibold text-white">
                              {chg.action}
                            </span>
                            <span className="font-semibold text-ink">
                              {chg.instruction_type} · {chg.player_name}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{chg.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3 Quick Tips */}
                <ol className="space-y-2 border-t border-muted pt-4">
                  {htPlan.quick_tips.slice(0, 3).map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed text-ink">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pitch font-mono text-[11px] font-bold text-accent-dark">
                        0{idx + 1}
                      </span>
                      <span className="pt-0.5">{tip}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-pitch text-accent-dark">
                  <Timer className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-ink">
                  Siap untuk Penyesuaian Babak Kedua
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">
                  Pilih status skor babak pertama di kiri lalu tekan <strong>Susun Rencana Half-Time</strong> di pojok kanan bawah untuk mendapatkan rekomendasi 3 pergantian Super-sub dan instruksi individu dalam hitungan detik.
                </p>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* POST-MATCH & PRE-MATCH 2-COLUMN SPLIT */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <CleanDashedDropzone
              id="match-stats-upload"
              title="Screenshot Match Stats"
              description="Unggah layar statistik akhir laga atau half-time (PNG, JPG)"
              icon={Upload}
              files={statsFiles}
              onFilesChange={setStatsFiles}
              onOpenCamera={() => setCaptureTarget("stats")}
              maxFiles={5}
              disabled={analyzing}
              scanning={analyzing}
            />

            <CleanDashedDropzone
              id="opponent-formation-upload"
              title="Formasi Lawan"
              description="Foto Game Plan lawan atau momen radar in-game (opsional)"
              icon={LayoutGrid}
              files={opponentFiles}
              onFilesChange={setOpponentFiles}
              onOpenCamera={() => setCaptureTarget("opponent")}
              maxFiles={3}
              disabled={analyzing}
              scanning={analyzing}
            />

            <div>
              <label htmlFor="analyzer-notes" className="sr-only">
                Catatan tambahan pertandingan (opsional)
              </label>
              <input
                id="analyzer-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={analyzing}
                placeholder="Catatan singkat laga (opsional, misal: Lawan 4-2-1-3 Possession)..."
                className="min-h-[44px] w-full rounded-xl border border-line bg-surface px-4 text-xs text-ink placeholder:text-ink-muted focus:border-accent"
              />
            </div>
          </div>

          <section
            aria-label="Hasil Diagnosis Taktik AI"
            className="panel flex flex-col justify-between p-6 lg:col-span-7"
          >
            {analyzing ? (
              <div role="status" aria-live="polite" className="flex flex-1 flex-col items-center justify-center py-16 text-center">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-accent" />
                <p className="mt-4 text-sm font-semibold text-ink">
                  Menganalisis screenshot dengan konteks {squadCount} pemain skuad Anda...
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Menyusun rekomendasi Team Playstyle, formasi penangkal, dan Starting XI.
                </p>
              </div>
            ) : activeReport ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
                    <span className="font-semibold text-[#991B1B]">Lawan</span>
                    <span className="font-mono font-bold text-ink">
                      {activeReport.opponent_formation
                        ? `${activeReport.opponent_formation} ${activeReport.opponent_playstyle || ""}`.trim()
                        : activeReport.notes
                          ? activeReport.notes.slice(0, 26)
                          : "4-2-1-3 Possession"}
                    </span>
                  </div>

                  <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 font-mono text-[11px] font-bold text-ink-muted">
                    VS
                  </span>

                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-accent-dark">Skuad Kamu</span>
                    <span className="font-mono font-bold text-ink">
                      {diagnosisFormation}{" "}
                      {diagnosisPlaystyle === "Long Ball Counter" ? "LBC" : diagnosisPlaystyle}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-pitch px-5 py-4">
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-accent-dark">
                      REKOMENDASI TEAM PLAYSTYLE
                    </p>
                    <h2 className="mt-0.5 text-[21px] font-bold tracking-tight text-ink">
                      {diagnosisPlaystyle}
                    </h2>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-accent-dark px-3 py-1 text-xs font-semibold text-white">
                    Counter Optimal
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-ink">Ringkasan Penyebab Kebuntuan Laga</h3>
                  <p className="text-[13px] leading-relaxed text-[#475569]">{diagnosisSummary}</p>
                </div>

                <hr className="border-muted" />

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-ink">
                      3 Poin Perbaikan (Actionable Tips)
                    </h3>
                    <button
                      type="button"
                      onClick={onOpenPitch}
                      className="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-semibold text-accent-dark hover:bg-pitch"
                    >
                      Lihat Starting XI di Pitch &rsaquo;
                    </button>
                  </div>

                  <ol className="space-y-3">
                    {diagnosisTips.slice(0, 3).map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pitch font-mono text-[11.5px] font-bold text-accent-dark">
                          0{idx + 1}
                        </span>
                        <p className="pt-0.5 text-[13px] leading-relaxed text-ink">{tip}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-pitch text-accent-dark">
                  <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-ink">
                  Siap Mendiagnosis Pertandingan Anda
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">
                  Unggah screenshot <strong>Match Stats</strong> atau <strong>Formasi Lawan</strong> di
                  kolom kiri lalu klik tombol <strong>Analisis Pertandingan</strong> di pojok kanan
                  bawah. Hasil rekomendasi Team Playstyle, formasi penangkal, dan 3 poin perbaikan
                  taktik akan muncul di sini.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      <LiveCaptureModal
        open={Boolean(captureTarget)}
        onClose={() => setCaptureTarget(null)}
        onCaptureFiles={(incoming) => {
          if (captureTarget === "stats") {
            setStatsFiles((prev) => [...prev, ...incoming].slice(0, 5));
          } else if (captureTarget === "ht") {
            setHtImageFiles(incoming.slice(0, 1));
          } else {
            setOpponentFiles((prev) => [...prev, ...incoming].slice(0, 3));
          }
        }}
        targetLabel={
          captureTarget === "stats"
            ? "Screenshot Match Stats"
            : captureTarget === "ht"
              ? "Match Stats Half-Time"
              : "Formasi Lawan"
        }
      />
    </div>
  );
}
