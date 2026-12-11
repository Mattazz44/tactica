import { useEffect, useState } from "react";
import { BookOpen, Check, ImagePlus, Pencil, Trash2, X } from "lucide-react";
import { resolveMediaUrl } from "../lib/api";
import { POSITION_FILTERS } from "../lib/formations";
import JerseyBadge, { getLineCategory, LINE_PALETTE } from "./JerseyBadge";

function deriveKeyStats(player) {
  const ovr = Math.max(60, Math.min(105, Number(player.overall_rating || 88)));
  const line = getLineCategory(player.primary_position);
  const style = String(player.playstyle || "").toLowerCase();

  // Deterministic, realistic position-tailored attribute readouts anchored to OVR
  const clamp = (val) => String(Math.max(65, Math.min(99, Math.round(val))));
  if (line === "GK") {
    return [
      ["REF", clamp(ovr + 3)],
      ["RCH", clamp(ovr + 2)],
      ["AWR", clamp(ovr + 1)],
      ["CAT", clamp(ovr - 1)],
    ];
  }
  if (line === "DEF") {
    const isBuildUp = style.includes("build up") || style.includes("offensive");
    return [
      ["DEF", clamp(ovr + 2)],
      ["AER", clamp(ovr + 1)],
      ["PHY", clamp(ovr)],
      ["PAS", clamp(isBuildUp ? ovr - 3 : ovr - 6)],
    ];
  }
  if (line === "MID") {
    const isDefMid =
      player.primary_position === "DMF" || style.includes("anchor") || style.includes("destroyer");
    if (isDefMid) {
      return [
        ["DEF", clamp(ovr + 1)],
        ["PAS", clamp(ovr)],
        ["PHY", clamp(ovr - 1)],
        ["STA", clamp(ovr + 2)],
      ];
    }
    return [
      ["OFF", clamp(ovr)],
      ["DRI", clamp(ovr + 1)],
      ["PAS", clamp(ovr)],
      ["STA", clamp(ovr + 2)],
    ];
  }
  const isWinger = ["LWF", "RWF"].includes(player.primary_position);
  if (isWinger) {
    return [
      ["SPD", clamp(ovr + 3)],
      ["DRI", clamp(ovr + 2)],
      ["ACC", clamp(ovr + 3)],
      ["FIN", clamp(ovr - 2)],
    ];
  }
  return [
    ["SPD", clamp(ovr + 2)],
    ["FIN", clamp(ovr + 1)],
    ["DRI", clamp(ovr)],
    ["OFF", clamp(ovr + 2)],
  ];
}

const FORM_CYCLE = ["A", "B", "C", "D", "E"];

const FORM_BADGE_CLASSES = {
  A: "bg-accent-dark text-white",
  B: "bg-pitch text-accent-dark",
  C: "bg-muted text-ink",
  D: "bg-supersub-bg text-supersub-ink",
  E: "bg-[#FEE2E2] text-[#9F1239]",
};

function getWeeklyCondition(player) {
  const f = String(player.live_form || "").toUpperCase();
  if (FORM_CYCLE.includes(f)) return f;
  return Number(player.overall_rating || 0) >= 91 || player.primary_position === "GK" ? "A" : "B";
}

export default function PlayerCard({
  player,
  staggerIndex = 0,
  onQuickUpdate,
  onUploadAvatar,
  onOpenSkills,
  onDelete,
  isDeleting = false,
  isUpdating = false,
}) {
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [draft, setDraft] = useState({
    name: player.name,
    overall_rating: String(player.overall_rating),
    primary_position: player.primary_position,
    playstyle: player.playstyle,
    image_url: player.image_url || "",
    skillsText: (player.skills || []).filter((s) => s.toLowerCase() !== "super-sub").join(", "),
  });

  useEffect(() => {
    setImageError(false);
  }, [player.image_url]);

  function openQuickEdit() {
    setConfirming(false);
    setEditError("");
    setDraft({
      name: player.name,
      overall_rating: String(player.overall_rating),
      primary_position: player.primary_position,
      playstyle: player.playstyle,
      image_url: player.image_url || "",
      skillsText: (player.skills || []).filter((s) => s.toLowerCase() !== "super-sub").join(", "),
    });
    setEditing(true);
  }

  async function handleSaveQuickEdit(e) {
    e.preventDefault();
    setEditError("");
    const ovr = Number(draft.overall_rating);
    if (!draft.name.trim()) {
      setEditError("Nama pemain wajib diisi.");
      return;
    }
    if (!Number.isInteger(ovr) || ovr < 40 || ovr > 120) {
      setEditError("OVR harus antara 40 dan 120.");
      return;
    }

    const parsedSkills = draft.skillsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (player.is_supersub && !parsedSkills.some((s) => s.toLowerCase() === "super-sub")) {
      parsedSkills.unshift("Super-sub");
    }

    try {
      const updates = {
        name: draft.name.trim(),
        overall_rating: ovr,
        primary_position: draft.primary_position,
        playstyle: draft.playstyle.trim() || "Standard",
        skills: parsedSkills,
      };
      if (draft.image_url.trim() !== (player.image_url || "").trim()) {
        updates.image_url = draft.image_url.trim();
      }
      await onQuickUpdate?.(player.id, updates);
      setEditing(false);
    } catch (err) {
      setEditError(err.message || "Gagal memperbarui data pemain.");
    }
  }

  async function handleToggleSupersub() {
    if (isUpdating) return;
    try {
      await onQuickUpdate?.(player.id, {
        is_supersub: !player.is_supersub,
      });
    } catch {
      // Parent renders notice.
    }
  }

  async function handleCycleLiveForm() {
    if (isUpdating) return;
    const current = getWeeklyCondition(player);
    const next = FORM_CYCLE[(FORM_CYCLE.indexOf(current) + 1) % FORM_CYCLE.length];
    try {
      await onQuickUpdate?.(player.id, { live_form: next });
    } catch {
      // Parent renders notice.
    }
  }

  async function handleAvatarFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onUploadAvatar) return;
    setEditError("");
    setUploadingPhoto(true);
    try {
      await onUploadAvatar(player.id, file);
      setImageError(false);
    } catch (err) {
      setEditError(err.message || "Gagal mengunggah foto pemain.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  const line = getLineCategory(player.primary_position);
  const pal = LINE_PALETTE[line] || LINE_PALETTE.MID;
  const stats = deriveKeyStats(player);
  const condition = getWeeklyCondition(player);
  const resolvedImageUrl = resolveMediaUrl(player.image_url);
  const showPhoto = Boolean(resolvedImageUrl && !imageError);

  if (editing) {
    return (
      <article
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditing(false);
        }}
        className="panel p-4 ring-1 ring-accent"
      >
        <form onSubmit={handleSaveQuickEdit} className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-accent-dark">Edit Cepat Pemain</span>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Batal edit cepat"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-muted hover:bg-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {editError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {editError}
            </p>
          )}

          <div>
            <label htmlFor={`edit-name-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
              Nama Pemain
            </label>
            <input
              id={`edit-name-${player.id}`}
              type="text"
              required
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 text-sm font-medium text-ink focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor={`edit-pos-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
                Posisi
              </label>
              <select
                id={`edit-pos-${player.id}`}
                value={draft.primary_position}
                onChange={(e) => setDraft({ ...draft, primary_position: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-2.5 font-mono text-xs text-ink focus:border-accent"
              >
                {POSITION_FILTERS.filter((p) => p !== "ALL").map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`edit-ovr-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
                OVR
              </label>
              <input
                id={`edit-ovr-${player.id}`}
                type="number"
                min={40}
                max={120}
                required
                value={draft.overall_rating}
                onChange={(e) => setDraft({ ...draft, overall_rating: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-2.5 font-mono text-sm text-ink tabular-nums focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`edit-style-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
              Playstyle
            </label>
            <input
              id={`edit-style-${player.id}`}
              type="text"
              list="efootball-playstyles"
              value={draft.playstyle}
              onChange={(e) => setDraft({ ...draft, playstyle: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 text-xs text-ink focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor={`edit-skills-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
              Skills (pisahkan koma)
            </label>
            <input
              id={`edit-skills-${player.id}`}
              type="text"
              value={draft.skillsText}
              placeholder="Double Touch, Through Passing"
              onChange={(e) => setDraft({ ...draft, skillsText: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent"
            />
          </div>

          {onUploadAvatar && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2">
              <span className="text-[11px] font-medium text-ink-muted">Foto Potret</span>
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-muted">
                <ImagePlus className="h-3.5 w-3.5 text-accent-dark" aria-hidden="true" />
                <span>{uploadingPhoto ? "Mengunggah..." : "Ganti Foto"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadingPhoto || isUpdating}
                  onChange={handleAvatarFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-[44px] rounded-full border border-line bg-surface px-4 text-xs font-medium text-ink hover:bg-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isUpdating}
              className="min-h-[44px] rounded-full bg-ink px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {isUpdating ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </article>
    );
  }

  return (
    <article
      style={{ "--stagger-delay": `${Math.min(staggerIndex * 24, 192)}ms` }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && confirming) setConfirming(false);
      }}
      className="animate-card-in flex flex-col justify-between rounded-[14px] border border-line bg-surface p-4 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-line-strong"
    >
      {/* Top Row: Jersey Badge (or Portrait) + Name/Position/Playstyle + OVR & Green Condition A/B */}
      <div className="flex items-center gap-2.5">
        {showPhoto ? (
          <div
            className={`relative h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 ${pal.ring} ${pal.bg}`}
          >
            <img
              src={resolvedImageUrl}
              alt={`Potret ${player.name}`}
              width={44}
              height={44}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover object-top"
            />
          </div>
        ) : (
          <JerseyBadge name={player.name} position={player.primary_position} size="md" />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold leading-none ${pal.tagBg} ${pal.tagText}`}
            >
              {player.primary_position}
            </span>
            <h3
              className="truncate text-[14px] font-semibold tracking-tight text-ink"
              title={player.name}
            >
              {player.name}
            </h3>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] font-medium text-accent-dark" title={player.playstyle}>
            {player.playstyle}
          </p>
        </div>

        {/* Right: Overall Rating + 1-Click Live Update Form Cycler (A/B/C/D/E) */}
        <button
          type="button"
          disabled={isUpdating}
          onClick={handleCycleLiveForm}
          title={`Live Form ${condition} (klik untuk ganti A-E)`}
          aria-label={`Ubah kondisi mingguan ${player.name}, saat ini ${condition}`}
          className="press-tactile -mr-1.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-end gap-1.5 rounded-xl px-1.5 hover:bg-canvas"
        >
          <span className="font-mono text-[18px] font-bold tracking-tight text-ink tabular-nums">
            {player.overall_rating}
          </span>
          <span
            key={condition}
            className={`animate-badge-pop inline-flex h-[22px] w-[22px] items-center justify-center rounded-md font-mono text-[11px] font-bold ${
              FORM_BADGE_CLASSES[condition] || FORM_BADGE_CLASSES.B
            }`}
          >
            {condition}
          </span>
        </button>
      </div>

      {/* Middle: Clean 2x2 Key Attribute Stats Grid (replaces long prose!) */}
      <div className="mt-3.5 grid grid-cols-2 gap-2">
        {stats.map(([statKey, statVal]) => (
          <div
            key={statKey}
            className="flex items-center justify-between rounded-lg border border-muted bg-canvas px-2.5 py-1.5"
          >
            <span className="text-[11px] font-semibold text-ink-muted">{statKey}</span>
            <span
              className={`font-mono text-[13px] font-bold tabular-nums ${
                Number(statVal) >= 92 ? "text-accent-dark" : "text-ink"
              }`}
            >
              {statVal}
            </span>
          </div>
        ))}
      </div>

      {/* Bottom Footer: Super-sub 1-Click Toggle + Edit / Delete Icons */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-muted pt-2">
        <button
          type="button"
          disabled={isUpdating}
          aria-pressed={Boolean(player.is_supersub)}
          onClick={handleToggleSupersub}
          className={`press-tactile inline-flex min-h-[44px] items-center rounded-full px-3 text-[11.5px] font-semibold ${
            player.is_supersub
              ? "bg-supersub-bg text-supersub-ink"
              : "text-ink-muted hover:bg-canvas hover:text-ink"
          }`}
        >
          {player.is_supersub ? "Super-sub" : "Starting XI"}
        </button>

        {confirming ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => onDelete(player.id)}
              aria-label={`Confirm remove ${player.name}`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isDeleting ? "..." : "Hapus"}</span>
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setConfirming(false)}
              aria-label={`Cancel removing ${player.name}`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-muted text-ink-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="-mr-1.5 flex items-center">
            <button
              type="button"
              onClick={() => onOpenSkills?.(player)}
              aria-label={`Skill Advisor untuk ${player.name}`}
              title="Skill Advisor & Live Form"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-pitch hover:text-accent-dark"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={openQuickEdit}
              aria-label={`Quick edit ${player.name}`}
              title="Edit cepat"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label={`Delete ${player.name} from squad`}
              title="Hapus pemain"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
