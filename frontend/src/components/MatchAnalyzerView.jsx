import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, LayoutGrid, Upload, X } from "lucide-react";
import { analyzeMatch, quickScoutOpponent } from "../lib/api";
import LiveCaptureModal from "./LiveCaptureModal";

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
      className={`flex flex-1 flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed px-6 py-7 text-center transition-colors ${
        dragging || files.length > 0
          ? "border-accent bg-[#F5FBF8]"
          : "border-[#10B981]/60 bg-surface hover:border-accent"
      }`}
    >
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

      {/* Only render uploaded file pills dynamically when user selects files (clean empty dropzone!) */}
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
  onAnalysisComplete,
  onOpenPitch,
  onOpenSquad,
  onRegisterPrimaryAction,
  onAddNotification,
}) {
  const [mode, setMode] = useState("post_match"); // "post_match" | "pre_match"
  const [statsFiles, setStatsFiles] = useState([]);
  const [opponentFiles, setOpponentFiles] = useState([]);
  const [notes, setNotes] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [captureTarget, setCaptureTarget] = useState(null);

  const squadReady = squadCount >= 11;
  const canRun =
    squadReady &&
    !analyzing &&
    (mode === "post_match" ? statsFiles.length > 0 : opponentFiles.length > 0 || statsFiles.length > 0);

  async function runAnalysis() {
    if (!canRun) {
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
      onAddNotification?.(`Analisis Match (${report.recommended_formation} ${report.recommended_team_playstyle?.playstyle}) selesai`);
    } catch (err) {
      setError(err.message || "Gagal menganalisis screenshot pertandingan.");
    } finally {
      setAnalyzing(false);
    }
  }

  // Register SINGLE Primary CTA in bottom-right navbar (no duplicate button in left column!)
  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: analyzing ? "Menganalisis..." : "Analisis Pertandingan",
      disabled: analyzing,
      onClick: runAnalysis,
    });
  }, [onRegisterPrimaryAction, analyzing, canRun, mode, statsFiles, opponentFiles, notes, squadReady, squadCount]);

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
            Unggah screenshot statistik pertandingan &amp; formasi lawan untuk diagnosis taktik AI.
          </p>
        </div>

        {/* Mode Switcher Pill (Post-Match / Pre-Match) */}
        <div
          role="tablist"
          aria-label="Mode analisis pertandingan"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "post_match"}
            onClick={() => setMode("post_match")}
            className={`min-h-[44px] rounded-full px-4 text-[13px] transition-colors ${
              mode === "post_match"
                ? "bg-ink font-semibold text-white"
                : "font-medium text-ink-muted hover:text-ink"
            }`}
          >
            Post-Match
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "pre_match"}
            onClick={() => setMode("pre_match")}
            className={`min-h-[44px] rounded-full px-4 text-[13px] transition-colors ${
              mode === "pre_match"
                ? "bg-ink font-semibold text-white"
                : "font-medium text-ink-muted hover:text-ink"
            }`}
          >
            Pre-Match
          </button>
        </div>
      </header>

      {!squadReady && (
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
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 2-Column Split matching 04_Match_Analyzer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: 2 Dashed Dropzones (ZERO duplicate CTA button!) */}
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

        {/* RIGHT COLUMN: AI Tactical Diagnosis Card */}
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
              {/* Matchup Comparison Bar: Lawan vs Skuad Kamu */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
                  <span className="font-semibold text-[#991B1B]">Lawan</span>
                  <span className="font-mono font-bold text-ink">
                    {activeReport.notes ? activeReport.notes.slice(0, 26) : "4-2-1-3 Possession"}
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

              {/* Mint Team Playstyle Recommendation Banner */}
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

              {/* Root Cause Diagnosis */}
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-ink">Ringkasan Penyebab Kebuntuan Laga</h3>
                <p className="text-[13px] leading-relaxed text-[#475569]">{diagnosisSummary}</p>
              </div>

              <hr className="border-muted" />

              {/* 3 Numbered Actionable Tips */}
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

      <LiveCaptureModal
        open={Boolean(captureTarget)}
        onClose={() => setCaptureTarget(null)}
        onCaptureFiles={(incoming) => {
          if (captureTarget === "stats") {
            setStatsFiles((prev) => [...prev, ...incoming].slice(0, 5));
          } else {
            setOpponentFiles((prev) => [...prev, ...incoming].slice(0, 3));
          }
        }}
        targetLabel={captureTarget === "stats" ? "Screenshot Match Stats" : "Formasi Lawan"}
      />
    </div>
  );
}
