import { useState } from "react";
import { Check, Trash2, X } from "lucide-react";

function getPositionBadgeClass(pos) {
  if (pos === "GK") {
    return "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
  }
  if (["CB", "LB", "RB"].includes(pos)) {
    return "bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300";
  }
  if (["DMF", "CMF", "AMF"].includes(pos)) {
    return "bg-emerald-50 text-[#15803D] dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  return "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
}

export default function PlayerCard({ player, onDelete, isDeleting = false }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <article
      onKeyDown={(e) => {
        if (e.key === "Escape" && confirming) setConfirming(false);
      }}
      className="panel flex flex-col justify-between p-6 transition-colors duration-150 hover:border-line-strong"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${getPositionBadgeClass(
                player.primary_position
              )}`}
            >
              {player.primary_position}
            </span>
            <span className="font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
              {player.overall_rating}
            </span>
          </div>

          {confirming ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => onDelete(player.id)}
                aria-label={`Confirm remove ${player.name}`}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isDeleting ? "Removing" : "Remove"}</span>
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirming(false)}
                aria-label={`Cancel removing ${player.name}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label={`Delete ${player.name} from squad`}
              className="-mr-2 -mt-1.5 inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-300"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div>
          <h3 className="text-[15px] font-semibold tracking-tight text-ink">{player.name}</h3>
          <p className="mt-0.5 text-xs font-medium text-accent">{player.playstyle}</p>
        </div>

        <p className="text-sm leading-relaxed text-ink-muted">{player.key_strengths}</p>
      </div>
    </article>
  );
}
