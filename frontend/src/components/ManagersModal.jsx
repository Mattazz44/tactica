import { useEffect, useState } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";

const PLAYSTYLE_KEYS = [
  "Long Ball Counter",
  "Quick Counter",
  "Possession Game",
  "Out Wide",
  "Long Ball",
];

const MANAGER_PRESETS = [
  {
    name: "D. Deschamps",
    booster_stat: "+1 Speed",
    playstyle_proficiencies: {
      "Long Ball Counter": 88,
      "Quick Counter": 74,
      "Possession Game": 68,
      "Out Wide": 75,
      "Long Ball": 72,
    },
  },
  {
    name: "Xabi Alonso",
    booster_stat: "+1 Acceleration",
    playstyle_proficiencies: {
      "Long Ball Counter": 70,
      "Quick Counter": 88,
      "Possession Game": 85,
      "Out Wide": 72,
      "Long Ball": 62,
    },
  },
  {
    name: "L. Roman",
    booster_stat: "+1 Low Pass",
    playstyle_proficiencies: {
      "Long Ball Counter": 65,
      "Quick Counter": 75,
      "Possession Game": 88,
      "Out Wide": 74,
      "Long Ball": 58,
    },
  },
  {
    name: "G. Southgate",
    booster_stat: "+1 Stamina",
    playstyle_proficiencies: {
      "Long Ball Counter": 87,
      "Quick Counter": 87,
      "Possession Game": 68,
      "Out Wide": 72,
      "Long Ball": 66,
    },
  },
];

const INITIAL_DRAFT = {
  name: "",
  booster_stat: "+1 Speed",
  playstyle_proficiencies: {
    "Long Ball Counter": 88,
    "Quick Counter": 75,
    "Possession Game": 70,
    "Out Wide": 72,
    "Long Ball": 65,
  },
};

export default function ManagersModal({
  open,
  managers = [],
  onClose,
  onSaveManager,
  onActivateManager,
  onDeleteManager,
}) {
  const [draft, setDraft] = useState(INITIAL_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!draft.name.trim()) {
      setError("Masukkan nama manager.");
      return;
    }
    setSaving(true);
    try {
      await onSaveManager?.({
        name: draft.name.trim(),
        booster_stat: draft.booster_stat.trim() || "+1 Speed",
        playstyle_proficiencies: draft.playstyle_proficiencies,
        is_active: true,
      });
      setDraft(INITIAL_DRAFT);
    } catch (err) {
      setError(err.message || "Gagal menyimpan manager.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="managers-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="panel max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-6 shadow-popover">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="managers-modal-title" className="text-base font-bold text-ink">
              My Managers &amp; Proficiency Booster
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Pilih pelatih aktif agar rekomendasi Team Playstyle &amp; boost Collective Strength di Pitch sesuai pelatih Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog My Managers"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Saved Managers List */}
        {managers.length > 0 && (
          <section className="mt-4 space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              PELATIH TERSIMPAN ({managers.length})
            </h3>
            <ul className="divide-y divide-muted rounded-xl border border-line bg-surface">
              {managers.map((mgr) => {
                const topEntry = Object.entries(mgr.playstyle_proficiencies || {}).sort(
                  (a, b) => b[1] - a[1]
                )[0];
                return (
                  <li
                    key={mgr.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{mgr.name}</span>
                        <span className="rounded-full bg-pitch px-2.5 py-0.5 font-mono text-[11px] font-semibold text-accent-dark">
                          {mgr.booster_stat}
                        </span>
                        {topEntry && (
                          <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 font-mono text-[11px] text-ink-muted">
                            {topEntry[0]} {topEntry[1]}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {mgr.is_active ? (
                        <span className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-accent-dark px-3.5 text-xs font-semibold text-white">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Aktif</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onActivateManager?.(mgr.id)}
                          className="inline-flex min-h-[44px] items-center rounded-full border border-line bg-canvas px-3.5 text-xs font-semibold text-ink hover:bg-muted"
                        >
                          Pakai
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Hapus manager ${mgr.name}`}
                        onClick={() => onDeleteManager?.(mgr.id)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Quick Presets */}
        <section className="mt-5 space-y-2 border-t border-line pt-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            PRESET CEPAT MANAGER POPULER
          </h3>
          <div className="flex flex-wrap gap-2">
            {MANAGER_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => setDraft({ ...preset })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 text-xs font-medium text-ink transition-colors hover:bg-muted"
              >
                <Plus className="h-3.5 w-3.5 text-accent-dark" aria-hidden="true" />
                <span>{preset.name}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Add / Update Manager Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-900">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="mgr-name" className="block text-xs font-medium text-ink">
                Nama Pelatih
              </label>
              <input
                id="mgr-name"
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="contoh: D. Deschamps"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
              />
            </div>

            <div>
              <label htmlFor="mgr-booster" className="block text-xs font-medium text-ink">
                Manager Booster
              </label>
              <input
                id="mgr-booster"
                type="text"
                value={draft.booster_stat}
                onChange={(e) => setDraft({ ...draft, booster_stat: e.target.value })}
                placeholder="contoh: +1 Speed, +1 Defending"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-ink">Team Playstyle Proficiency (1-99)</p>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {PLAYSTYLE_KEYS.map((key) => (
                <div key={key} className="rounded-xl border border-line bg-canvas p-2.5">
                  <label htmlFor={`prof-${key}`} className="block truncate text-[11px] font-medium text-ink-muted" title={key}>
                    {key === "Long Ball Counter"
                      ? "LBC"
                      : key === "Quick Counter"
                        ? "QC"
                        : key === "Possession Game"
                          ? "Poss."
                          : key}
                  </label>
                  <input
                    id={`prof-${key}`}
                    type="number"
                    min={1}
                    max={99}
                    value={draft.playstyle_proficiencies[key] ?? 70}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        playstyle_proficiencies: {
                          ...draft.playstyle_proficiencies,
                          [key]: Number(e.target.value || 70),
                        },
                      })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-line bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums focus:border-accent"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full border border-line bg-surface px-4 text-xs font-medium text-ink hover:bg-muted"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-full bg-ink px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan & Aktifkan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
