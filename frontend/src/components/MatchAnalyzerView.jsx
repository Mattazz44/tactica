import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Crosshair,
  Users,
} from "lucide-react";
import { analyzeMatch, quickScoutOpponent } from "../lib/api";
import AnalysisReportView from "./AnalysisReportView";
import LiveCaptureModal from "./LiveCaptureModal";
import UploadDropzone from "./UploadDropzone";

export default function MatchAnalyzerView({
  squadCount,
  activeReport,
  onAnalysisComplete,
  onReportUpdated,
  onGoToSquad,
}) {
  const [mode, setMode] = useState("full"); // "full" | "quick_scout"
  const [matchStatsImages, setMatchStatsImages] = useState([]);
  const [gameplayImages, setGameplayImages] = useState([]);
  const [scoutImages, setScoutImages] = useState([]);
  const [notes, setNotes] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [uploaderOpen, setUploaderOpen] = useState(!activeReport);
  const [captureTarget, setCaptureTarget] = useState(null); // "stats" | "gameplay" | "scout" | null
  const userToggled = useRef(false);

  useEffect(() => {
    if (activeReport && !userToggled.current) {
      setUploaderOpen(false);
    }
  }, [activeReport]);

  const hasEnoughPlayers = squadCount >= 11;

  async function handleRunFullAnalysis(e) {
    e.preventDefault();
    if (!hasEnoughPlayers || matchStatsImages.length === 0 || analyzing) return;

    setAnalyzing(true);
    setError("");
    try {
      const report = await analyzeMatch({
        matchStatsImages,
        gameplayImages,
        notes,
      });
      onAnalysisComplete?.(report);
      setUploaderOpen(false);
    } catch (err) {
      setError(err.message || "Could not complete tactical analysis.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleRunQuickScout(e) {
    e.preventDefault();
    if (!hasEnoughPlayers || scoutImages.length === 0 || analyzing) return;

    setAnalyzing(true);
    setError("");
    try {
      const report = await quickScoutOpponent({
        opponentImage: scoutImages[0],
        notes,
      });
      onAnalysisComplete?.(report);
      setUploaderOpen(false);
    } catch (err) {
      setError(err.message || "Could not complete Pre-Match Quick Scout.");
    } finally {
      setAnalyzing(false);
    }
  }

  function handleCapturedFiles(files) {
    if (!files || files.length === 0) return;
    if (captureTarget === "scout") {
      setScoutImages([files[0]]);
    } else if (captureTarget === "gameplay") {
      setGameplayImages((prev) => [...prev, ...files].slice(0, 3));
    } else {
      setMatchStatsImages((prev) => [...prev, ...files].slice(0, 5));
    }
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.4rem,1.1rem+0.9vw,1.75rem)] font-semibold tracking-tight text-ink">
            Match Analyzer
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Run full post-match diagnostics or pre-match Quick Scout using only your saved squad.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-xs font-medium text-ink-muted">
            <span className="font-mono font-semibold text-ink tabular-nums">{squadCount}</span>
            <span>/ 11 min squad</span>
          </span>

          {activeReport && (
            <button
              type="button"
              aria-expanded={uploaderOpen}
              onClick={() => {
                userToggled.current = true;
                setUploaderOpen((prev) => !prev);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink shadow-card transition-colors hover:bg-muted"
            >
              {uploaderOpen ? (
                <>
                  <ChevronUp className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span>Hide Analyzer Form</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span>New Analysis / Quick Scout</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Squad Readiness Callout when < 11 Players */}
      {!hasEnoughPlayers && (
        <section
          role="status"
          className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center"
        >
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-ink">
              Squad database needs at least 11 players ({squadCount}/11 saved)
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted">
              Add <span className="font-mono font-semibold text-ink">{11 - squadCount}</span> more
              player(s) in My Squad so Starting XI and Super-Sub picks come strictly from your
              roster.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToSquad}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Open My Squad</span>
          </button>
        </section>
      )}

      {/* Upload & Mode Switcher Panel */}
      {uploaderOpen && (
        <div className="panel space-y-5 p-6">
          {/* Segmented Mode Tabs: Full Post-Match vs Quick Scout (Pre-Match) */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Analysis mode"
              className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-muted p-1 sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "full"}
                onClick={() => {
                  setMode("full");
                  setError("");
                }}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                  mode === "full"
                    ? "bg-surface text-ink shadow-card"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Post-Match Analyzer</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "quick_scout"}
                onClick={() => {
                  setMode("quick_scout");
                  setError("");
                }}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                  mode === "quick_scout"
                    ? "bg-surface text-accent shadow-card"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Quick Scout (Pre-Match)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mode === "quick_scout" ? (
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => setCaptureTarget("scout")}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-muted/60 px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-muted"
                >
                  <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>Live Capture Opponent</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => setCaptureTarget("stats")}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-muted/60 px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-muted"
                  >
                    <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>Capture Stats</span>
                  </button>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => setCaptureTarget("gameplay")}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-muted/60 px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-muted"
                  >
                    <Camera className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                    <span>Capture Gameplay</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {mode === "quick_scout" ? (
            <form onSubmit={handleRunQuickScout} className="space-y-5">
              <UploadDropzone
                label="Opponent Pre-Match Game Plan (1 Image)"
                helperText="Snap or upload 1 photo of the opponent's formation during the pre-match loading screen for an immediate counter-formation, playstyle, and Tight Marking plan."
                files={scoutImages}
                onFilesChange={setScoutImages}
                maxFiles={1}
                required
                disabled={analyzing}
                buttonLabel="Select opponent screenshot"
              />

              <div>
                <label htmlFor="scout-notes-input" className="block text-sm font-medium text-ink">
                  Pre-Match Note (Optional)
                </label>
                <input
                  id="scout-notes-input"
                  type="text"
                  value={notes}
                  disabled={analyzing}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional: opponent division, manager name, or specific key threat"
                  className="mt-2 min-h-[44px] w-full rounded-xl border border-line bg-muted/60 px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent disabled:opacity-60"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-500/35 dark:bg-red-950/40 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col items-start justify-between gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
                <p className="text-xs text-ink-muted">
                  Fast pre-match counter plan using{" "}
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {squadCount}
                  </span>{" "}
                  saved squad players (Super-subs prioritized).
                </p>
                <button
                  type="submit"
                  disabled={!hasEnoughPlayers || scoutImages.length === 0 || analyzing}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:border disabled:border-line disabled:bg-muted disabled:text-ink-muted sm:w-auto"
                >
                  <Crosshair className="h-4 w-4" aria-hidden="true" />
                  <span>{analyzing ? "Scouting Opponent..." : "Run Quick Scout"}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRunFullAnalysis} className="space-y-5">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-stretch">
                <UploadDropzone
                  label="Match Stats & Opponent Formation"
                  helperText="Full-time or half-time Match Stats screen and/or opponent lineup (1 to 5 images)."
                  files={matchStatsImages}
                  onFilesChange={setMatchStatsImages}
                  maxFiles={5}
                  required
                  compact
                  disabled={analyzing}
                  buttonLabel="Add match stats"
                />

                <UploadDropzone
                  label="Gameplay & Radar Frames (Optional)"
                  helperText="Up to 3 in-game frames showing build-up spacing or goals conceded."
                  files={gameplayImages}
                  onFilesChange={setGameplayImages}
                  maxFiles={3}
                  compact
                  disabled={analyzing}
                  buttonLabel="Add gameplay"
                />
              </div>

              <div>
                <label htmlFor="match-notes-input" className="block text-sm font-medium text-ink">
                  Match Context Notes (Optional)
                </label>
                <textarea
                  id="match-notes-input"
                  rows={2}
                  value={notes}
                  disabled={analyzing}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional: scoreline, opponent formation, or recurring defensive gap"
                  className="mt-2 w-full rounded-xl border border-line bg-muted/60 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent disabled:opacity-60"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-500/35 dark:bg-red-950/40 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col items-start justify-between gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
                <p className="text-xs text-ink-muted">
                  Context attached:{" "}
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {squadCount}
                  </span>{" "}
                  saved squad players sent to Gemini Vision.
                </p>
                <button
                  type="submit"
                  disabled={!hasEnoughPlayers || matchStatsImages.length === 0 || analyzing}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:border disabled:border-line disabled:bg-muted disabled:text-ink-muted sm:w-auto"
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  <span>{analyzing ? "Analyzing Match..." : "Run Tactical Analysis"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Live Capture Modal */}
      <LiveCaptureModal
        open={Boolean(captureTarget)}
        onClose={() => setCaptureTarget(null)}
        onCaptureFiles={handleCapturedFiles}
        singleShot={captureTarget === "scout"}
        targetLabel={
          captureTarget === "scout"
            ? "Opponent Pre-Match Game Plan"
            : captureTarget === "gameplay"
              ? "Gameplay & Radar Frame"
              : "Match Stats Screenshot"
        }
      />

      {/* Loading Indicator */}
      {analyzing && (
        <section role="status" aria-live="polite" className="panel p-6">
          <p className="text-sm font-semibold text-ink">
            {mode === "quick_scout"
              ? `Building rapid counter-tactic from your ${squadCount}-player squad...`
              : `Analyzing match screenshots against your ${squadCount}-player squad...`}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Evaluating opponent weaknesses, line playstyle synergy, Starting XI, and 4 to 5
            Super-Sub bench roles.
          </p>
        </section>
      )}

      {/* Active Report or Empty Guidance */}
      {activeReport ? (
        <AnalysisReportView report={activeReport} onReportUpdated={onReportUpdated} />
      ) : (
        !analyzing && (
          <section className="panel p-6">
            <h2 className="text-sm font-semibold text-ink">No match report loaded</h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">
              Use Quick Scout before kick-off or upload Match Stats screenshots above to generate a
              diagnosis, counter-formation, interactive 2D tactical pitch, and Super-Sub plan.
            </p>
          </section>
        )
      )}
    </div>
  );
}
