import { useEffect, useRef, useState } from "react";
import { Bell, Check, Copy, Wifi, X } from "lucide-react";

const NAV_TABS = [
  { id: "scout", label: "Scout", mobileLabel: "Scout" },
  { id: "squad", label: "Squad", mobileLabel: "Squad" },
  { id: "pitch", label: "Pitch", mobileLabel: "Pitch" },
  { id: "analyzer", label: "Match Analyzer", mobileLabel: "Analyzer" },
  { id: "reports", label: "Reports", mobileLabel: "Reports" },
];

export default function NavigationShell({
  activeTab,
  onSelectTab,
  onOpenLanding,
  primaryAction,
  notifications = [],
  onMarkAllRead,
  networkInfo,
  backendOffline,
  onRetryConnection,
  children,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState("");
  const popoverRef = useRef(null);
  const bellRef = useRef(null);
  const navRef = useRef(null);
  const tabRefs = useRef({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  useEffect(() => {
    function measure() {
      const btn = tabRefs.current[activeTab];
      const nav = navRef.current;
      if (!btn || !nav) return;
      const barWidth = Math.min(44, Math.max(28, btn.offsetWidth - 16));
      const left = btn.offsetLeft + (btn.offsetWidth - barWidth) / 2;
      setIndicator({ left, width: barWidth, ready: true });
    }
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && navRef.current) ro.observe(navRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeTab]);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const lanUrls = (networkInfo?.frontend_urls || []).filter(
    (url) => !url.includes("localhost") && !url.includes("127.0.0.1")
  );
  const primaryLanUrl = lanUrls[0] || null;

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setWifiOpen(false);
      }
    }
    function onPointerDown(e) {
      if (
        notifOpen &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        bellRef.current &&
        !bellRef.current.contains(e.target)
      ) {
        setNotifOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [notifOpen]);

  async function copyUrl(url) {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(""), 2000);
    } catch {
      setCopiedUrl("");
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Main Content Area (padded for fixed uniform bottom bar) */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-28 pt-6 sm:px-6 md:px-10 md:pb-24 md:pt-8"
      >
        <div key={activeTab} className="animate-view-enter">
          {children}
        </div>
      </main>

      {/* Uniform Bottom Navigation Bar (Frames 01 to 05) */}
      <footer
        aria-label="Primary application bar"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface"
      >
        <div className="relative mx-auto flex min-h-[76px] max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 md:flex-nowrap md:px-10">
          {/* Left: Tactica Wordmark + subtle Wi-Fi LAN pill */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLanding}
              title="Kembali ke Landing Page"
              className="inline-flex min-h-[44px] items-center rounded-lg px-1 text-xl font-bold tracking-tight text-ink transition-opacity hover:opacity-75"
            >
              Tactica
            </button>

            <button
              type="button"
              onClick={() => setWifiOpen(true)}
              aria-label="Local Wi-Fi URL"
              title={primaryLanUrl ? `Wi-Fi LAN: ${primaryLanUrl}` : "Local Wi-Fi URL"}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors ${
                backendOffline
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-line bg-canvas text-ink-muted hover:bg-muted hover:text-ink"
              }`}
            >
              <Wifi className={`h-3.5 w-3.5 ${backendOffline ? "text-amber-600" : "text-accent"}`} aria-hidden="true" />
              <span className="hidden xl:inline font-mono text-[11px] tabular-nums">
                {backendOffline ? "Offline" : primaryLanUrl ? "LAN" : "Wi-Fi"}
              </span>
            </button>
          </div>

          {/* Center: 5 Navigation Tabs with smooth sliding emerald indicator */}
          <nav
            ref={navRef}
            aria-label="Primary workspace navigation"
            className="no-scrollbar relative order-3 flex w-full items-center justify-between gap-1 overflow-x-auto border-t border-line pt-2 md:order-2 md:w-auto md:justify-center md:gap-5 md:border-t-0 md:pt-0"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onSelectTab(tab.id)}
                  className={`press-tactile relative inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full px-2.5 text-[12.5px] sm:px-3 sm:text-[13.5px] ${
                    isActive
                      ? "bg-pitch/55 font-semibold text-ink"
                      : "font-medium text-ink-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  <span className="sm:hidden">{tab.mobileLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}

            {/* Sliding active indicator bar */}
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${indicator.left}px, 0, 0)`,
                width: `${indicator.width}px`,
                opacity: indicator.ready ? 1 : 0,
                transitionTimingFunction: "var(--ease-sport)",
              }}
              className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full bg-accent transition-[transform,width,opacity] duration-[320ms]"
            />
          </nav>

          {/* Right: Notification Bell + Single Primary Black Pill CTA */}
          <div className="relative order-2 flex items-center gap-2.5 md:order-3">
            {/* Notification Popover floating strictly 12px above the bell button */}
            {notifOpen && (
              <div
                ref={popoverRef}
                role="dialog"
                aria-label="Notifikasi aktivitas"
                className="animate-popover-enter absolute bottom-[calc(100%+12px)] right-0 z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-[14px] border border-line-strong bg-surface shadow-popover md:right-8"
              >
                <div className="flex items-center justify-between border-b border-line bg-canvas px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-ink">Notifikasi</span>
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-dark">
                      {unreadCount > 0 ? `${unreadCount} terbaru` : `${notifications.length} log`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onMarkAllRead?.()}
                    className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-xs font-medium text-accent-dark transition-colors hover:bg-accent-soft"
                  >
                    Tandai dibaca
                  </button>
                </div>

                <ul className="divide-y divide-muted">
                  {notifications.length === 0 ? (
                    <li className="px-4 py-5 text-center text-xs text-ink-muted">
                      Belum ada aktivitas terbaru.
                    </li>
                  ) : (
                    notifications.slice(0, 5).map((item) => (
                      <li key={item.id} className="flex items-start gap-2.5 px-4 py-3">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            item.unread ? "bg-accent" : "bg-line-strong"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[12.5px] leading-snug text-ink ${
                              item.unread ? "font-semibold" : "font-medium"
                            }`}
                          >
                            {item.message}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-muted">{item.time}</p>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            )}

            <button
              ref={bellRef}
              type="button"
              aria-expanded={notifOpen}
              aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-ink transition-colors hover:bg-muted"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-surface"
                />
              )}
            </button>

            {primaryAction && (
              <button
                type="button"
                disabled={Boolean(primaryAction.disabled)}
                onClick={primaryAction.onClick}
                className="press-tactile inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-ink px-5 text-[13.5px] font-semibold text-white hover:-translate-y-0.5 hover:opacity-95 disabled:translate-y-0 disabled:opacity-45"
              >
                <span className="whitespace-nowrap">{primaryAction.label}</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Local Wi-Fi URL Modal (Xiaomi Pad 7 / Smartphone access) */}
      {wifiOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wifi-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWifiOpen(false);
          }}
        >
          <div className="panel w-full max-w-md p-6 shadow-popover">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="wifi-dialog-title" className="text-base font-semibold text-ink">
                  Akses Wi-Fi Lokal (Tablet / HP)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Buka alamat IP lokal berikut di browser Xiaomi Pad 7 atau smartphone pada jaringan Wi-Fi yang sama.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWifiOpen(false)}
                aria-label="Tutup dialog Wi-Fi"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {lanUrls.length > 0 ? (
                lanUrls.map((url) => (
                  <div
                    key={url}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5"
                  >
                    <code className="truncate font-mono text-sm text-ink tabular-nums">{url}</code>
                    <button
                      type="button"
                      onClick={() => copyUrl(url)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      {copiedUrl === url ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-line bg-canvas p-4 text-xs text-ink-muted">
                  <p>
                    {backendOffline
                      ? "Backend FastAPI belum terhubung di port 8000."
                      : "IP Wi-Fi LAN belum terdeteksi. Pastikan PC terhubung ke Wi-Fi."}
                  </p>
                  {onRetryConnection && (
                    <button
                      type="button"
                      onClick={onRetryConnection}
                      className="mt-3 inline-flex min-h-[44px] items-center rounded-full bg-ink px-4 text-xs font-semibold text-white"
                    >
                      Coba Hubungkan Ulang
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
