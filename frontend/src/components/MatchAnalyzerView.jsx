import { useEffect, useRef, useState } from "react";
import { AlertCircle, ChevronDown, ChevronUp, ClipboardList, Users } from "lucide-react";
import { analyzeMatch } from "../lib/api";
import AnalysisReportView from "./AnalysisReportView";
import LiveMatchCapture from "./LiveMatchCapture";
import UploadDropzone from "./UploadDropzone";

export default function MatchAnalyzerView({
  squadCount,
  activeReport,
  onAnalysisComplete,
  onGoToSquad,
}) {
  const [matchStatsImages, setMatchStatsImages] = useState([]);
  const [gameplayImages, setGameplayImages] = useState([]);
  const [notes, setNotes] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [uploaderOpen, setUploaderOpen] = useState(!activeReport);
  const userToggled = useRef(false);

  useEffect(() => {
    if (activeReport && !userToggled.current) {
      setUploaderOpen(false);
    }
  }, [activeReport]);

  const hasEnoughPlayers = squadCount >= 11;

  async function handleRunAnalysis(e) {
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

  return (
    <div className="space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.4rem,1.1rem+0.9vw,1.75rem)] font-semibold tracking-tight text-ink">
            Match Analyzer
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Upload match stats and optional gameplay frames for a counter-tactic built from your
            roster.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-xs font-medium text-ink-muted">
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
                  <span>Hide Upload Form</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span>New Match Analysis</span>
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
              player(s) in My Squad so every Starting XI pick comes strictly from your roster.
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

      {/* Clean Minimalist Upload Card */}
      {uploaderOpen && (
        <form onSubmit={handleRunAnalysis} className="panel space-y-5 p-6">
          <LiveMatchCapture
            disabled={analyzing}
            onCaptureStats={(file) =>
              setMatchStatsImages((prev) => (prev.length < 5 ? [...prev, file] : prev))
            }
            onCaptureGameplay={(file) =>
              setGameplayImages((prev) => (prev.length < 3 ? [...prev, file] : prev))
            }
          />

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
              <span className="font-mono font-semibold text-ink tabular-nums">{squadCount}</span>{" "}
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

      {/* Loading Indicator */}
      {analyzing && (
        <section role="status" aria-live="polite" className="panel p-6">
          <p className="text-sm font-semibold text-ink">
            Analyzing match screenshots against your {squadCount}-player squad...
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Reading match metrics, evaluating playstyle pairings, and mapping your Starting XI onto
            the tactical board.
          </p>
        </section>
      )}

      {/* Active Report or Empty Guidance */}
      {activeReport ? (
        <AnalysisReportView report={activeReport} />
      ) : (
        !analyzing && (
          <section className="panel p-6">
            <h2 className="text-sm font-semibold text-ink">No match report loaded</h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">
              Upload at least one Match Stats screenshot above to generate a diagnosis, recommended
              Team Playstyle, individual instructions, and a 2D tactical pitch from your saved
              squad.
            </p>
          </section>
        )
      )}
    </div>
  );
}
