import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import JerseyBadge from "./JerseyBadge";

const PLAYSTYLE_FILTERS = [
  "Semua",
  "Anchor Man",
  "Hole Player",
  "Goal Poacher",
  "Build Up",
  "Prolific Winger",
];

// Curated reference scouting templates used alongside user's real SQLite squad
const SCOUT_ARCHETYPES = [
  {
    id: "ref-rodri",
    name: "Rodri",
    pos: "DMF",
    playstyle: "Anchor Man",
    height: "191 cm",
    attrs: [
      ["DEF", "94"],
      ["INT", "93"],
      ["PHY", "90"],
    ],
    match: 98,
  },
  {
    id: "ref-tchouameni",
    name: "A. Tchouaméni",
    pos: "DMF",
    playstyle: "Anchor Man",
    height: "188 cm",
    attrs: [
      ["DEF", "91"],
      ["INT", "90"],
      ["PHY", "91"],
    ],
    match: 94,
  },
  {
    id: "ref-rice",
    name: "D. Rice",
    pos: "DMF",
    playstyle: "Destroyer",
    height: "188 cm",
    attrs: [
      ["DEF", "92"],
      ["INT", "91"],
      ["PHY", "89"],
    ],
    match: 91,
  },
  {
    id: "ref-casemiro",
    name: "Casemiro",
    pos: "DMF",
    playstyle: "Anchor Man",
    height: "185 cm",
    attrs: [
      ["DEF", "93"],
      ["INT", "92"],
      ["PHY", "90"],
    ],
    match: 89,
  },
  {
    id: "ref-bellingham",
    name: "J. Bellingham",
    pos: "AMF",
    playstyle: "Hole Player",
    height: "186 cm",
    attrs: [
      ["OFF", "91"],
      ["DRI", "91"],
      ["STA", "95"],
    ],
    match: 95,
  },
  {
    id: "ref-mbappe",
    name: "K. Mbappé",
    pos: "CF",
    playstyle: "Goal Poacher",
    height: "178 cm",
    attrs: [
      ["SPD", "97"],
      ["FIN", "92"],
      ["OFF", "94"],
    ],
    match: 96,
  },
  {
    id: "ref-vandijk",
    name: "Van Dijk",
    pos: "CB",
    playstyle: "Build Up",
    height: "193 cm",
    attrs: [
      ["DEF", "94"],
      ["AER", "95"],
      ["PHY", "92"],
    ],
    match: 95,
  },
  {
    id: "ref-vini",
    name: "Vinícius Jr.",
    pos: "LWF",
    playstyle: "Prolific Winger",
    height: "176 cm",
    attrs: [
      ["SPD", "96"],
      ["DRI", "95"],
      ["ACC", "97"],
    ],
    match: 94,
  },
];

function deriveSquadGap(squadPlayers) {
  const hasAnchorMan = squadPlayers.some((p) =>
    String(p.playstyle || "").toLowerCase().includes("anchor man")
  );
  const hasBuildUpCb = squadPlayers.some(
    (p) => p.primary_position === "CB" && String(p.playstyle || "").toLowerCase().includes("build up")
  );
  const hasHolePlayer = squadPlayers.some((p) =>
    String(p.playstyle || "").toLowerCase().includes("hole player")
  );

  if (!hasAnchorMan || squadPlayers.length === 0) {
    return {
      filter: "Anchor Man",
      title: "DMF Anchor Man - Tinggi >185cm, Def. Awareness >90",
      reason:
        "Menutup celah serangan balik tengah pada formasi 4-3-3 Long Ball Counter saat bek sayap naik.",
      tag: "Celah Utama",
    };
  }
  if (!hasBuildUpCb) {
    return {
      filter: "Build Up",
      title: "CB Build Up - Tinggi >188cm, Defensive Awareness >90",
      reason:
        "Menyeimbangkan bek Destroyer agar garis pertahanan tetap disiplin terhadap umpan terobosan.",
      tag: "Prioritas Lini Belakang",
    };
  }
  if (!hasHolePlayer) {
    return {
      filter: "Hole Player",
      title: "AMF Hole Player - Offensive Awareness >88, Stamina >88",
      reason:
        "Memberi tusukan lini kedua ke kotak penalti saat striker utama dikawal ketat dua bek tengah.",
      tag: "Prioritas Serangan",
    };
  }
  return {
    filter: "Anchor Man",
    title: "DMF Anchor Man - Tinggi >185cm, Def. Awareness >90",
    reason:
      "Skuad inti sudah seimbang. Pertimbangkan pelapis DMF bertahan tinggi untuk rotasi stamina babak kedua.",
    tag: "Kedalaman Skuad",
  };
}

export default function QuickScoutView({
  squadPlayers = [],
  onRegisterPrimaryAction,
  onAddNotification,
}) {
  const squadGap = useMemo(() => deriveSquadGap(squadPlayers), [squadPlayers]);
  const [activeStyle, setActiveStyle] = useState("Anchor Man");
  const [query, setQuery] = useState("");
  const [savedBanner, setSavedBanner] = useState("");
  const [barsReady, setBarsReady] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setBarsReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const ownedNormalized = useMemo(
    () => new Set(squadPlayers.map((p) => String(p.name || "").toLowerCase().trim())),
    [squadPlayers]
  );

  const candidates = useMemo(() => {
    // Combine real SQLite squad players with curated scouting archetypes
    const merged = [];
    const seen = new Set();

    for (const p of squadPlayers) {
      const key = p.name.toLowerCase().trim();
      seen.add(key);
      const ovr = Number(p.overall_rating || 90);
      merged.push({
        id: `db-${p.id}`,
        name: p.name,
        pos: p.primary_position,
        playstyle: p.playstyle,
        height: "Skuad Aktif",
        attrs: [
          ["OVR", String(ovr)],
          ["POS", p.primary_position],
          ["FIT", p.is_supersub ? "SUB" : "XI"],
        ],
        match: Math.min(99, Math.max(82, ovr - 2)),
        status: "Di Skuad",
      });
    }

    for (const ref of SCOUT_ARCHETYPES) {
      const key = ref.name.toLowerCase().trim();
      if (seen.has(key)) continue;
      merged.push({
        ...ref,
        status: ownedNormalized.has(key) ? "Di Skuad" : "Target",
      });
    }

    const q = query.trim().toLowerCase();
    return merged
      .filter((item) => {
        const styleOk =
          activeStyle === "Semua" ||
          item.playstyle.toLowerCase().includes(activeStyle.toLowerCase());
        const queryOk =
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.pos.toLowerCase().includes(q) ||
          item.playstyle.toLowerCase().includes(q);
        return styleOk && queryOk;
      })
      .sort((a, b) => b.match - a.match)
      .slice(0, 6);
  }, [squadPlayers, activeStyle, query, ownedNormalized]);

  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: "Simpan Target",
      disabled: false,
      onClick: () => {
        const msg = `Target Quick Scout (${activeStyle === "Semua" ? squadGap.filter : activeStyle}) disimpan`;
        setSavedBanner(msg);
        onAddNotification?.(msg);
      },
    });
  }, [onRegisterPrimaryAction, activeStyle, squadGap.filter, onAddNotification]);

  return (
    <div className="space-y-5">
      {/* Header matching 01_Quick_Scout */}
      <header className="space-y-1">
        <h1 className="text-[28px] font-bold tracking-tight text-ink">Quick Scout</h1>
        <p className="text-sm text-ink-muted">
          Cari kombinasi playstyle dan atribut untuk menambal celah taktik skuad Anda.
        </p>
      </header>

      {/* Large Search Bar */}
      <div className="relative">
        <label htmlFor="quick-scout-search" className="sr-only">
          Cari posisi, playstyle, atau nama pemain target
        </label>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <input
          id="quick-scout-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari posisi, playstyle, atau nama pemain (contoh: Anchor Man, Rodri, DMF)..."
          className="min-h-[52px] w-full rounded-[14px] border border-line bg-surface pl-12 pr-4 text-sm font-medium text-ink placeholder:text-ink-muted focus:border-accent"
        />
      </div>

      {/* Playstyle Filter Pills */}
      <div
        role="group"
        aria-label="Filter playstyle target"
        className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 md:flex-wrap"
      >
        {PLAYSTYLE_FILTERS.map((style) => {
          const isActive = activeStyle === style;
          return (
            <button
              key={style}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveStyle(style)}
              className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[13px] transition-all duration-200 ease-out hover:-translate-y-0.5 ${
                isActive
                  ? "bg-ink font-semibold text-white"
                  : "border border-line bg-surface font-medium text-ink-muted hover:bg-muted hover:text-ink"
              }`}
            >
              {style}
            </button>
          );
        })}
      </div>

      {savedBanner && (
        <div
          role="status"
          className="rounded-xl border border-accent-line bg-accent-soft px-4 py-2.5 text-xs font-semibold text-accent-dark"
        >
          {savedBanner}
        </div>
      )}

      {/* Highlight Recommendation Banner */}
      <section
        aria-label="Rekomendasi kebutuhan taktik skuad"
        className="flex flex-col items-start justify-between gap-3 rounded-[14px] border border-accent-line bg-pitch px-5 py-4 sm:flex-row sm:items-center"
      >
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent-dark">
            TARGET KEBUTUHAN SKUAD
          </p>
          <h2 className="text-[17px] font-bold tracking-tight text-ink">{squadGap.title}</h2>
          <p className="text-[13px] text-[#475569]">{squadGap.reason}</p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-full bg-accent-dark px-3.5 py-1.5 text-xs font-semibold text-white">
          {squadGap.tag}
        </span>
      </section>

      {/* Candidate Matches Card */}
      <section aria-label="Kandidat pemain cocok" className="panel overflow-hidden">
        {candidates.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-ink">Tidak ada kandidat cocok dengan pencarian</p>
            <button
              type="button"
              onClick={() => {
                setActiveStyle("Semua");
                setQuery("");
              }}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-muted"
            >
              Tampilkan Semua Playstyle
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-muted">
            {candidates.map((cand) => (
              <li
                key={cand.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3.5 sm:w-[260px]">
                  <JerseyBadge name={cand.name} position={cand.pos} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-ink">
                        {cand.name}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          cand.status === "Di Skuad"
                            ? "bg-pitch text-accent-dark"
                            : "border border-line bg-canvas text-ink-muted"
                        }`}
                      >
                        {cand.status}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      {cand.pos} · {cand.playstyle} · {cand.height}
                    </p>
                  </div>
                </div>

                {/* Key Attributes Chips */}
                <div className="flex flex-wrap items-center gap-2">
                  {cand.attrs.map(([k, v]) => (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1.5"
                    >
                      <span className="text-[11px] font-semibold text-ink-muted">{k}</span>
                      <span className="font-mono text-[13px] font-bold text-ink tabular-nums">
                        {v}
                      </span>
                    </span>
                  ))}
                </div>

                {/* Tactical Match Bar & Percentage */}
                <div className="flex items-center gap-3 sm:min-w-[210px] sm:justify-end">
                  <div className="h-1.5 w-28 overflow-hidden rounded-full bg-line sm:w-32">
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
                      style={{ width: barsReady ? `${cand.match}%` : "0%" }}
                    />
                  </div>
                  <span className="w-[82px] text-right font-mono text-[13.5px] font-bold text-accent-dark tabular-nums">
                    {cand.match}% Cocok
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
