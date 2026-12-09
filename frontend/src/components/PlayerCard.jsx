import { useEffect, useState } from "react";
import { Check, Pencil, Trash2, User, X, Zap } from "lucide-react";
import { POSITION_FILTERS } from "../lib/formations";

function getPositionBadgeClass(pos) {
  if (pos === "GK") {
    // Kiper (Goalkeeper)
    return "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300";
  }
  if (["CB", "LB", "RB"].includes(pos)) {
    // Bek (Defenders)
    return "border-sky-500/35 bg-sky-500/15 text-sky-800 dark:text-sky-300";
  }
  if (["DMF", "CMF", "AMF"].includes(pos)) {
    // Gelandang (Midfielders)
    return "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300";
  }
  // Penyerang (Forwards: CF, LWF, RWF)
  return "border-rose-500/35 bg-rose-500/15 text-rose-800 dark:text-rose-300";
}

export default function PlayerCard({
  player,
  onQuickUpdate,
  onDelete,
  isDeleting = false,
  isUpdating = false,
}) {
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");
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
      setEditError("Player name is required.");
      return;
    }
    if (!Number.isInteger(ovr) || ovr < 40 || ovr > 120) {
      setEditError("OVR must be between 40 and 120.");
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
      // Only send image_url when manually edited so name edits trigger auto re-fetch.
      if (draft.image_url.trim() !== (player.image_url || "").trim()) {
        updates.image_url = draft.image_url.trim();
      }
      await onQuickUpdate?.(player.id, updates);
      setEditing(false);
    } catch (err) {
      setEditError(err.message || "Could not update player.");
    }
  }

  async function handleToggleSupersub() {
    if (isUpdating) return;
    try {
      await onQuickUpdate?.(player.id, {
        is_supersub: !player.is_supersub,
      });
    } catch {
      // Parent displays notice on failure.
    }
  }

  const displaySkills = (player.skills || []).filter(
    (s) => s.toLowerCase() !== "super-sub"
  );
  const showPhoto = Boolean(player.image_url && player.image_url.trim() && !imageError);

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
            <span className="text-xs font-semibold text-accent">Quick Edit Player</span>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Cancel quick edit"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-muted hover:bg-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {editError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-300">
              {editError}
            </p>
          )}

          <div>
            <label htmlFor={`edit-name-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
              Name (accents supported)
            </label>
            <input
              id={`edit-name-${player.id}`}
              type="text"
              required
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-muted px-3 text-sm font-medium text-ink focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor={`edit-pos-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
                Position
              </label>
              <select
                id={`edit-pos-${player.id}`}
                value={draft.primary_position}
                onChange={(e) => setDraft({ ...draft, primary_position: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-muted px-2.5 font-mono text-xs text-ink focus:border-accent"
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
                className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-muted px-2.5 font-mono text-sm text-ink tabular-nums focus:border-accent"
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
              className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-muted px-3 text-xs text-ink focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor={`edit-skills-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
              Skills (comma-separated)
            </label>
            <input
              id={`edit-skills-${player.id}`}
              type="text"
              value={draft.skillsText}
              placeholder="Double Touch, Through Passing"
              onChange={(e) => setDraft({ ...draft, skillsText: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-muted px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor={`edit-img-${player.id}`} className="block text-[11px] font-medium text-ink-muted">
              Portrait URL (optional)
            </label>
            <input
              id={`edit-img-${player.id}`}
              type="url"
              value={draft.image_url}
              placeholder="https://..."
              onChange={(e) => setDraft({ ...draft, image_url: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-muted px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-[44px] rounded-xl bg-muted px-3.5 text-xs font-medium text-ink hover:bg-muted-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUpdating}
              className="min-h-[44px] rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
            >
              {isUpdating ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </article>
    );
  }

  return (
    <article
      onKeyDown={(e) => {
        if (e.key === "Escape" && confirming) setConfirming(false);
      }}
      className="panel flex flex-col justify-between p-4 transition-colors duration-150 hover:border-line-strong"
    >
      {/* Top Horizontal Row: Portrait Left + Tactical Info Center + Actions Right */}
      <div className="flex items-start gap-3.5">
        {/* Fixed Proportional Portrait Frame with Top-Left OVR Badge */}
        <div className="relative h-20 w-16 shrink-0 rounded-lg overflow-hidden border border-line bg-muted">
          {showPhoto ? (
            <img
              src={player.image_url}
              alt={`Potret ${player.name}`}
              width={64}
              height={80}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center bg-muted text-ink-muted"
            >
              <User className="h-7 w-7 opacity-75" />
            </div>
          )}

          <span
            aria-label={`Overall rating ${player.overall_rating}`}
            className="absolute left-1 top-1 rounded bg-zinc-950/90 px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-emerald-400 ring-1 ring-white/15 tabular-nums"
          >
            {player.overall_rating}
          </span>
        </div>

        {/* Center Info Column */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${getPositionBadgeClass(
                player.primary_position
              )}`}
            >
              {player.primary_position}
            </span>
            <h3
              className="truncate text-[15px] font-semibold tracking-tight text-ink"
              title={player.name}
            >
              {player.name}
            </h3>
          </div>

          <p className="mt-1 truncate text-xs font-medium text-accent" title={player.playstyle}>
            {player.playstyle}
          </p>

          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
            {player.key_strengths}
          </p>
        </div>

        {/* Right Actions Column (Quick Edit & Delete) */}
        <div className="-mr-1 -mt-1 shrink-0">
          {confirming ? (
            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => onDelete(player.id)}
                aria-label={`Confirm remove ${player.name}`}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isDeleting ? "..." : "Remove"}</span>
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirming(false)}
                aria-label={`Cancel removing ${player.name}`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-muted text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => setConfirming(true)}
                aria-label={`Delete ${player.name} from squad`}
                title="Remove player"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/60 dark:hover:text-red-300"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={openQuickEdit}
                aria-label={`Quick edit ${player.name}`}
                title="Quick Edit"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-muted hover:text-ink"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Compact Footer: Skill Pills + 1-Click Super-sub Toggle */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          {displaySkills.length > 0 ? (
            displaySkills.slice(0, 3).map((skill) => (
              <span
                key={skill}
                className="truncate rounded-md border border-line bg-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted"
              >
                {skill}
              </span>
            ))
          ) : (
            <span className="text-[11px] text-ink-muted">No extra skills tagged</span>
          )}
        </div>

        <button
          type="button"
          disabled={isUpdating}
          aria-pressed={Boolean(player.is_supersub)}
          onClick={handleToggleSupersub}
          className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
            player.is_supersub
              ? "border-accent-line bg-accent-soft text-accent"
              : "border-line bg-muted text-ink-muted hover:bg-muted-hover hover:text-ink"
          }`}
        >
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{player.is_supersub ? "Super-sub Active" : "Tag as Super-sub"}</span>
        </button>
      </div>
    </article>
  );
}
