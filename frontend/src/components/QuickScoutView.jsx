import { useEffect, useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, Compass, Search, Trash2 } from "lucide-react";
import { fetchScoutRecommendations } from "../lib/api";
import JerseyBadge from "./JerseyBadge";

const PLAYSTYLE_FILTERS = [
  "Semua",
  "Anchor Man",
  "Hole Player",
  "Goal Poacher",
  "Build Up",
  "Prolific Winger",
];

const DEFAULT_SCOUT_ARCHETYPES = [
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
    fitReason: "Poros Anchor Man berpostur tinggi penutup serangan balik tengah.",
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
    match: 95,
    fitReason: "Jangkauan kaki panjang memutus umpan vertikal ke AMF lawan.",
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
    fitReason: "Ball-winner agresif dengan stamina tinggi di poros tengah.",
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
    fitReason: "Tusukan lini kedua tepat waktu ke kotak penalti.",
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
    fitReason: "Akselerasi tajam menembus garis pertahanan tinggi lawan.",
  },
  {
    id: "ref-saliba",
    name: "W. Saliba",
    pos: "CB",
    playstyle: "Build Up",
    height: "192 cm",
    attrs: [
      ["DEF", "93"],
      ["SPD", "88"],
      ["PHY", "90"],
    ],
    match: 96,
    fitReason: "Bek Build Up cepat yang ideal dipasangkan dengan Destroyer.",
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
    fitReason: "Isolasi 1v1 cepat menarik bek kanan lawan ke garis tepi.",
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

function parseAttrChip(str) {
  const parts = String(str || "").trim().split(/\s+/);
  if (parts.length >= 2) return [parts[0].toUpperCase().slice(0, 4), parts[1]];
  return ["STAT", str];
}

export default function QuickScoutView({
  squadPlayers = [],
  wishlist = [],
  onAddWishlist,
  onRemoveWishlist,
  onRegisterPrimaryAction,
  onAddNotification,
}) {
  const squadGap = useMemo(() => deriveSquadGap(squadPlayers), [squadPlayers]);
  const [subTab, setSubTab] = useState("candidates"); // "candidates" | "wishlist"
  const [activeStyle, setActiveStyle] = useState("Anchor Man");
  const [query, setQuery] = useState("");
  const [savedBanner, setSavedBanner] = useState("");
  const [barsReady, setBarsReady] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setBarsReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const ownedNormalized = useMemo(
    () => new Set(squadPlayers.map((p) => String(p.name || "").toLowerCase().trim())),
    [squadPlayers]
  );

  const wishlistByName = useMemo(() => {
    const map = new Map();
    for (const item of wishlist) {
      map.set(String(item.player_name || "").toLowerCase().trim(), item);
    }
    return map;
  }, [wishlist]);

  async function handleFetchRecommendations() {
    if (aiLoading) return;
    setAiLoading(true);
    setSavedBanner("");
    try {
      const res = await fetchScoutRecommendations({
        playstyle_filter: activeStyle === "Semua" ? null : activeStyle,
        query: query.trim() || null,
      });
      setAiResult(res);
      setSubTab("candidates");
      setSavedBanner(
        res.source === "gemini"
          ? `Rekomendasi AI Gemini (${res.candidates.length} target) dimuat sesuai celah skuad Anda.`
          : `Rekomendasi taktis lokal (${res.candidates.length} target) dimuat sesuai celah skuad Anda.`
      );
    } catch (err) {
      setSavedBanner(err.message || "Gagal memuat rekomendasi target scout.");
    } finally {
      setAiLoading(false);
    }
  }

  const candidates = useMemo(() => {
    if (aiResult && aiResult.candidates?.length > 0) {
      return aiResult.candidates.map((c, idx) => {
        const rawHeight = String(c.height_cm || "185 cm").trim();
        const formattedHeight = /\bcm\b/i.test(rawHeight) ? rawHeight : `${rawHeight} cm`;
        const cleanTier = String(c.card_tier || "Target")
          .replace(/\bPlayer\b/i, "")
          .trim();
        return {
          id: `ai-${idx}-${c.player_name}`,
          name: c.player_name,
          pos: c.position,
          playstyle: c.playstyle,
          height: `${formattedHeight} · ${cleanTier || "Target"}`,
          attrs: (c.key_attrs || []).slice(0, 3).map(parseAttrChip),
          match: Number(c.match_score || 92),
          fitReason: c.fit_reason,
          status: ownedNormalized.has(c.player_name.toLowerCase().trim()) ? "Di Skuad" : "Target",
        };
      });
    }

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
        height: `Skuad Aktif · Form ${p.live_form || "B"}`,
        attrs: [
          ["OVR", String(ovr)],
          ["POS", p.primary_position],
          ["FIT", p.is_supersub ? "SUB" : "XI"],
        ],
        match: Math.min(99, Math.max(82, ovr - 2)),
        fitReason: p.key_strengths || "",
        status: "Di Skuad",
      });
    }

    for (const ref of DEFAULT_SCOUT_ARCHETYPES) {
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
  }, [aiResult, squadPlayers, activeStyle, query, ownedNormalized]);

  async function toggleWishlist(cand) {
    const existing = wishlistByName.get(cand.name.toLowerCase().trim());
    if (existing) {
      await onRemoveWishlist?.(existing.id);
      setSavedBanner(`${cand.name} dihapus dari Wishlist Scout.`);
    } else {
      await onAddWishlist?.({
        player_name: cand.name,
        position: cand.pos,
        playstyle: cand.playstyle,
        target_role: cand.fitReason || `${cand.pos} ${cand.playstyle}`,
        priority: cand.match >= 94 ? "High" : "Medium",
        match_score: cand.match,
      });
      const msg = `${cand.name} disimpan ke Wishlist Scout`;
      setSavedBanner(msg);
      onAddNotification?.(msg);
    }
  }

  useEffect(() => {
    onRegisterPrimaryAction?.({
      label: aiLoading ? "Mencari Target..." : "Simpan Target",
      disabled: aiLoading,
      onClick: async () => {
        const topTarget = candidates.find((c) => c.status !== "Di Skuad") || candidates[0];
        if (topTarget && !wishlistByName.has(topTarget.name.toLowerCase().trim())) {
          await toggleWishlist(topTarget);
        } else {
          const msg = `Target Quick Scout (${activeStyle === "Semua" ? squadGap.filter : activeStyle}) tersinkron`;
          setSavedBanner(msg);
          onAddNotification?.(msg);
        }
      },
    });
  }, [onRegisterPrimaryAction, aiLoading, candidates, wishlistByName, activeStyle, squadGap.filter, onAddNotification]);

  return (
    <div className="space-y-5">
      {/* Header matching 01_Quick_Scout */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-ink">Quick Scout</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Cari kombinasi playstyle dan atribut untuk menambal celah taktik skuad Anda.
          </p>
        </div>

        {/* Clean 2-pill tab: Kandidat / Wishlist */}
        <div role="tablist" aria-label="Tampilan Quick Scout" className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "candidates"}
            onClick={() => setSubTab("candidates")}
            className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors ${
              subTab === "candidates" ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
            }`}
          >
            Kandidat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "wishlist"}
            onClick={() => setSubTab("wishlist")}
            className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors ${
              subTab === "wishlist" ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
            }`}
          >
            Wishlist ({wishlist.length})
          </button>
        </div>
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
          onChange={(e) => {
            setQuery(e.target.value);
            setAiResult(null);
          }}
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
              onClick={() => {
                setActiveStyle(style);
                setAiResult(null);
              }}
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

      {/* Highlight Recommendation Banner + AI Scout Trigger */}
      <section
        aria-label="Rekomendasi kebutuhan taktik skuad"
        className="flex flex-col items-start justify-between gap-3 rounded-[14px] border border-accent-line bg-pitch px-5 py-4 sm:flex-row sm:items-center"
      >
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-accent-dark">
            TARGET KEBUTUHAN SKUAD
          </p>
          <h2 className="text-[17px] font-bold tracking-tight text-ink">
            {aiResult?.gap_headline || squadGap.title}
          </h2>
          <p className="text-[13px] text-[#475569]">
            {aiResult?.gap_reason || squadGap.reason}
          </p>
        </div>

        <button
          type="button"
          disabled={aiLoading}
          onClick={handleFetchRecommendations}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-accent-dark px-4 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 disabled:opacity-50"
        >
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{aiLoading ? "Menganalisis..." : "Rekomendasi AI"}</span>
        </button>
      </section>

      {/* WISHLIST VIEW */}
      {subTab === "wishlist" ? (
        <section aria-label="Daftar wishlist target rekrutmen" className="panel overflow-hidden">
          {wishlist.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-ink">Wishlist target masih kosong</p>
              <p className="mt-1 text-xs text-ink-muted">
                Klik ikon simpan pada kandidat pemain untuk menyimpan target rekrutmen secara permanen.
              </p>
              <button
                type="button"
                onClick={() => setSubTab("candidates")}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-muted"
              >
                Lihat Kandidat
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-muted">
              {wishlist.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <JerseyBadge name={item.player_name} position={item.position} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[15px] font-semibold text-ink">
                          {item.player_name}
                        </span>
                        <span className="rounded-full bg-pitch px-2 py-0.5 font-mono text-[11px] font-bold text-accent-dark">
                          {item.match_score}% Cocok
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {item.position} · {item.playstyle}
                        {item.target_role ? ` · ${item.target_role}` : ""}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`Hapus ${item.player_name} dari wishlist`}
                    onClick={() => onRemoveWishlist?.(item.id)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center self-end rounded-full text-ink-muted hover:bg-red-50 hover:text-red-700 sm:self-auto"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        /* CANDIDATES VIEW */
        <section aria-label="Kandidat pemain cocok" className="panel overflow-hidden">
          {candidates.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-ink">Tidak ada kandidat cocok dengan pencarian</p>
              <button
                type="button"
                onClick={() => {
                  setActiveStyle("Semua");
                  setQuery("");
                  setAiResult(null);
                }}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-line bg-canvas px-4 text-xs font-semibold text-ink hover:bg-muted"
              >
                Tampilkan Semua Playstyle
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-muted">
              {candidates.map((cand) => {
                const isSaved = wishlistByName.has(cand.name.toLowerCase().trim());
                return (
                  <li
                    key={cand.id}
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3.5 sm:w-[270px]">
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

                    <div className="flex items-center justify-between gap-3 sm:min-w-[250px] sm:justify-end">
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-line sm:w-28">
                          <div
                            className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
                            style={{ width: barsReady ? `${cand.match}%` : "0%" }}
                          />
                        </div>
                        <span className="w-[78px] text-right font-mono text-[13px] font-bold text-accent-dark tabular-nums">
                          {cand.match}% Cocok
                        </span>
                      </div>

                      {cand.status !== "Di Skuad" && (
                        <button
                          type="button"
                          aria-pressed={isSaved}
                          aria-label={
                            isSaved
                              ? `Hapus ${cand.name} dari wishlist`
                              : `Simpan ${cand.name} ke wishlist`
                          }
                          onClick={() => toggleWishlist(cand)}
                          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            isSaved
                              ? "border-accent/40 bg-pitch text-accent-dark"
                              : "border-line bg-canvas text-ink-muted hover:bg-muted hover:text-ink"
                          }`}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Bookmark className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
