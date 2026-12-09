import { useState } from "react";
import {
  AlertCircle,
  Check,
  ClipboardList,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function getAvgOvr(report) {
  if (!report?.starting_xi?.length) return "0.0";
  const total = report.starting_xi.reduce((acc, p) => acc + Number(p.overall_rating || 0), 0);
  return (total / report.starting_xi.length).toFixed(1);
}

function getResultBadgeClass(result) {
  if (result === "Win") {
    return "bg-emerald-50 text-[#15803D] border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/35";
  }
  if (result === "Draw") {
    return "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/35";
  }
  if (result === "Loss") {
    return "bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/35";
  }
  return "bg-muted text-ink-muted border-line";
}

export default function ReportsHistoryView({
  reports,
  analytics,
  loading,
  error,
  onRetry,
  onSelectReport,
  onUpdateResult,
  onDeleteReport,
  onGoToAnalyzer,
}) {
  const [confirmingId, setConfirmingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [editingResultId, setEditingResultId] = useState(null);
  const [savingResultId, setSavingResultId] = useState(null);
  const [resultDraft, setResultDraft] = useState({
    match_result: "Win",
    score_for: "",
    score_against: "",
    result_notes: "",
  });

  async function handleConfirmDelete(reportId) {
    setDeletingId(reportId);
    try {
      await onDeleteReport(reportId);
      setConfirmingId(null);
    } finally {
      setDeletingId(null);
    }
  }

  function openResultEditor(report) {
    setEditingResultId(report.report_id);
    setResultDraft({
      match_result: report.match_result || "Win",
      score_for: report.score_for !== null && report.score_for !== undefined ? String(report.score_for) : "",
      score_against:
        report.score_against !== null && report.score_against !== undefined
          ? String(report.score_against)
          : "",
      result_notes: report.result_notes || "",
    });
  }

  async function handleSaveResult(e, reportId) {
    e.preventDefault();
    setSavingResultId(reportId);
    try {
      const sf = resultDraft.score_for === "" ? null : Math.max(0, Number(resultDraft.score_for));
      const sa =
        resultDraft.score_against === "" ? null : Math.max(0, Number(resultDraft.score_against));
      await onUpdateResult?.(reportId, {
        match_result: resultDraft.match_result,
        score_for: Number.isFinite(sf) ? sf : null,
        score_against: Number.isFinite(sa) ? sa : null,
        result_notes: resultDraft.result_notes,
      });
      setEditingResultId(null);
    } finally {
      setSavingResultId(null);
    }
  }

  const loggedMatches = analytics?.logged_matches || 0;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.4rem,1.1rem+0.9vw,1.75rem)] font-semibold tracking-tight text-ink">
            Saved Reports & Analytics
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Track match outcomes, formation win rates, and reopen past 2D tactical boards.
          </p>
        </div>

        <span className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-surface px-3.5 font-mono text-xs font-medium text-ink-muted tabular-nums">
          {reports.length} report(s)
        </span>
      </div>

      {/* Minimalist Performance Analytics Strip */}
      <section
        aria-label="Tactical performance analytics"
        className="grid grid-cols-1 gap-5 md:grid-cols-3"
      >
        <div className="panel flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Win Rate</p>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {loggedMatches} logged
            </span>
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-ink tabular-nums">
            {analytics?.win_rate !== null && analytics?.win_rate !== undefined
              ? `${analytics.win_rate}%`
              : "0%"}
          </p>
          <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums">
            {loggedMatches > 0
              ? `${analytics.wins}W - ${analytics.draws}D - ${analytics.losses}L`
              : "Log match results on reports below"}
          </p>
        </div>

        <div className="panel flex flex-col justify-between p-5">
          <p className="text-xs font-medium text-ink-muted">Most Effective Formation</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {analytics?.most_effective_formation || "None yet"}
          </p>
          <p className="mt-1 font-mono text-xs text-accent tabular-nums">
            {analytics?.most_effective_formation_record || "Run an analysis to track"}
          </p>
        </div>

        <div className="panel flex flex-col justify-between p-5">
          <p className="text-xs font-medium text-ink-muted">Best Team Playstyle</p>
          <p className="mt-2 truncate text-xl font-semibold tracking-tight text-ink">
            {analytics?.best_team_playstyle || "None yet"}
          </p>
          <p className="mt-1 font-mono text-xs text-accent tabular-nums">
            {analytics?.best_team_playstyle_record || "Run an analysis to track"}
          </p>
        </div>
      </section>

      {loading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          <p className="text-sm text-ink-muted">Loading saved match reports...</p>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[0, 1].map((idx) => (
              <div key={idx} className="panel h-52 p-6" />
            ))}
          </div>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="panel flex flex-col items-start justify-between gap-4 border-red-200 bg-red-50 p-6 text-sm text-red-900 dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-200 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Could not load saved reports</p>
              <p className="mt-0.5 text-xs opacity-90">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-muted"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : reports.length === 0 ? (
        <div className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-ink">No saved reports yet</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-ink-muted">
              Completed match analyses and Quick Scout plans are saved automatically here so you can
              log match scores and track win rates.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToAnalyzer}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Open Match Analyzer</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {reports.map((report) => {
            const isConfirming = confirmingId === report.report_id;
            const isEditingResult = editingResultId === report.report_id;
            const hasScore =
              report.score_for !== null &&
              report.score_for !== undefined &&
              report.score_against !== null &&
              report.score_against !== undefined;

            return (
              <article
                key={report.report_id}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    if (isConfirming) setConfirmingId(null);
                    if (isEditingResult) setEditingResultId(null);
                  }
                }}
                className="panel flex flex-col justify-between p-6"
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent tabular-nums">
                        {report.recommended_formation}
                      </span>
                      <h2 className="text-base font-semibold text-ink">
                        {report.recommended_team_playstyle.playstyle}
                      </h2>
                      {report.analysis_mode === "quick_scout" && (
                        <span className="rounded border border-line bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                          Quick Scout
                        </span>
                      )}
                    </div>

                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${getResultBadgeClass(
                        report.match_result
                      )}`}
                    >
                      {report.match_result
                        ? `${report.match_result.toUpperCase()}${
                            hasScore ? ` ${report.score_for}-${report.score_against}` : ""
                          }`
                        : "Unlogged"}
                    </span>
                  </div>

                  <p className="font-mono text-xs text-ink-muted tabular-nums">
                    {formatDate(report.created_at)}
                  </p>

                  <p className="line-clamp-3 text-sm leading-relaxed text-ink-muted">
                    {report.match_diagnosis}
                  </p>

                  {report.result_notes && !isEditingResult && (
                    <p className="rounded-xl border border-line bg-muted/50 px-3 py-2 text-xs text-ink">
                      <span className="font-semibold">Post-match note:</span> {report.result_notes}
                    </p>
                  )}

                  {/* Inline Match Result & Score Logger */}
                  {isEditingResult && (
                    <form
                      onSubmit={(e) => handleSaveResult(e, report.report_id)}
                      className="space-y-3 rounded-xl border border-accent-line bg-muted/60 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-ink">Log Match Outcome</span>
                        <button
                          type="button"
                          onClick={() => setEditingResultId(null)}
                          aria-label="Close result form"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:text-ink"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {["Win", "Draw", "Loss"].map((outcome) => (
                          <button
                            key={outcome}
                            type="button"
                            aria-pressed={resultDraft.match_result === outcome}
                            onClick={() =>
                              setResultDraft({ ...resultDraft, match_result: outcome })
                            }
                            className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                              resultDraft.match_result === outcome
                                ? "border-accent bg-accent text-accent-contrast"
                                : "border-line bg-surface text-ink hover:bg-muted"
                            }`}
                          >
                            {outcome}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label
                            htmlFor={`score-for-${report.report_id}`}
                            className="block text-[11px] font-medium text-ink-muted"
                          >
                            Your Goals
                          </label>
                          <input
                            id={`score-for-${report.report_id}`}
                            type="number"
                            min={0}
                            max={99}
                            value={resultDraft.score_for}
                            onChange={(e) =>
                              setResultDraft({ ...resultDraft, score_for: e.target.value })
                            }
                            placeholder="2"
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 font-mono text-sm text-ink tabular-nums"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`score-against-${report.report_id}`}
                            className="block text-[11px] font-medium text-ink-muted"
                          >
                            Opponent Goals
                          </label>
                          <input
                            id={`score-against-${report.report_id}`}
                            type="number"
                            min={0}
                            max={99}
                            value={resultDraft.score_against}
                            onChange={(e) =>
                              setResultDraft({ ...resultDraft, score_against: e.target.value })
                            }
                            placeholder="1"
                            className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 font-mono text-sm text-ink tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={`res-note-${report.report_id}`}
                          className="block text-[11px] font-medium text-ink-muted"
                        >
                          Short Match Note (Optional)
                        </label>
                        <input
                          id={`res-note-${report.report_id}`}
                          type="text"
                          value={resultDraft.result_notes}
                          onChange={(e) =>
                            setResultDraft({ ...resultDraft, result_notes: e.target.value })
                          }
                          placeholder="e.g. Super-sub scored winner at 78'"
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-3 text-xs text-ink placeholder:text-ink-muted"
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingResultId(null)}
                          className="min-h-[44px] rounded-xl bg-surface px-3.5 text-xs font-medium text-ink"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingResultId === report.report_id}
                          className="min-h-[44px] rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
                        >
                          {savingResultId === report.report_id ? "Saving..." : "Save Result"}
                        </button>
                      </div>
                    </form>
                  )}

                  <dl className="grid grid-cols-3 gap-4 border-t border-line pt-4">
                    <div>
                      <dt className="text-[11px] text-ink-muted">XI Avg OVR</dt>
                      <dd className="mt-0.5 font-mono text-base font-semibold text-ink tabular-nums">
                        {getAvgOvr(report)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-ink-muted">Super-Subs</dt>
                      <dd className="mt-0.5 font-mono text-base font-semibold text-ink tabular-nums">
                        {report.super_subs?.length || 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-ink-muted">Squad Pool</dt>
                      <dd className="mt-0.5 font-mono text-base font-semibold text-ink tabular-nums">
                        {report.squad_size_used}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectReport(report)}
                      className="inline-flex min-h-[44px] items-center rounded-xl bg-muted px-4 text-xs font-semibold text-ink transition-colors hover:bg-accent hover:text-accent-contrast"
                    >
                      View Tactical Pitch
                    </button>

                    <button
                      type="button"
                      onClick={() => openResultEditor(report)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:bg-muted"
                    >
                      <Pencil className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                      <span>{report.match_result ? "Edit Score" : "Log Score"}</span>
                    </button>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === report.report_id}
                        onClick={() => handleConfirmDelete(report.report_id)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        aria-label="Cancel delete report"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-muted text-ink-muted hover:text-ink"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(report.report_id)}
                      aria-label={`Delete match report from ${formatDate(report.created_at)}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
