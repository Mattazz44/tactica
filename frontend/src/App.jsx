import { useCallback, useEffect, useRef, useState } from "react";
import {
  activateGamePlan,
  activateManager,
  addScoutWishlistItem,
  deleteGamePlan,
  deleteManager,
  deleteSavedAnalysis,
  deleteScoutWishlistItem,
  fetchGamePlans,
  fetchHealth,
  fetchManagers,
  fetchNetworkInfo,
  fetchSavedAnalyses,
  fetchScoutWishlist,
  fetchSquad,
  updateMatchResult,
  upsertGamePlan,
  upsertManager,
} from "./lib/api";
import LandingView from "./components/LandingView";
import ManagersModal from "./components/ManagersModal";
import MatchAnalyzerView from "./components/MatchAnalyzerView";
import NavigationShell from "./components/NavigationShell";
import PitchView from "./components/PitchView";
import QuickScoutView from "./components/QuickScoutView";
import ReportsHistoryView from "./components/ReportsHistoryView";
import SquadView from "./components/SquadView";

const WORKSPACE_TABS = new Set(["scout", "squad", "pitch", "analyzer", "reports"]);

export default function App() {
  const [appMode, setAppMode] = useState("landing"); // "landing" | "workspace"
  const [activeTab, setActiveTab] = useState("pitch"); // "scout" | "squad" | "pitch" | "analyzer" | "reports"
  const [squadCount, setSquadCount] = useState(0);
  const [squadPlayers, setSquadPlayers] = useState([]);
  const [networkInfo, setNetworkInfo] = useState(null);
  const [backendOffline, setBackendOffline] = useState(false);

  const [reports, setReports] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [activeReport, setActiveReport] = useState(null);

  const [managers, setManagers] = useState([]);
  const [activeManager, setActiveManager] = useState(null);
  const [managersModalOpen, setManagersModalOpen] = useState(false);

  const [gamePlans, setGamePlans] = useState([]);
  const [activeGamePlan, setActiveGamePlan] = useState(null);

  const [scoutWishlist, setScoutWishlist] = useState([]);
  const [pitchContext, setPitchContext] = useState(null);
  const [pendingHalfTimeSubs, setPendingHalfTimeSubs] = useState(null);

  const [primaryAction, setPrimaryAction] = useState(null);
  const primaryActionClickRef = useRef(null);
  const [notifications, setNotifications] = useState([]);

  const registerPrimaryAction = useCallback((action) => {
    if (!action) {
      primaryActionClickRef.current = null;
      setPrimaryAction((prev) => (prev === null ? prev : null));
      return;
    }
    primaryActionClickRef.current = action.onClick;
    setPrimaryAction((prev) => {
      if (prev && prev.label === action.label && prev.disabled === Boolean(action.disabled)) {
        return prev;
      }
      return {
        label: action.label,
        disabled: Boolean(action.disabled),
        onClick: () => primaryActionClickRef.current?.(),
      };
    });
  }, []);

  const addNotification = useCallback((message) => {
    setNotifications((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        message,
        time: "Baru saja",
        unread: true,
      },
      ...prev.slice(0, 9),
    ]);
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const loadTacticalExtras = useCallback(async () => {
    try {
      const [mgrRes, planRes, wlRes] = await Promise.all([
        fetchManagers().catch(() => ({ managers: [], active_manager: null })),
        fetchGamePlans().catch(() => ({ plans: [], active_plan_id: null })),
        fetchScoutWishlist().catch(() => ({ items: [] })),
      ]);
      setManagers(mgrRes.managers || []);
      setActiveManager(mgrRes.active_manager || null);
      const loadedPlans = planRes.plans || [];
      setGamePlans(loadedPlans);
      setActiveGamePlan((current) => {
        if (current) {
          const refreshed = loadedPlans.find((p) => p.id === current.id);
          if (refreshed) return refreshed;
        }
        return loadedPlans.find((p) => p.is_active) || null;
      });
      setScoutWishlist(wlRes.items || []);
    } catch {
      // Optional extras degrade silently when backend offline.
    }
  }, []);

  const loadMetadata = useCallback(async () => {
    try {
      const [health, net, squadData] = await Promise.all([
        fetchHealth(),
        fetchNetworkInfo(),
        fetchSquad().catch(() => ({ total: 0, players: [] })),
      ]);
      setSquadCount(health.squad_count ?? squadData.total ?? 0);
      setSquadPlayers(squadData.players || []);
      setNetworkInfo(net);
      setBackendOffline(false);

      if ((squadData.total || 0) > 0) {
        setNotifications((prev) => {
          if (prev.some((n) => n.id === "init-squad")) return prev;
          return [
            ...prev,
            {
              id: "init-squad",
              message: `${squadData.total} pemain tersimpan di My Squad`,
              time: "Tersinkron",
              unread: false,
            },
          ];
        });
      }
    } catch {
      setNetworkInfo(null);
      setBackendOffline(true);
    }
  }, []);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError("");
    try {
      const data = await fetchSavedAnalyses();
      const list = data.reports || [];
      setReports(list);
      setAnalytics(data.analytics || null);
      setActiveReport((current) => current || list[0] || null);

      if (list.length > 0) {
        const latest = list[0];
        setNotifications((prev) => {
          if (prev.some((n) => n.id === `init-rep-${latest.report_id}`)) return prev;
          return [
            {
              id: `init-rep-${latest.report_id}`,
              message: `Formasi ${latest.recommended_formation} ${latest.recommended_team_playstyle?.playstyle || ""} tersimpan`,
              time: "Riwayat terbaru",
              unread: true,
            },
            ...prev,
          ];
        });
      }
    } catch (err) {
      setReportsError(err.message || "Tidak dapat memuat riwayat analisis.");
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
    loadReports();
    loadTacticalExtras();
  }, [loadMetadata, loadReports, loadTacticalExtras]);

  const enterWorkspace = useCallback((targetTab = "pitch") => {
    const safeTab = WORKSPACE_TABS.has(targetTab) ? targetTab : "pitch";
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setActiveTab(safeTab);
    setAppMode("workspace");
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  const selectWorkspaceTab = useCallback((nextTab) => {
    if (!WORKSPACE_TABS.has(nextTab)) return;
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  const openLanding = useCallback(() => {
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setAppMode("landing");
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  const handleOpenSquad = useCallback(() => enterWorkspace("squad"), [enterWorkspace]);
  const handleOpenPitch = useCallback(() => enterWorkspace("pitch"), [enterWorkspace]);
  const handleOpenAnalyzer = useCallback(() => enterWorkspace("analyzer"), [enterWorkspace]);

  const handleAnalysisComplete = useCallback(
    (newReport) => {
      setActiveGamePlan(null);
      setActiveReport(newReport);
      loadReports();
    },
    [loadReports]
  );

  const handleReportUpdated = useCallback(
    (updatedReport) => {
      setActiveReport((current) =>
        current && current.report_id === updatedReport.report_id ? updatedReport : current
      );
      loadReports();
    },
    [loadReports]
  );

  const handleSaveManager = useCallback(
    async (payload) => {
      const saved = await upsertManager(payload);
      await loadTacticalExtras();
      addNotification(`Manager ${saved.name} (${saved.booster_stat}) diaktifkan`);
      return saved;
    },
    [loadTacticalExtras, addNotification]
  );

  const handleActivateManager = useCallback(
    async (managerId) => {
      const activated = await activateManager(managerId);
      await loadTacticalExtras();
      addNotification(`Manager ${activated.name} aktif`);
    },
    [loadTacticalExtras, addNotification]
  );

  const handleDeleteManager = useCallback(
    async (managerId) => {
      await deleteManager(managerId);
      await loadTacticalExtras();
    },
    [loadTacticalExtras]
  );

  const handleSaveGamePlan = useCallback(
    async (payload) => {
      const saved = await upsertGamePlan(payload);
      setActiveGamePlan(saved);
      await loadTacticalExtras();
      return saved;
    },
    [loadTacticalExtras]
  );

  const handleSelectGamePlan = useCallback(
    async (plan) => {
      const activated = await activateGamePlan(plan.id);
      setActiveGamePlan(activated);
      await loadTacticalExtras();
    },
    [loadTacticalExtras]
  );

  const handleDeleteGamePlan = useCallback(
    async (planId) => {
      await deleteGamePlan(planId);
      setActiveGamePlan((curr) => (curr && curr.id === planId ? null : curr));
      await loadTacticalExtras();
    },
    [loadTacticalExtras]
  );

  const handleAddWishlist = useCallback(
    async (payload) => {
      await addScoutWishlistItem(payload);
      await loadTacticalExtras();
    },
    [loadTacticalExtras]
  );

  const handleRemoveWishlist = useCallback(
    async (itemId) => {
      await deleteScoutWishlistItem(itemId);
      await loadTacticalExtras();
    },
    [loadTacticalExtras]
  );

  const handleApplyHalfTimeSubs = useCallback(
    (subs) => {
      setPendingHalfTimeSubs(subs);
      enterWorkspace("pitch");
    },
    [enterWorkspace]
  );

  const handleConsumeHalfTimeSubs = useCallback(() => {
    setPendingHalfTimeSubs(null);
  }, []);

  async function handleUpdateReportResult(reportId, payload) {
    const updated = await updateMatchResult(reportId, payload);
    handleReportUpdated(updated);
    addNotification(`Hasil laga (${payload.match_result}) dicatat ke Reports`);
    return updated;
  }

  async function handleDeleteReport(reportId) {
    await deleteSavedAnalysis(reportId);
    setActiveReport((current) => (current && current.report_id === reportId ? null : current));
    await loadReports();
  }

  if (appMode === "landing") {
    return (
      <LandingView
        key="tactica-landing-mode"
        onEnterWorkspace={enterWorkspace}
      />
    );
  }

  return (
    <NavigationShell
      key="tactica-workspace-mode"
      activeTab={activeTab}
      onSelectTab={selectWorkspaceTab}
      onOpenLanding={openLanding}
      primaryAction={primaryAction}
      notifications={notifications}
      onMarkAllRead={markAllRead}
      networkInfo={networkInfo}
      backendOffline={backendOffline}
      onRetryConnection={loadMetadata}
    >
      {activeTab === "scout" && (
        <QuickScoutView
          squadPlayers={squadPlayers}
          wishlist={scoutWishlist}
          onAddWishlist={handleAddWishlist}
          onRemoveWishlist={handleRemoveWishlist}
          onRegisterPrimaryAction={registerPrimaryAction}
          onAddNotification={addNotification}
        />
      )}

      {activeTab === "squad" && (
        <SquadView
          onSquadCountChange={setSquadCount}
          onSquadLoaded={setSquadPlayers}
          onRegisterPrimaryAction={registerPrimaryAction}
          onAddNotification={addNotification}
          managers={managers}
          activeManager={activeManager}
          onSaveManager={handleSaveManager}
          onActivateManager={handleActivateManager}
          onDeleteManager={handleDeleteManager}
        />
      )}

      {activeTab === "pitch" && (
        <PitchView
          activeReport={activeReport}
          squadPlayers={squadPlayers}
          activeManager={activeManager}
          gamePlans={gamePlans}
          activeGamePlan={activeGamePlan}
          pendingHalfTimeSubs={pendingHalfTimeSubs}
          onConsumeHalfTimeSubs={handleConsumeHalfTimeSubs}
          onSelectGamePlan={handleSelectGamePlan}
          onSaveGamePlan={handleSaveGamePlan}
          onDeleteGamePlan={handleDeleteGamePlan}
          onOpenManagersModal={() => setManagersModalOpen(true)}
          onPitchContextChange={setPitchContext}
          onReportUpdated={handleReportUpdated}
          onRegisterPrimaryAction={registerPrimaryAction}
          onAddNotification={addNotification}
          onOpenSquad={handleOpenSquad}
        />
      )}

      {activeTab === "analyzer" && (
        <MatchAnalyzerView
          squadCount={squadCount}
          activeReport={activeReport}
          pitchContext={pitchContext}
          onAnalysisComplete={handleAnalysisComplete}
          onApplyHalfTimeSubs={handleApplyHalfTimeSubs}
          onOpenPitch={handleOpenPitch}
          onOpenSquad={handleOpenSquad}
          onRegisterPrimaryAction={registerPrimaryAction}
          onAddNotification={addNotification}
        />
      )}

      {activeTab === "reports" && (
        <ReportsHistoryView
          reports={reports}
          analytics={analytics}
          loading={reportsLoading}
          error={reportsError}
          onRefresh={loadReports}
          onOpenReportInPitch={(report) => {
            setActiveGamePlan(null);
            setActiveReport(report);
            enterWorkspace("pitch");
          }}
          onUpdateReportResult={handleUpdateReportResult}
          onDeleteReport={handleDeleteReport}
          onNewAnalysis={handleOpenAnalyzer}
          onRegisterPrimaryAction={registerPrimaryAction}
        />
      )}

      {/* Shared Managers Modal accessible directly from Pitch */}
      <ManagersModal
        open={managersModalOpen}
        managers={managers}
        onClose={() => setManagersModalOpen(false)}
        onSaveManager={handleSaveManager}
        onActivateManager={handleActivateManager}
        onDeleteManager={handleDeleteManager}
      />
    </NavigationShell>
  );
}
