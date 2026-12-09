import { useEffect, useState } from "react";
import {
  Check,
  ClipboardList,
  Copy,
  History,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Users,
  Wifi,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "analyzer", label: "Match Analyzer", shortLabel: "Analyzer", icon: ClipboardList },
  { id: "squad", label: "My Squad", shortLabel: "My Squad", icon: Users },
  { id: "reports", label: "Saved Reports", shortLabel: "Reports", icon: History },
];

function ThemeSegmentedControl({ theme, onSetTheme }) {
  const isDark = theme === "dark";
  return (
    <div
      role="group"
      aria-label="Color theme"
      className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-muted p-1"
    >
      <button
        type="button"
        aria-pressed={!isDark}
        onClick={() => onSetTheme("light")}
        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
          !isDark
            ? "bg-surface text-ink shadow-card"
            : "text-ink-muted hover:text-ink"
        }`}
      >
        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Light</span>
      </button>
      <button
        type="button"
        aria-pressed={isDark}
        onClick={() => onSetTheme("dark")}
        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
          isDark
            ? "bg-surface text-ink shadow-card"
            : "text-ink-muted hover:text-ink"
        }`}
      >
        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Dark</span>
      </button>
    </div>
  );
}

function ThemeIconButton({ theme, onToggle }) {
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
      onClick={onToggle}
      className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-ink transition-colors hover:bg-muted-hover"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-ink" aria-hidden="true" />
      )}
    </button>
  );
}

export default function NavigationShell({
  activeTab,
  onSelectTab,
  squadCount,
  reportCount,
  networkInfo,
  networkLoading,
  backendOffline,
  onRetryConnection,
  geminiConfigured,
  theme,
  onSetTheme,
  onToggleTheme,
  children,
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [wifiModalOpen, setWifiModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState("");

  useEffect(() => {
    if (!wifiModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setWifiModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [wifiModalOpen]);

  // Strictly surface real LAN IPv4 addresses detected by the backend, never localhost.
  const lanUrls = (networkInfo?.frontend_urls || []).filter(
    (url) => !url.includes("localhost") && !url.includes("127.0.0.1")
  );
  const primaryLanUrl = lanUrls[0] || null;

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

  function getBadge(id) {
    if (id === "squad") return squadCount;
    if (id === "reports") return reportCount;
    return null;
  }

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink transition-colors duration-150">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Fixed Sidebar (> 1024px) */}
      <aside
        aria-label="Workspace sidebar"
        className={`hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col lg:border-r lg:border-line lg:bg-surface transition-[width] duration-150 ${
          sidebarCollapsed ? "lg:w-[76px]" : "lg:w-60"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          {!sidebarCollapsed && (
            <div className="min-w-0 pl-0.5">
              <div className="text-[15px] font-semibold tracking-tight text-ink">Tactica</div>
              <div className="truncate text-[11px] text-ink-muted">eFootball Analytics</div>
            </div>
          )}
          <button
            type="button"
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? "Expand sidebar navigation" : "Collapse sidebar navigation"}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-muted hover:text-ink"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-4">
          {!sidebarCollapsed && (
            <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              Workspace
            </p>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const count = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                aria-label={sidebarCollapsed ? item.label : undefined}
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`relative flex min-h-[44px] w-full items-center rounded-xl px-3 py-2 text-[13px] transition-colors ${
                  sidebarCollapsed ? "justify-center" : "justify-between gap-3"
                } ${
                  isActive
                    ? "bg-accent-soft font-semibold text-accent"
                    : "font-medium text-ink-muted hover:bg-muted hover:text-ink"
                }`}
              >
                {isActive && !sidebarCollapsed && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 left-0 w-0.5 rounded-r bg-accent"
                  />
                )}
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-accent" : "text-ink-muted"}`}
                    aria-hidden="true"
                  />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </span>
                {!sidebarCollapsed && count !== null && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                      isActive
                        ? "bg-surface/80 font-semibold text-accent"
                        : "text-ink-muted"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Sidebar: Real Local Wi-Fi URL + Theme Switch */}
        <div className="space-y-3 border-t border-line p-3.5">
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setWifiModalOpen(true)}
                aria-label="Show local Wi-Fi URL"
                title="Local Wi-Fi URL"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-muted text-ink transition-colors hover:bg-muted-hover"
              >
                <Wifi className="h-4 w-4 text-accent" aria-hidden="true" />
              </button>
              <ThemeIconButton theme={theme} onToggle={onToggleTheme} />
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-line bg-muted/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                    <Wifi className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    Local Wi-Fi URL
                  </span>
                  {primaryLanUrl ? (
                    <button
                      type="button"
                      onClick={() => copyUrl(primaryLanUrl)}
                      aria-label="Copy local Wi-Fi URL"
                      className="-my-1.5 -mr-1.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
                    >
                      {copiedUrl === primaryLanUrl ? (
                        <>
                          <Check className="h-3 w-3 text-accent" aria-hidden="true" />
                          <span className="text-accent">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  ) : (
                    backendOffline &&
                    onRetryConnection && (
                      <button
                        type="button"
                        onClick={onRetryConnection}
                        className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-accent hover:bg-surface"
                      >
                        Retry
                      </button>
                    )
                  )}
                </div>

                {networkLoading ? (
                  <p className="mt-1.5 font-mono text-[11px] text-ink-muted">Detecting LAN IP...</p>
                ) : primaryLanUrl ? (
                  <p
                    className="mt-1.5 truncate font-mono text-xs font-medium text-ink tabular-nums"
                    title={primaryLanUrl}
                  >
                    {primaryLanUrl}
                  </p>
                ) : backendOffline ? (
                  <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
                    Backend offline on port <span className="font-mono text-ink">8000</span>. Start
                    FastAPI to detect LAN IP.
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
                    No Wi-Fi LAN IP detected on host.
                  </p>
                )}
              </div>

              <ThemeSegmentedControl theme={theme} onSetTheme={onSetTheme} />
            </>
          )}
        </div>
      </aside>

      {/* Mobile & Tablet Top Bar (< 1024px) */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface lg:hidden">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-3 px-4 md:h-16 md:px-6">
          <div className="flex shrink-0 items-baseline gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-ink">Tactica</span>
            <span className="hidden text-xs text-ink-muted sm:inline md:hidden">
              eFootball Analytics
            </span>
          </div>

          {/* Tablet Horizontal Nav (768px - 1024px) */}
          <nav aria-label="Tablet navigation" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const count = getBadge(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm transition-colors ${
                    isActive
                      ? "bg-accent-soft font-semibold text-accent"
                      : "font-medium text-ink-muted hover:bg-muted hover:text-ink"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-accent" : "text-ink-muted"}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {count !== null && (
                    <span className="font-mono text-xs tabular-nums opacity-80">{count}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setWifiModalOpen(true)}
              aria-label="Open local Wi-Fi URL"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-muted px-3 text-xs font-medium text-ink transition-colors hover:bg-muted-hover"
            >
              <Wifi className="h-4 w-4 text-accent" aria-hidden="true" />
              <span className="hidden sm:inline">Wi-Fi</span>
            </button>
            <ThemeIconButton theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div
        className={`transition-[padding] duration-150 ${
          sidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-60"
        }`}
      >
        {geminiConfigured === false && (
          <div
            role="status"
            className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-500/25 dark:bg-amber-950/30 dark:text-amber-200 md:px-6 lg:px-10"
          >
            <div className="mx-auto max-w-[1200px]">
              GEMINI_API_KEY is not configured in{" "}
              <code className="font-mono font-semibold">.env</code>. Manual squad management works
              now; add your Google AI Studio key and restart the backend for screenshot extraction
              and match analysis.
            </div>
          </div>
        )}

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1200px] px-4 py-6 pb-28 outline-none md:px-6 md:py-7 md:pb-12 lg:px-10 lg:py-8"
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface safe-bottom md:hidden"
      >
        <div className="grid grid-cols-3 gap-1 px-2 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const count = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-xs transition-colors ${
                  isActive
                    ? "bg-accent-soft font-semibold text-accent"
                    : "font-medium text-ink-muted hover:text-ink"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${isActive ? "text-accent" : "text-ink-muted"}`}
                  aria-hidden="true"
                />
                <span className="leading-none">
                  {item.shortLabel}
                  {count !== null ? ` (${count})` : ""}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Local Wi-Fi URL Modal */}
      {wifiModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wifi-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWifiModalOpen(false);
          }}
        >
          <div className="panel w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="wifi-dialog-title" className="text-base font-semibold text-ink">
                  Local Wi-Fi Access
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Open one of these LAN addresses on your Xiaomi Pad 7 or phone over the same Wi-Fi
                  network.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWifiModalOpen(false)}
                aria-label="Close Wi-Fi dialog"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {lanUrls.length > 0 ? (
                lanUrls.map((url) => (
                  <div
                    key={url}
                    className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3.5 py-2.5"
                  >
                    <code className="truncate font-mono text-sm text-ink tabular-nums">{url}</code>
                    <button
                      type="button"
                      onClick={() => copyUrl(url)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg bg-surface px-3.5 text-xs font-medium text-ink shadow-card transition-colors hover:bg-muted-hover"
                    >
                      {copiedUrl === url ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ))
              ) : (
                <p className="rounded-xl bg-muted px-4 py-3 text-xs text-ink-muted">
                  No local LAN IPv4 address was reported by the backend. Verify your PC is connected
                  to Wi-Fi and the FastAPI server is running on port 8000.
                </p>
              )}
            </div>

            <p className="mt-4 text-xs leading-relaxed text-ink-muted">
              API requests automatically resolve to port{" "}
              <span className="font-mono font-medium text-ink">8000</span> on the same host IP.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
