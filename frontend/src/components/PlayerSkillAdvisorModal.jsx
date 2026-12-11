import { useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { getRecommendedSkills } from "../lib/formations";
import JerseyBadge from "./JerseyBadge";

const FORM_GRADES = [
  { grade: "A", label: "A · Top", activeClass: "bg-accent-dark text-white border-accent-dark" },
  { grade: "B", label: "B · Baik", activeClass: "bg-pitch text-accent-dark border-accent/50" },
  { grade: "C", label: "C · Stabil", activeClass: "bg-muted text-ink border-line-strong" },
  { grade: "D", label: "D · Turun", activeClass: "bg-supersub-bg text-supersub-ink border-amber-300" },
  { grade: "E", label: "E · Hindari", activeClass: "bg-[#FEE2E2] text-[#9F1239] border-red-200" },
];

export default function PlayerSkillAdvisorModal({
  player,
  onClose,
  onQuickUpdate,
  isUpdating = false,
}) {
  const [customSkill, setCustomSkill] = useState("");
  const [savingSkill, setSavingSkill] = useState("");

  useEffect(() => {
    if (!player) return;
    function onKeyDown(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [player, onClose]);

  if (!player) return null;

  const ownedSkills = player.skills || [];
  const ownedSet = new Set(ownedSkills.map((s) => s.toLowerCase()));
  const recommendations = getRecommendedSkills(player.playstyle, player.primary_position);
  const currentForm = player.live_form || "B";

  async function toggleSkill(skillName) {
    if (isUpdating || savingSkill) return;
    setSavingSkill(skillName);
    try {
      const exists = ownedSet.has(skillName.toLowerCase());
      const nextSkills = exists
        ? ownedSkills.filter((s) => s.toLowerCase() !== skillName.toLowerCase())
        : [...ownedSkills, skillName];
      await onQuickUpdate?.(player.id, {
        skills: nextSkills,
        ...(skillName.toLowerCase() === "super-sub" ? { is_supersub: !exists } : {}),
      });
    } finally {
      setSavingSkill("");
    }
  }

  async function handleAddCustom(e) {
    e.preventDefault();
    const cleaned = customSkill.trim();
    if (!cleaned || ownedSet.has(cleaned.toLowerCase())) {
      setCustomSkill("");
      return;
    }
    await toggleSkill(cleaned);
    setCustomSkill("");
  }

  async function handleFormSelect(nextForm) {
    if (nextForm === currentForm || isUpdating) return;
    await onQuickUpdate?.(player.id, { live_form: nextForm });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-advisor-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="panel max-h-[90dvh] w-full max-w-xl overflow-y-auto p-6 shadow-popover">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <JerseyBadge name={player.name} position={player.primary_position} size="md" />
            <div>
              <h2 id="skill-advisor-title" className="text-base font-bold text-ink">
                {player.name} · Skill &amp; Form Advisor
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {player.primary_position} · {player.playstyle} · OVR{" "}
                <span className="font-mono font-bold text-ink">{player.overall_rating}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Skill Advisor"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-muted hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Live Update Condition Picker (A-E) */}
        <section className="mt-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              LIVE UPDATE CONDITION (KAMIS)
            </h3>
            <span className="text-[11px] text-ink-muted">
              Kondisi D/E otomatis ditandai di Pitch
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {FORM_GRADES.map((item) => {
              const isSelected = currentForm === item.grade;
              return (
                <button
                  key={item.grade}
                  type="button"
                  disabled={isUpdating}
                  aria-pressed={isSelected}
                  onClick={() => handleFormSelect(item.grade)}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-all ${
                    isSelected
                      ? item.activeClass
                      : "border-line bg-canvas text-ink-muted hover:bg-muted hover:text-ink"
                  }`}
                >
                  {item.grade}
                </button>
              );
            })}
          </div>
        </section>

        {/* Owned Skills */}
        <section className="mt-5 space-y-2.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            SKILL DIMILIKI ({ownedSkills.length})
          </h3>
          {ownedSkills.length === 0 ? (
            <p className="rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-xs text-ink-muted">
              Belum ada skill tercatat. Pilih dari rekomendasi di bawah atau tambahkan manual.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {ownedSkills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  disabled={isUpdating}
                  onClick={() => toggleSkill(skill)}
                  title="Klik untuk hapus skill"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 text-xs font-medium text-ink hover:border-red-200 hover:bg-red-50 hover:text-red-800"
                >
                  <span>{skill}</span>
                  <X className="h-3 w-3 opacity-60" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleAddCustom} className="flex items-center gap-2 pt-1">
            <label htmlFor="custom-skill-input" className="sr-only">
              Tambah skill tambahan manual
            </label>
            <input
              id="custom-skill-input"
              type="text"
              value={customSkill}
              onChange={(e) => setCustomSkill(e.target.value)}
              placeholder="Tambah skill lain (misal: Marseille Turn)..."
              className="min-h-[44px] flex-1 rounded-xl border border-line bg-canvas px-3.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent"
            />
            <button
              type="submit"
              disabled={isUpdating || !customSkill.trim()}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-ink px-4 text-xs font-semibold text-white disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah</span>
            </button>
          </form>
        </section>

        {/* 5 Recommended Additional Skills */}
        <section className="mt-5 space-y-2.5 border-t border-line pt-4">
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent-dark">
              5 REKOMENDASI ADDITIONAL SKILL ({player.playstyle.toUpperCase()})
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Prioritas Skill Training Token agar tidak terbuang percuma di eFootball.
            </p>
          </div>

          <ul className="divide-y divide-muted rounded-xl border border-line bg-surface">
            {recommendations.map((rec) => {
              const owned = ownedSet.has(rec.skill.toLowerCase());
              return (
                <li
                  key={rec.skill}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink">{rec.skill}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{rec.reason}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isUpdating || savingSkill === rec.skill}
                    onClick={() => toggleSkill(rec.skill)}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                      owned
                        ? "bg-pitch text-accent-dark"
                        : "border border-line bg-canvas text-ink hover:bg-muted"
                    }`}
                  >
                    {owned ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Dimiliki</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pasang</span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
