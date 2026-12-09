import { useState } from "react";
import { AlertCircle, Check, ClipboardList, RefreshCw, Trash2, X } from "lucide-react";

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

export default function ReportsHistoryView({
  reports,
  loading,
  error,
  onRetry,
  onSelectReport,
  onDeleteReport,
  onGoToAnalyzer,
}) {
  const [confirmingId, setConfirmingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  async function handleConfirmDelete(reportId) {
    setDeletingId(reportId);
    try {
      await onDeleteReport(reportId);
      setConfirmingId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.4rem,1.1rem+0.9vw,1.75rem)] font-semibold tracking-tight text-ink">
            Saved Reports
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Reopen any past tactical board, formation, and Starting XI stored in your local database.
          </p>
        </div>

        <span className="inline-flex min-h-[40px] items-center rounded-xl border border-line bg-surface px-3.5 font-mono text-xs font-medium text-ink-muted tabular-nums">
          {reports.length} report(s)
        </span>
      </div>

      {loading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          <p className="text-sm text-ink-muted">Loading saved match reports...</p>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {[0, 1].map((idx) => (
              <div key={idx} className="panel h-48 p-6" />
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
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-muted"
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
              Completed match analyses are saved automatically here so you can reopen past tactical
              setups anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToAnalyzer}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Open Match Analyzer</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {reports.map((report) => {
            const isConfirming = confirmingId === report.report_id;
            return (
              <article
                key={report.report_id}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && isConfirming) setConfirmingId(null);
                }}
                className="panel flex flex-col justify-between p-6"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent tabular-nums">
                        {report.recommended_formation}
                      </span>
                      <h2 className="text-base font-semibold text-ink">
                        {report.recommended_team_playstyle.playstyle}
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {formatDate(report.created_at)}
                    </span>
                  </div>

                  <p className="line-clamp-3 text-sm leading-relaxed text-ink-muted">
                    {report.match_diagnosis}
                  </p>

                  <dl className="grid grid-cols-3 gap-4 border-t border-line pt-4">
                    <div>
                      <dt className="text-[11px] text-ink-muted">XI Avg OVR</dt>
                      <dd className="mt-0.5 font-mono text-base font-semibold text-ink tabular-nums">
                        {getAvgOvr(report)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-ink-muted">Instructions</dt>
                      <dd className="mt-0.5 font-mono text-base font-semibold text-ink tabular-nums">
                        {report.individual_instructions.length}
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
                  <button
                    type="button"
                    onClick={() => onSelectReport(report)}
                    className="inline-flex min-h-[42px] items-center rounded-xl bg-muted px-4 text-xs font-semibold text-ink transition-colors hover:bg-accent hover:text-accent-contrast"
                  >
                    View on Tactical Pitch
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === report.report_id}
                        onClick={() => handleConfirmDelete(report.report_id)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        aria-label="Cancel delete report"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-ink-muted hover:text-ink"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(report.report_id)}
                      aria-label={`Delete match report from ${formatDate(report.created_at)}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-300"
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
