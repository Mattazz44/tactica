import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Camera, Plus, RefreshCw, Search, ShieldCheck, Upload, X } from "lucide-react";
import {
  deleteSquadPlayer,
  fetchSquad,
  quickUpdatePlayer,
  refreshSquadImages,
  uploadPlayerAvatar,
  uploadSquadScreenshots,
  upsertManualPlayer,
} from "../lib/api";
import { COMMON_PLAYSTYLES, POSITION_FILTERS } from "../lib/formations";
import { getLineCategory } from "./JerseyBadge";
import LiveCaptureModal from "./LiveCaptureModal";
import ManagersModal from "./ManagersModal";
import PlayerCard from "./PlayerCard";
import PlayerSkillAdvisorModal from "./PlayerSkillAdvisorModal";
import UploadDropzone from "./UploadDropzone";

const LINE_FILTERS = [
  { id: "ALL", label: "Semua" },
  { id: "GK", label: "GK" },
  { id: "DEF", label: "DEF" },
  { id: "MID", label: "MID" },
  { id: "FWD", label: "FWD" },
];

const INITIAL_FORM = {
  name: "",
  overall_rating: "91",
  primary_position: "CF",
  playstyle: "Goal Poacher",
  skillsText: "",
  live_form: "B",
  is_supersub: false,
  key_strengths: "",
};

export default function SquadView({
  onSquadCountChange,
  onSquadLoaded,
  onRegisterPrimaryAction,
  onAddNotification,
  managers = [],
  activeManager = null,
  onSaveManager,
  onActivateManager,
  onDeleteManager,
}) {
  const [allPlayers, setAllPlayers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [supersubCount, setSupersubCount] = useState(0);
  const [activeLine, setActiveLine] = useState("ALL");
  const [supersubOnly, setSupersubOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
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
  const [advisorPlayerId, setAdvisorPlayerId] = useState(null);
  const [managersModalOpen, setManagersModalOpen] = useState(false);

  const advisorPlayer = useMemo(
    () => allPlayers.find((p) => p.id === advisorPlayerId) || null,
    [allPlayers, advisorPlayerId]
  );

  async function loadSquad() {
    setLoading(true);
    setError("");
    try {
      const data = await fetchSquad();
      const list = data.players || [];
      setAllPlayers(list);
      setTotalCount(data.total || list.length);
      setSupersubCount(data.supersub_count || 0);
      onSquadCountChange?.(data.total || list.length);
      onSquadLoaded?.(list);
    } catch (err) {
      setError(err.message || "Tidak dapat memuat database skuad dari backend.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSquad();
  }, []);

  // Register SINGLE Primary CTA in bottom-right navbar (no duplicate button in header!)
  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: "+ Upload Screenshot Skuad",
      disabled: false,
      onClick: () => setUploadModalOpen(true),
    });
  }, [onRegisterPrimaryAction]);

  useEffect(() => {
    if (!manualOpen && !uploadModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setManualOpen(false);
        setUploadModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [manualOpen, uploadModalOpen]);

  const lineCounts = useMemo(() => {
    const counts = { ALL: allPlayers.length, GK: 0, DEF: 0, MID: 0, FWD: 0 };
    for (const p of allPlayers) {
      const cat = getLineCategory(p.primary_position);
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [allPlayers]);

  const visiblePlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPlayers.filter((p) => {
      if (activeLine !== "ALL" && getLineCategory(p.primary_position) !== activeLine) return false;
      if (supersubOnly && !p.is_supersub) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.playstyle.toLowerCase().includes(q) &&
        !p.primary_position.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allPlayers, activeLine, supersubOnly, searchQuery]);

  async function handleExtractScreenshots() {
    if (uploadFiles.length === 0 || uploading) return;
    setUploading(true);
    setUploadNotice(null);
    try {
      const res = await uploadSquadScreenshots(uploadFiles);
      setUploadFiles([]);
      setUploadModalOpen(false);
      const msg = `${res.extracted_players.length} pemain berhasil diekstrak ke My Squad`;
      const baseSummary = `${msg} (${res.created_count} baru, ${res.updated_count} diperbarui). Total skuad: ${res.squad_total}.`;
      if (res.no_name_warning) {
        const checkHint =
          res.uncertain_players && res.uncertain_players.length > 0
            ? ` Cek cepat dengan ikon pensil untuk: ${res.uncertain_players.join(", ")}.`
            : " Layar Game Plan tidak menampilkan teks nama, jadi cek cepat bila ada kartu POTW/langka yang perlu dikoreksi.";
        setUploadNotice({
          type: "warning",
          text: `${baseSummary} Dipindai lewat visual wajah/logo klub.${checkHint} Untuk akurasi OCR 99%, gunakan screenshot Tim Saya -> Pemain.`,
        });
      } else {
        setUploadNotice({
          type: "success",
          text: baseSummary,
        });
      }
      onAddNotification?.(msg);
      await loadSquad();
    } catch (err) {
      setUploadNotice({
        type: "error",
        text: err.message || "Gagal mengekstrak pemain dari screenshot.",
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
      let res = await refreshSquadImages();
      const hasUncachedExternal = allPlayers.some(
        (p) => p.image_url && /^https?:\/\//i.test(p.image_url)
      );
      if (res.checked_count === 0 && hasUncachedExternal) {
        res = await refreshSquadImages({ force: true });
      }
      const msg =
        res.checked_count === 0
          ? "Seluruh pemain sudah memiliki potret tersimpan lokal."
          : `${res.updated_count} dari ${res.checked_count} foto pemain diperbarui & disimpan lokal.`;
      setUploadNotice({ type: "success", text: msg });
      await loadSquad();
    } catch (err) {
      setUploadNotice({
        type: "error",
        text: err.message || "Gagal memperbarui foto pemain.",
      });
    } finally {
      setRefreshingPhotos(false);
    }
  }

  async function handleUploadAvatar(playerId, file) {
    setUpdatingId(playerId);
    try {
      const updated = await uploadPlayerAvatar(playerId, file);
      setAllPlayers((prev) => prev.map((p) => (p.id === playerId ? updated : p)));
      setUploadNotice({ type: "success", text: `Foto potret ${updated.name} berhasil disimpan.` });
      await loadSquad();
    } catch (err) {
      setUploadNotice({ type: "error", text: err.message || "Gagal mengunggah foto pemain." });
      throw err;
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleQuickUpdate(playerId, updates) {
    setUpdatingId(playerId);
    try {
      const updated = await quickUpdatePlayer(playerId, updates);
      setAllPlayers((prev) => prev.map((p) => (p.id === playerId ? updated : p)));
      await loadSquad();
    } catch (err) {
      setUploadNotice({ type: "error", text: err.message || "Gagal memperbarui pemain." });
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
        text: `${res.deleted_name} dihapus. Sisa skuad: ${res.remaining_total} pemain.`,
      });
      await loadSquad();
    } catch (err) {
      setUploadNotice({ type: "error", text: err.message || "Gagal menghapus pemain." });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    setManualError("");

    const parsedRating = Number(manualForm.overall_rating);
    if (!manualForm.name.trim()) {
      setManualError("Masukkan nama pemain.");
      return;
    }
    if (!Number.isInteger(parsedRating) || parsedRating < 40 || parsedRating > 120) {
      setManualError("OVR harus angka antara 40 hingga 120.");
      return;
    }
    if (!manualForm.playstyle.trim() || !manualForm.key_strengths.trim()) {
      setManualError("Lengkapi playstyle dan ringkasan kekuatan pemain.");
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
        live_form: manualForm.live_form,
        is_supersub: manualForm.is_supersub,
        key_strengths: manualForm.key_strengths.trim(),
      });
      setManualOpen(false);
      setManualForm(INITIAL_FORM);
      setUploadNotice({
        type: "success",
        text: `${saved.name} (${saved.primary_position}, OVR ${saved.overall_rating}) tersimpan di skuad.`,
      });
      onAddNotification?.(`${saved.name} ditambahkan ke My Squad`);
      await loadSquad();
    } catch (err) {
      setManualError(err.message || "Gagal menyimpan pemain.");
    } finally {
      setManualSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <datalist id="efootball-playstyles">
        {COMMON_PLAYSTYLES.map((style) => (
          <option key={style} value={style} />
        ))}
      </datalist>

      {/* Header matching 02_My_Squad (ZERO duplicate black CTA here; search bar cleanly on right) */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-ink">My Squad</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {totalCount} pemain tersimpan · Atribut kunci &amp; Live Update Condition aktif.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <label htmlFor="squad-search-input" className="sr-only">
            Cari nama pemain atau playstyle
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
            placeholder="Cari nama atau playstyle..."
            className="min-h-[44px] w-full rounded-full border border-line bg-surface pl-10 pr-4 text-[13px] text-ink placeholder:text-ink-muted focus:border-accent"
          />
        </div>
      </header>

      {/* Filter Row: Line Pills (Semua, GK, DEF, MID, FWD) + Secondary Utilities */}
      <section aria-label="Filter posisi skuad" className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter lini posisi"
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 md:flex-wrap"
        >
          {LINE_FILTERS.map((line) => {
            const isSelected = activeLine === line.id;
            return (
              <button
                key={line.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveLine(line.id)}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] transition-all duration-200 ease-out hover:-translate-y-0.5 ${
                  isSelected
                    ? "bg-ink font-semibold text-white"
                    : "border border-line bg-surface font-medium text-ink hover:bg-muted"
                }`}
              >
                <span>{line.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isSelected ? "text-[#94A3B8]" : "text-ink-muted"
                  }`}
                >
                  {lineCounts[line.id] || 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setManagersModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-muted"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-accent-dark" aria-hidden="true" />
            <span>{activeManager ? `Manager: ${activeManager.name}` : "Managers"}</span>
          </button>

          <button
            type="button"
            disabled={refreshingPhotos || totalCount === 0}
            onClick={handleRefreshPhotos}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-muted disabled:translate-y-0 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-accent-dark ${refreshingPhotos ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{refreshingPhotos ? "Menyegarkan..." : "Refresh Photos"}</span>
          </button>

          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-muted"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tambah Manual</span>
          </button>

          <button
            type="button"
            aria-pressed={supersubOnly}
            onClick={() => setSupersubOnly((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 text-xs font-semibold transition-colors ${
              supersubOnly
                ? "bg-ink text-white"
                : "bg-supersub-bg text-supersub-ink hover:opacity-90"
            }`}
          >
            Super-sub ({supersubCount})
          </button>
        </div>
      </section>

      {uploadNotice && (
        <div
          role={uploadNotice.type === "error" ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            uploadNotice.type === "error"
              ? "border-red-200 bg-red-50 text-red-900"
              : uploadNotice.type === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-950"
                : "border-accent-line bg-pitch text-ink"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {uploadNotice.type === "error" && (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{uploadNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            aria-label="Tutup pesan"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Responsive 2x4 Grid matching 02_My_Squad */}
      {loading ? (
        <div role="status" aria-live="polite" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="panel h-[212px] p-4" />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="panel flex flex-col items-start justify-between gap-4 border-red-200 bg-red-50 p-6 text-sm text-red-900 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Backend Tactica tidak terjangkau</p>
              <p className="mt-0.5 text-xs">{error}. Pastikan server FastAPI berjalan di port 8000.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadSquad}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-ink px-4 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : totalCount === 0 ? (
        <div className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-ink">Belum ada pemain di database lokal</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-ink-muted">
              Tekan tombol <strong>+ Upload Screenshot Skuad</strong> di pojok kanan bawah untuk memindai
              daftar pemain My Team eFootball otomatis, atau tambahkan pemain secara manual.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-muted"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Manual</span>
          </button>
        </div>
      ) : visiblePlayers.length === 0 ? (
        <div className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-ink">Tidak ada pemain yang cocok dengan filter</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Ubah filter lini posisi atau kata pencarian untuk melihat seluruh {totalCount} pemain.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveLine("ALL");
              setSupersubOnly(false);
              setSearchQuery("");
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-muted"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div
          key={`${activeLine}-${supersubOnly}`}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {visiblePlayers.map((player, idx) => (
            <PlayerCard
              key={player.id}
              player={player}
              staggerIndex={idx}
              onQuickUpdate={handleQuickUpdate}
              onUploadAvatar={handleUploadAvatar}
              onOpenSkills={(p) => setAdvisorPlayerId(p.id)}
              onDelete={handleDelete}
              isDeleting={deletingId === player.id}
              isUpdating={updatingId === player.id}
            />
          ))}
        </div>
      )}

      {/* Upload Screenshot Modal triggered by the SINGLE primary CTA in bottom-right navbar */}
      {uploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-squad-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !uploading) setUploadModalOpen(false);
          }}
        >
          <div className="panel max-h-[90dvh] w-full max-w-xl overflow-y-auto p-6 shadow-popover">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="upload-squad-modal-title" className="text-base font-bold text-ink">
                  Upload Screenshot My Team
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Unggah 1 sampai 10 screenshot skuad eFootball atau ambil langsung via kamera tablet/PC.
                </p>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={() => setUploadModalOpen(false)}
                aria-label="Tutup dialog upload"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
              <strong className="font-semibold text-ink">Tip Akurasi 99%:</strong> Ambil screenshot dari menu{" "}
              <strong className="font-semibold text-ink">Tim Saya &rarr; Pemain</strong> (ada teks nama tertulis).
              Screenshot <strong className="font-semibold text-ink">Taktik Permainan (Game Plan)</strong> tetap
              didukung lewat zoom logo klub &amp; wajah, lalu gunakan ikon pensil jika 1-2 pemain perlu dikoreksi.
            </div>

            <div className="mt-3">
              <UploadDropzone
                label="Screenshot My Team / Daftar Pemain"
                helperText="Format PNG, JPG, atau WebP. Nama pemain yang sama akan diperbarui otomatis tanpa duplikat."
                buttonLabel="Pilih Screenshot"
                files={uploadFiles}
                onFilesChange={setUploadFiles}
                maxFiles={10}
                disabled={uploading}
                scanning={uploading}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={uploading}
                onClick={() => setLiveCaptureOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-muted disabled:opacity-50"
              >
                <Camera className="h-4 w-4 text-accent-dark" aria-hidden="true" />
                <span>Live Capture Kamera / Layar</span>
              </button>

              <button
                type="button"
                disabled={uploading || uploadFiles.length === 0}
                onClick={handleExtractScreenshots}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-ink px-5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{uploading ? "Mengekstrak pemain..." : "Ekstrak ke My Squad"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Capture Modal */}
      <LiveCaptureModal
        open={liveCaptureOpen}
        onClose={() => setLiveCaptureOpen(false)}
        onCaptureFiles={(incoming) => {
          setUploadFiles((prev) => [...prev, ...incoming].slice(0, 10));
          setUploadModalOpen(true);
        }}
        targetLabel="My Squad Screenshots"
      />

      {/* Manual Player Upsert Modal */}
      {manualOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-player-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setManualOpen(false);
          }}
        >
          <div className="panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-6 shadow-popover">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="add-player-title" className="text-base font-bold text-ink">
                  Tambah atau Perbarui Pemain
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Memasukkan nama pemain yang sudah ada akan memperbarui datanya tanpa duplikat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Tutup dialog tambah pemain"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="mt-4 space-y-3.5">
              {manualError && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                  {manualError}
                </div>
              )}

              <div>
                <label htmlFor="player-name" className="block text-xs font-medium text-ink">
                  Nama Pemain
                </label>
                <input
                  id="player-name"
                  type="text"
                  required
                  value={manualForm.name}
                  onChange={(e) => setManualForm({ ...manualForm, name: e.target.value })}
                  placeholder="contoh: K. Mbappé, Rodri"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="player-pos" className="block text-xs font-medium text-ink">
                    Posisi Utama
                  </label>
                  <select
                    id="player-pos"
                    value={manualForm.primary_position}
                    onChange={(e) => setManualForm({ ...manualForm, primary_position: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 font-mono text-sm text-ink focus:border-accent"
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
                    OVR
                  </label>
                  <input
                    id="player-ovr"
                    type="number"
                    min={40}
                    max={120}
                    required
                    value={manualForm.overall_rating}
                    onChange={(e) => setManualForm({ ...manualForm, overall_rating: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 font-mono text-sm text-ink tabular-nums focus:border-accent"
                  />
                </div>

                <div>
                  <label htmlFor="player-form" className="block text-xs font-medium text-ink">
                    Live Form
                  </label>
                  <select
                    id="player-form"
                    value={manualForm.live_form}
                    onChange={(e) => setManualForm({ ...manualForm, live_form: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 font-mono text-sm font-bold text-ink focus:border-accent"
                  >
                    {["A", "B", "C", "D", "E"].map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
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
                  placeholder="contoh: Anchor Man, Build Up, Goal Poacher"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="player-skills" className="block text-xs font-medium text-ink">
                  Skills (opsional, pisahkan koma)
                </label>
                <input
                  id="player-skills"
                  type="text"
                  value={manualForm.skillsText}
                  onChange={(e) => setManualForm({ ...manualForm, skillsText: e.target.value })}
                  placeholder="Double Touch, Through Passing"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <label className="flex min-h-[44px] items-center gap-3 rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={manualForm.is_supersub}
                  onChange={(e) => setManualForm({ ...manualForm, is_supersub: e.target.checked })}
                  className="h-4 w-4 accent-[#10B981]"
                />
                <span>Tandai sebagai Super-sub babak kedua</span>
              </label>

              <div>
                <label htmlFor="player-strengths" className="block text-xs font-medium text-ink">
                  Ringkasan Kelebihan (1 kalimat)
                </label>
                <textarea
                  id="player-strengths"
                  rows={2}
                  required
                  value={manualForm.key_strengths}
                  onChange={(e) => setManualForm({ ...manualForm, key_strengths: e.target.value })}
                  placeholder="Akselerasi tajam menembus garis pertahanan tinggi."
                  className="mt-1 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="min-h-[44px] rounded-full border border-line bg-surface px-5 text-sm font-medium text-ink hover:bg-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={manualSaving}
                  className="min-h-[44px] rounded-full bg-ink px-5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {manualSaving ? "Menyimpan..." : "Simpan Pemain"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Player Skill & Live Form Advisor Modal */}
      <PlayerSkillAdvisorModal
        player={advisorPlayer}
        onClose={() => setAdvisorPlayerId(null)}
        onQuickUpdate={handleQuickUpdate}
        isUpdating={Boolean(advisorPlayer && updatingId === advisorPlayer.id)}
      />

      {/* My Managers & Proficiency Booster Modal */}
      <ManagersModal
        open={managersModalOpen}
        managers={managers}
        onClose={() => setManagersModalOpen(false)}
        onSaveManager={onSaveManager}
        onActivateManager={onActivateManager}
        onDeleteManager={onDeleteManager}
      />
    </div>
  );
}
