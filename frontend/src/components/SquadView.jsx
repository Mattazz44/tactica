import { useEffect, useState } from "react";
import { AlertCircle, Camera, Plus, RefreshCw, Search, Upload, X, Zap } from "lucide-react";
import {
  deleteSquadPlayer,
  fetchSquad,
  quickUpdatePlayer,
  refreshSquadImages,
  uploadSquadScreenshots,
  upsertManualPlayer,
} from "../lib/api";
import { COMMON_PLAYSTYLES, POSITION_FILTERS } from "../lib/formations";
import LiveCaptureModal from "./LiveCaptureModal";
import PlayerCard from "./PlayerCard";
import UploadDropzone from "./UploadDropzone";

const INITIAL_FORM = {
  name: "",
  overall_rating: "95",
  primary_position: "CF",
  playstyle: "Goal Poacher",
  skillsText: "",
  is_supersub: false,
  key_strengths: "",
};

export default function SquadView({ onSquadCountChange, onOpenAnalyzer }) {
  const [players, setPlayers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [supersubCount, setSupersubCount] = useState(0);
  const [positionCounts, setPositionCounts] = useState({});
  const [activePosition, setActivePosition] = useState("ALL");
  const [supersubOnly, setSupersubOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [refreshingPhotos, setRefreshingPhotos] = useState(false);

  const [liveCaptureOpen, setLiveCaptureOpen] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState(INITIAL_FORM);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualError, setManualError] = useState("");

  async function loadSquad(
    position = activePosition,
    search = searchQuery,
    onlySuper = supersubOnly
  ) {
    setLoading(true);
    setError("");
    try {
      const data = await fetchSquad({ position, search, supersubOnly: onlySuper });
      setPlayers(data.players);
      setTotalCount(data.total);
      setSupersubCount(data.supersub_count || 0);
      setPositionCounts(data.position_counts || {});
      onSquadCountChange?.(data.total);
    } catch (err) {
      setError(err.message || "Could not load your squad from the backend.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSquad(activePosition, searchQuery, supersubOnly);
  }, [activePosition, supersubOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSquad(activePosition, searchQuery, supersubOnly);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!manualOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setManualOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [manualOpen]);

  async function handleExtractScreenshots() {
    if (uploadFiles.length === 0 || uploading) return;
    setUploading(true);
    setUploadNotice(null);
    try {
      const res = await uploadSquadScreenshots(uploadFiles);
      setUploadFiles([]);
      setUploadNotice({
        type: "success",
        text: `Extracted ${res.extracted_players.length} player(s): ${res.created_count} added, ${res.updated_count} updated. Total squad: ${res.squad_total}.`,
      });
      await loadSquad(activePosition, searchQuery, supersubOnly);
    } catch (err) {
      setUploadNotice({
        type: "error",
        text: err.message || "Could not extract players from the screenshots.",
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleRefreshPhotos() {
    if (refreshingPhotos || totalCount === 0) return;
    setRefreshingPhotos(true);
    setUploadNotice(null);
    try {
      const res = await refreshSquadImages();
      if (res.checked_count === 0) {
        setUploadNotice({
          type: "success",
          text: "All saved players already have portrait photos.",
        });
      } else {
        setUploadNotice({
          type: "success",
          text: `Updated ${res.updated_count} of ${res.checked_count} missing player photo(s) from TheSportsDB.`,
        });
      }
      await loadSquad(activePosition, searchQuery, supersubOnly);
    } catch (err) {
      setUploadNotice({
        type: "error",
        text: err.message || "Could not refresh player photos.",
      });
    } finally {
      setRefreshingPhotos(false);
    }
  }

  async function handleQuickUpdate(playerId, updates) {
    setUpdatingId(playerId);
    try {
      const updated = await quickUpdatePlayer(playerId, updates);
      setPlayers((prev) => prev.map((p) => (p.id === playerId ? updated : p)));
      await loadSquad(activePosition, searchQuery, supersubOnly);
    } catch (err) {
      setUploadNotice({
        type: "error",
        text: err.message || "Could not update player.",
      });
      throw err;
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(playerId) {
    setDeletingId(playerId);
    setUploadNotice(null);
    try {
      const res = await deleteSquadPlayer(playerId);
      setUploadNotice({
        type: "success",
        text: `Removed ${res.deleted_name}. Remaining squad size: ${res.remaining_total}.`,
      });
      await loadSquad(activePosition, searchQuery, supersubOnly);
    } catch (err) {
      setUploadNotice({
        type: "error",
        text: err.message || "Could not delete player.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    setManualError("");

    const parsedRating = Number(manualForm.overall_rating);
    if (!manualForm.name.trim()) {
      setManualError("Enter a player name.");
      return;
    }
    if (!Number.isInteger(parsedRating) || parsedRating < 40 || parsedRating > 120) {
      setManualError("Overall rating must be an integer between 40 and 120.");
      return;
    }
    if (!manualForm.playstyle.trim() || !manualForm.key_strengths.trim()) {
      setManualError("Enter both playstyle and a short key strengths note.");
      return;
    }

    const skills = manualForm.skillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setManualSaving(true);
    try {
      const saved = await upsertManualPlayer({
        name: manualForm.name.trim(),
        overall_rating: parsedRating,
        primary_position: manualForm.primary_position,
        playstyle: manualForm.playstyle.trim(),
        skills,
        is_supersub: manualForm.is_supersub,
        key_strengths: manualForm.key_strengths.trim(),
      });
      setManualOpen(false);
      setManualForm(INITIAL_FORM);
      setUploadNotice({
        type: "success",
        text: `Saved ${saved.name} (${saved.primary_position}, OVR ${saved.overall_rating}) to your squad.`,
      });
      await loadSquad(activePosition, searchQuery, supersubOnly);
    } catch (err) {
      setManualError(err.message || "Could not save player.");
    } finally {
      setManualSaving(false);
    }
  }

  function appendCapturedFiles(incoming) {
    setUploadFiles((prev) => [...prev, ...incoming].slice(0, 10));
    setUploadNotice({
      type: "success",
      text: `Added ${incoming.length} live capture frame(s). Click Extract Players to run OCR.`,
    });
  }

  const remainingForXI = Math.max(0, 11 - totalCount);
  const fwdCount = (positionCounts.CF || 0) + (positionCounts.LWF || 0) + (positionCounts.RWF || 0);
  const midCount = (positionCounts.AMF || 0) + (positionCounts.CMF || 0) + (positionCounts.DMF || 0);
  const defCount = (positionCounts.CB || 0) + (positionCounts.LB || 0) + (positionCounts.RB || 0);
  const gkCount = positionCounts.GK || 0;

  return (
    <div className="space-y-5">
      <datalist id="efootball-playstyles">
        {COMMON_PLAYSTYLES.map((style) => (
          <option key={style} value={style} />
        ))}
      </datalist>

      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.4rem,1.1rem+0.9vw,1.75rem)] font-semibold tracking-tight text-ink">
            My Squad
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            High-sharpness eFootball OCR extraction, player skills, and 1-click Super-sub tagging.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLiveCaptureOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink shadow-card transition-colors hover:bg-muted"
          >
            <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Live Capture</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setManualError("");
              setManualOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink shadow-card transition-colors hover:bg-muted"
          >
            <Plus className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <span>Add Player</span>
          </button>

          {totalCount >= 11 && onOpenAnalyzer && (
            <button
              type="button"
              onClick={onOpenAnalyzer}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
            >
              Analyze Match
            </button>
          )}
        </div>
      </div>

      {/* Squad Composition Metric Strip */}
      <section
        aria-label="Squad positional composition"
        className="panel grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-6 sm:divide-x sm:divide-y-0"
      >
        <div className="col-span-2 flex flex-col justify-between px-5 py-4 sm:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Total Squad</p>
            <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
              {remainingForXI > 0 ? `Need ${remainingForXI}` : "XI Ready"}
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {totalCount}
          </p>
        </div>
        <div className="flex flex-col justify-between px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Super-subs</p>
            <Zap className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {supersubCount}
          </p>
        </div>
        <div className="flex flex-col justify-between px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Forwards</p>
            <span className="font-mono text-[11px] font-semibold text-ink-muted">FWD</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {fwdCount}
          </p>
        </div>
        <div className="flex flex-col justify-between px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Midfield</p>
            <span className="font-mono text-[11px] font-semibold text-ink-muted">MID</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {midCount}
          </p>
        </div>
        <div className="flex flex-col justify-between px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Defenders</p>
            <span className="font-mono text-[11px] font-semibold text-ink-muted">DEF</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {defCount}
          </p>
        </div>
        <div className="flex flex-col justify-between px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">Keepers</p>
            <span className="font-mono text-[11px] font-semibold text-ink-muted">GK</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {gkCount}
          </p>
        </div>
      </section>

      {/* Screenshot & Live Capture Import Panel */}
      <section aria-label="Import squad screenshots" className="panel space-y-4 p-6">
        <UploadDropzone
          label="My Team / Game Plan Screenshots"
          helperText="Upload 1 to 10 screenshots or use Live Capture. Pillow sharpens text edges before Gemini reads accented names and skills."
          files={uploadFiles}
          onFilesChange={setUploadFiles}
          maxFiles={10}
          disabled={uploading}
          buttonLabel="Select screenshots"
        />

        <div className="flex flex-col items-start justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={uploading}
            onClick={() => setLiveCaptureOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-muted/60 px-4 text-xs font-semibold text-ink transition-colors hover:bg-muted"
          >
            <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Snap via Camera / PC Screen</span>
          </button>

          <button
            type="button"
            disabled={uploadFiles.length === 0 || uploading}
            onClick={handleExtractScreenshots}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:border disabled:border-line disabled:bg-muted disabled:text-ink-muted sm:w-auto"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{uploading ? "Running Precision OCR..." : "Extract Players"}</span>
          </button>
        </div>

        {uploadNotice && (
          <div
            role={uploadNotice.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
              uploadNotice.type === "error"
                ? "border-red-200 bg-red-50 text-red-900 dark:border-red-500/35 dark:bg-red-950/40 dark:text-red-200"
                : "border-accent-line bg-accent-soft text-ink"
            }`}
          >
            {uploadNotice.type === "error" && (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{uploadNotice.text}</span>
          </div>
        )}
      </section>

      {/* Segmented Position + Super-sub Filter + Search */}
      <section aria-label="Filter squad players" className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold text-ink">Squad Roster</h2>
            <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
              {players.length} / {totalCount}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshingPhotos || totalCount === 0}
              onClick={handleRefreshPhotos}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-accent ${refreshingPhotos ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{refreshingPhotos ? "Refreshing..." : "Refresh Photos"}</span>
            </button>

            <button
              type="button"
              aria-pressed={supersubOnly}
              onClick={() => setSupersubOnly((prev) => !prev)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                supersubOnly
                  ? "border-accent-line bg-accent-soft text-accent"
                  : "border-line bg-surface text-ink-muted hover:bg-muted hover:text-ink"
              }`}
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Super-subs Only ({supersubCount})</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter by primary position"
            className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-line bg-muted p-1 md:flex-wrap md:overflow-visible"
          >
            {POSITION_FILTERS.map((pos) => {
              const isSelected = activePosition === pos;
              const count = pos === "ALL" ? totalCount : positionCounts[pos] || 0;
              return (
                <button
                  key={pos}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActivePosition(pos)}
                  className={`inline-flex min-h-[44px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-surface font-semibold text-ink shadow-card"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <span className="font-mono">{pos}</span>
                  <span className="font-mono text-[11px] text-ink-muted tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full shrink-0 lg:w-64">
            <label htmlFor="squad-search-input" className="sr-only">
              Search squad by player name, playstyle, or skill
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="squad-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, style, skill..."
              className="min-h-[44px] w-full rounded-xl border border-line bg-surface pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted shadow-card focus:border-accent"
            />
          </div>
        </div>
      </section>

      {/* Roster States or Responsive Player Card Grid */}
      {loading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          <p className="text-sm text-ink-muted">Loading squad database...</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((slot) => (
              <div key={slot} className="panel h-40 p-4" />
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
              <p className="font-semibold">Could not reach Tactica backend</p>
              <p className="mt-0.5 text-xs opacity-90">
                {error}. Make sure the FastAPI server is running on port 8000.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadSquad(activePosition, searchQuery, supersubOnly)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-muted"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry Connection</span>
          </button>
        </div>
      ) : totalCount === 0 ? (
        <div className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-ink">No players saved yet</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-ink-muted">
              Your local SQLite roster is empty. Upload eFootball My Team screenshots, use Live
              Capture, or add players manually to build your starting pool.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-line bg-muted px-4 text-xs font-semibold text-ink transition-colors hover:bg-muted-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add First Player Manually</span>
          </button>
        </div>
      ) : players.length === 0 ? (
        <div className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-ink">No players match the current filter</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Adjust your position, Super-sub, or search filter to view all {totalCount} saved
              players.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActivePosition("ALL");
              setSupersubOnly(false);
              setSearchQuery("");
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border border-line bg-muted px-4 text-xs font-semibold text-ink transition-colors hover:bg-muted-hover"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {players.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              onQuickUpdate={handleQuickUpdate}
              onDelete={handleDelete}
              isDeleting={deletingId === player.id}
              isUpdating={updatingId === player.id}
            />
          ))}
        </div>
      )}

      {/* Live Capture Modal */}
      <LiveCaptureModal
        open={liveCaptureOpen}
        onClose={() => setLiveCaptureOpen(false)}
        onCaptureFiles={appendCapturedFiles}
        targetLabel="My Squad Screenshots"
      />

      {/* Manual Player Upsert Modal */}
      {manualOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-player-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setManualOpen(false);
          }}
        >
          <div className="panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="add-player-title" className="text-base font-semibold text-ink">
                  Add or Update Player
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Entering an existing player name updates their saved record without duplicates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close add player dialog"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="mt-5 space-y-4">
              {manualError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-500/35 dark:bg-red-950/40 dark:text-red-200"
                >
                  {manualError}
                </div>
              )}

              <div>
                <label htmlFor="player-name" className="block text-xs font-medium text-ink">
                  Player Name
                </label>
                <input
                  id="player-name"
                  type="text"
                  required
                  value={manualForm.name}
                  onChange={(e) => setManualForm({ ...manualForm, name: e.target.value })}
                  placeholder="e.g. K. Mbappé, L. Modrić"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-muted/60 px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="player-pos" className="block text-xs font-medium text-ink">
                    Primary Position
                  </label>
                  <select
                    id="player-pos"
                    value={manualForm.primary_position}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, primary_position: e.target.value })
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-muted/60 px-3 font-mono text-sm text-ink focus:border-accent"
                  >
                    {POSITION_FILTERS.filter((p) => p !== "ALL").map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="player-ovr" className="block text-xs font-medium text-ink">
                    Overall Rating (OVR)
                  </label>
                  <input
                    id="player-ovr"
                    type="number"
                    min={40}
                    max={120}
                    required
                    value={manualForm.overall_rating}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, overall_rating: e.target.value })
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-muted/60 px-3 font-mono text-sm text-ink tabular-nums focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="player-playstyle" className="block text-xs font-medium text-ink">
                  Playstyle
                </label>
                <input
                  id="player-playstyle"
                  type="text"
                  list="efootball-playstyles"
                  required
                  value={manualForm.playstyle}
                  onChange={(e) => setManualForm({ ...manualForm, playstyle: e.target.value })}
                  placeholder="e.g. Anchor Man, Build Up, Goal Poacher"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-muted/60 px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="player-skills" className="block text-xs font-medium text-ink">
                  Player Skills (comma-separated, optional)
                </label>
                <input
                  id="player-skills"
                  type="text"
                  value={manualForm.skillsText}
                  onChange={(e) => setManualForm({ ...manualForm, skillsText: e.target.value })}
                  placeholder="Double Touch, Through Passing, First-time Shot"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-muted/60 px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <label className="flex min-h-[44px] items-center gap-3 rounded-xl border border-line bg-muted/50 px-3.5 py-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={manualForm.is_supersub}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, is_supersub: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#15803D]"
                />
                <span>Tag as Super-sub second-half impact weapon</span>
              </label>

              <div>
                <label htmlFor="player-strengths" className="block text-xs font-medium text-ink">
                  Key Strengths (1 sentence)
                </label>
                <textarea
                  id="player-strengths"
                  rows={2}
                  required
                  value={manualForm.key_strengths}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, key_strengths: e.target.value })
                  }
                  placeholder="Concise summary of tactical strengths on the pitch"
                  className="mt-1.5 w-full rounded-xl border border-line bg-muted/60 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="min-h-[44px] rounded-xl bg-muted px-4 text-sm font-medium text-ink transition-colors hover:bg-muted-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualSaving}
                  className="min-h-[44px] rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
                >
                  {manualSaving ? "Saving..." : "Save Player"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
