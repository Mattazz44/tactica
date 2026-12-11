import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Pencil, Trash2, X } from "lucide-react";
import { useAnimatedNumber } from "../lib/useMotion";

const OPPONENT_FORMATIONS = ["", "4-2-1-3", "4-3-3", "4-2-3-1", "4-4-2", "3-5-2", "5-2-1-2"];
const OPPONENT_PLAYSTYLES = [
  "",
  "Quick Counter",
  "Long Ball Counter",
  "Possession Game",
  "Out Wide",
  "Long Ball",
];

const PERIOD_FILTERS = [
  { id: "all", label: "Semua Laga" },
  { id: "last10", label: "10 Terakhir" },
  { id: "logged", label: "Sudah Ada Skor" },
];

function formatDateShort(iso) {
  try {
    return new Date(iso).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso || "";
  }
}

function buildSparklinePoints(reports) {
  const logged = [...reports]
    .filter((r) => ["Win", "Draw", "Loss"].includes(r.match_result))
    .reverse()
    .slice(-6);

  if (logged.length === 0) {
    return { linePath: "M8 34 L312 34", areaPath: "M8 34 L312 34 L312 46 L8 46 Z", dots: [], recent: [] };
  }

  let running = 50;
  const values = logged.map((r) => {
    if (r.match_result === "Win") running = Math.min(96, running + 14);
    else if (r.match_result === "Loss") running = Math.max(18, running - 14);
    else running = Math.min(90, running + 3);
    return running;
  });

  const step = values.length > 1 ? (312 - 8) / (values.length - 1) : 0;
  const pts = values.map((v, i) => ({
    x: Math.round(values.length === 1 ? 160 : 8 + i * step),
    y: Math.round(42 - (v / 100) * 34),
  }));

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  const first = pts[0];
  const last = pts[pts.length - 1];
  const areaPath = `${linePath} L${last.x} 46 L${first.x} 46 Z`;
  const recent = logged.slice(-5).map((r) => r.match_result[0]);
  return { linePath, areaPath, dots: pts, recent };
}

export default function ReportsHistoryView({
  reports = [],
  analytics,
  loading,
  error,
  onRefresh,
  onOpenReportInPitch,
  onUpdateReportResult,
  onDeleteReport,
  onNewAnalysis,
  onRegisterPrimaryAction,
}) {
  const [period, setPeriod] = useState("all");
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({
    match_result: "Win",
    score_for: "",
    score_against: "",
    opponent_formation: "",
    opponent_playstyle: "",
    result_notes: "",
  });
  const [savingId, setSavingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [barsReady, setBarsReady] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setBarsReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: "Analisis Baru",
      disabled: false,
      onClick: onNewAnalysis,
    });
  }, [onRegisterPrimaryAction, onNewAnalysis]);

  const filteredReports = useMemo(() => {
    if (period === "last10") return reports.slice(0, 10);
    if (period === "logged") return reports.filter((r) => Boolean(r.match_result));
    return reports;
  }, [reports, period]);

  const spark = useMemo(() => buildSparklinePoints(reports), [reports]);

  const winRate = analytics?.win_rate ?? 0;
  const loggedMatches = analytics?.logged_matches ?? 0;
  const animatedWinRate = useAnimatedNumber(loggedMatches > 0 ? Math.round(winRate) : 0, 420);
  const wins = analytics?.wins ?? 0;
  const draws = analytics?.draws ?? 0;
  const losses = analytics?.losses ?? 0;
  const bestFormation = analytics?.most_effective_formation || "-";
  const bestPlaystyle = analytics?.best_team_playstyle || "Belum tercatat";
  const bestRecord = analytics?.most_effective_formation_record || "Catat skor untuk melacak efektivitas";
  const opponentMatchups = analytics?.opponent_matchups || [];

  function startEdit(report) {
    setEditingId(report.report_id);
    setDraft({
      match_result: report.match_result || "Win",
      score_for: report.score_for !== null && report.score_for !== undefined ? String(report.score_for) : "",
      score_against:
        report.score_against !== null && report.score_against !== undefined
          ? String(report.score_against)
          : "",
      opponent_formation: report.opponent_formation || "",
      opponent_playstyle: report.opponent_playstyle || "",
      result_notes: report.result_notes || "",
    });
  }

  async function saveResult(e, reportId) {
    e.preventDefault();
    setSavingId(reportId);
    try {
      await onUpdateReportResult(reportId, {
        match_result: draft.match_result,
        score_for: draft.score_for === "" ? null : Number(draft.score_for),
        score_against: draft.score_against === "" ? null : Number(draft.score_against),
        opponent_formation: draft.opponent_formation || null,
        opponent_playstyle: draft.opponent_playstyle || null,
        result_notes: draft.result_notes.trim() || null,
      });
      setEditingId(null);
    } finally {
      setSavingId(null);
    }
  }

  async function removeReport(reportId) {
    setDeletingId(reportId);
    try {
      await onDeleteReport(reportId);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header matching 05_Reports */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-ink">Reports</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Riwayat evaluasi pertandingan, efektivitas formasi, dan tren performa skuad.
          </p>
        </div>

        <div role="group" aria-label="Filter periode laporan" className="flex flex-wrap items-center gap-2">
          {PERIOD_FILTERS.map((f) => {
            const active = period === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPeriod(f.id)}
                className={`min-h-[44px] rounded-full px-4 text-[13px] transition-all duration-200 ease-out hover:-translate-y-0.5 ${
                  active
                    ? "bg-ink font-semibold text-white"
                    : "border border-line bg-surface font-medium text-ink-muted hover:bg-muted hover:text-ink"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* 3 Equal-Height Summary & Performance Trend Metric Cards */}
      <section aria-label="Ringkasan analitik performa" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card 1: Win Rate */}
        <div className="panel flex min-h-[150px] flex-col justify-between p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-line-strong">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              WIN RATE
            </span>
            <span className="text-ink-muted">{loggedMatches} laga tercatat</span>
          </div>
          <p className="font-mono text-[30px] font-bold leading-none text-ink tabular-nums">
            {`${animatedWinRate}%`}
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
              style={{
                width: barsReady && loggedMatches > 0 ? `${Math.min(100, Math.round(winRate))}%` : "0%",
              }}
            />
          </div>
          <p className="text-xs text-ink-muted">
            {wins} Menang · {draws} Seri · {losses} Kalah
          </p>
        </div>

        {/* Card 2: Most Effective Formation */}
        <div className="panel flex min-h-[150px] flex-col justify-between p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-line-strong">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            FORMASI PALING EFEKTIF
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[30px] font-bold leading-none text-ink tabular-nums">
              {bestFormation}
            </span>
            <span className="rounded-full bg-pitch px-2.5 py-1 text-xs font-semibold text-accent-dark">
              {bestPlaystyle}
            </span>
          </div>
          <p className="text-xs text-ink-muted">{bestRecord}</p>
        </div>

        {/* Card 3: Performance Trend Sparkline */}
        <div className="panel flex min-h-[150px] flex-col justify-between p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-line-strong">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              TREN PERFORMA
            </span>
            <span className="font-semibold text-accent-dark">
              {reports.length} laporan
            </span>
          </div>

          <svg
            viewBox="0 0 320 48"
            fill="none"
            aria-label="Grafik tren hasil pertandingan"
            className="h-12 w-full"
          >
            <path d={spark.areaPath} fill="#E6F0EC" />
            <path
              pathLength="1"
              d={spark.linePath}
              stroke="#10B981"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-sparkline-draw"
            />
            {spark.dots.map((pt, i) => (
              <circle
                key={i}
                cx={pt.x}
                cy={pt.y}
                r={i === spark.dots.length - 1 ? 4 : 3.5}
                fill={i === spark.dots.length - 1 ? "#10B981" : "#FFFFFF"}
                stroke="#10B981"
                strokeWidth="2"
              />
            ))}
          </svg>

          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            <span>5 Laga:</span>
            {spark.recent.length === 0 ? (
              <span>Belum ada skor</span>
            ) : (
              spark.recent.map((code, idx) => (
                <span
                  key={idx}
                  className={`inline-flex h-[22px] w-6 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                    code === "W"
                      ? "bg-pitch text-accent-dark"
                      : code === "D"
                        ? "bg-supersub-bg text-supersub-ink"
                        : "bg-[#FEE2E2] text-[#9F1239]"
                  }`}
                >
                  {code}
                </span>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Opponent Matchup Insights Strip (shown cleanly only when real opponent matchups are logged) */}
      {opponentMatchups.length > 0 && (
        <section aria-label="Pola matchup lawan" className="panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              POLA MATCHUP LAWAN
            </h2>
            <span className="text-xs text-ink-muted">
              Berdasarkan laga yang mencatat formasi &amp; gaya main lawan
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {opponentMatchups.map((m) => (
              <div
                key={m.opponent_label}
                className="flex flex-col justify-between gap-2 rounded-xl border border-line bg-canvas p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-ink">
                    vs {m.opponent_label}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      m.win_rate >= 60
                        ? "bg-pitch text-accent-dark"
                        : m.win_rate >= 40
                          ? "bg-supersub-bg text-supersub-ink"
                          : "bg-[#FEE2E2] text-[#9F1239]"
                    }`}
                  >
                    {Math.round(m.win_rate)}% WR
                  </span>
                </div>
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {m.wins}W-{m.draws}D-{m.losses}L ({m.matches} laga)
                  {m.best_counter_formation ? ` · Counter: ${m.best_counter_formation}` : ""}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Error / Loading / Empty / Minimalist Table */}
      {loading ? (
        <div role="status" className="panel p-6 text-sm text-ink-muted">
          Memuat riwayat laporan pertandingan...
        </div>
      ) : error ? (
        <div role="alert" className="panel flex items-center justify-between gap-4 border-red-200 bg-red-50 p-5 text-sm text-red-900">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[44px] rounded-full bg-ink px-4 text-xs font-semibold text-white"
          >
            Muat Ulang
          </button>
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-ink">Belum ada riwayat laporan pertandingan</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Jalankan analisis pertama Anda di <strong>Match Analyzer</strong> untuk menyimpan
              evaluasi pertandingan dan melacak tren kemenangan di sini.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewAnalysis}
            className="min-h-[44px] shrink-0 rounded-full bg-ink px-5 text-xs font-semibold text-white"
          >
            Mulai Analisis
          </button>
        </div>
      ) : (
        <section aria-label="Tabel riwayat evaluasi pertandingan" className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-canvas text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">
                  <th className="px-6 py-3">Tanggal</th>
                  <th className="px-4 py-3">Skor Akhir</th>
                  <th className="px-4 py-3">Formasi</th>
                  <th className="px-4 py-3">Team Playstyle</th>
                  <th className="px-4 py-3">Ringkasan Catatan Taktik</th>
                  <th className="px-6 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-muted text-sm">
                {filteredReports.map((report) => {
                  const isEditing = editingId === report.report_id;
                  const out = report.match_result;
                  const scoreLabel =
                    out && report.score_for !== null && report.score_against !== null
                      ? `${out.toUpperCase()} ${report.score_for} - ${report.score_against}`
                      : out
                        ? out.toUpperCase()
                        : null;

                  return (
                    <tr key={report.report_id} className="align-middle transition-colors hover:bg-canvas/50">
                      <td className="whitespace-nowrap px-6 py-4 text-[13px] font-medium text-ink-muted">
                        {formatDateShort(report.created_at)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        {isEditing ? (
                          <form onSubmit={(e) => saveResult(e, report.report_id)} className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label="Hasil laga"
                              value={draft.match_result}
                              onChange={(e) => setDraft({ ...draft, match_result: e.target.value })}
                              className="min-h-[44px] rounded-lg border border-line bg-surface px-2 text-xs font-semibold text-ink"
                            >
                              <option value="Win">Win</option>
                              <option value="Draw">Draw</option>
                              <option value="Loss">Loss</option>
                            </select>
                            <input
                              type="number"
                              min={0}
                              max={99}
                              aria-label="Skor gol kamu"
                              placeholder="3"
                              value={draft.score_for}
                              onChange={(e) => setDraft({ ...draft, score_for: e.target.value })}
                              className="min-h-[44px] w-12 rounded-lg border border-line bg-surface px-2 text-center font-mono text-xs"
                            />
                            <span className="text-xs text-ink-muted">-</span>
                            <input
                              type="number"
                              min={0}
                              max={99}
                              aria-label="Skor gol lawan"
                              placeholder="1"
                              value={draft.score_against}
                              onChange={(e) => setDraft({ ...draft, score_against: e.target.value })}
                              className="min-h-[44px] w-12 rounded-lg border border-line bg-surface px-2 text-center font-mono text-xs"
                            />
                            <select
                              aria-label="Formasi lawan"
                              value={draft.opponent_formation}
                              onChange={(e) => setDraft({ ...draft, opponent_formation: e.target.value })}
                              className="min-h-[44px] rounded-lg border border-line bg-surface px-2 font-mono text-xs text-ink"
                            >
                              <option value="">Form. Lawan</option>
                              {OPPONENT_FORMATIONS.filter(Boolean).map((f) => (
                                <option key={f} value={f}>
                                  vs {f}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Playstyle lawan"
                              value={draft.opponent_playstyle}
                              onChange={(e) => setDraft({ ...draft, opponent_playstyle: e.target.value })}
                              className="min-h-[44px] rounded-lg border border-line bg-surface px-2 text-xs text-ink"
                            >
                              <option value="">Style Lawan</option>
                              {OPPONENT_PLAYSTYLES.filter(Boolean).map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                            <button
                              type="submit"
                              disabled={savingId === report.report_id}
                              aria-label="Simpan skor"
                              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Batal"
                              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-muted text-ink-muted"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </form>
                        ) : scoreLabel ? (
                          <button
                            type="button"
                            onClick={() => startEdit(report)}
                            title="Ubah skor"
                            className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 font-mono text-xs font-bold tabular-nums ${
                              out === "Win"
                                ? "bg-pitch text-accent-dark"
                                : out === "Draw"
                                  ? "bg-supersub-bg text-supersub-ink"
                                  : "bg-[#FEE2E2] text-[#9F1239]"
                            }`}
                          >
                            {scoreLabel}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(report)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-line bg-canvas px-3.5 text-xs font-medium text-ink-muted hover:text-ink"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Catat Skor</span>
                          </button>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 font-mono text-sm font-bold text-ink tabular-nums">
                        {report.recommended_formation}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4">
                        <span className="inline-flex rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink">
                          {report.recommended_team_playstyle?.playstyle || "Long Ball Counter"}
                        </span>
                      </td>

                      <td className="max-w-md px-4 py-4 text-[13px] leading-relaxed text-[#475569]">
                        {report.opponent_formation && (
                          <span className="mb-1 inline-flex rounded bg-muted px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
                            vs {report.opponent_formation} {report.opponent_playstyle || ""}
                          </span>
                        )}
                        <p className="line-clamp-2">
                          {report.result_notes || report.match_diagnosis}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenReportInPitch(report)}
                            className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[13px] font-semibold text-accent-dark transition-colors hover:bg-pitch"
                          >
                            Buka Pitch &rsaquo;
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === report.report_id}
                            aria-label={`Hapus laporan ${report.recommended_formation}`}
                            onClick={() => removeReport(report.report_id)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-45"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
