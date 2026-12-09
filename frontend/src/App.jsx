import { useCallback, useEffect, useState } from "react";
import {
  deleteSavedAnalysis,
  fetchHealth,
  fetchNetworkInfo,
  fetchSavedAnalyses,
  updateMatchResult,
} from "./lib/api";
import MatchAnalyzerView from "./components/MatchAnalyzerView";
import NavigationShell from "./components/NavigationShell";
import ReportsHistoryView from "./components/ReportsHistoryView";
import SquadView from "./components/SquadView";

function getInitialTheme() {
  try {
    return localStorage.getItem("tactica-theme-v2") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [activeTab, setActiveTab] = useState("analyzer");
  const [squadCount, setSquadCount] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(null);
  const [networkInfo, setNetworkInfo] = useState(null);
  const [networkLoading, setNetworkLoading] = useState(true);
  const [backendOffline, setBackendOffline] = useState(false);

  const [reports, setReports] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [activeReport, setActiveReport] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("tactica-theme-v2", theme);
    } catch {
      // Ignore storage errors in private browsing modes.
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const loadMetadata = useCallback(async () => {
    setNetworkLoading(true);
    try {
      const [health, net] = await Promise.all([fetchHealth(), fetchNetworkInfo()]);
      setSquadCount(health.squad_count ?? 0);
      setGeminiConfigured(Boolean(health.gemini_configured));
      setNetworkInfo(net);
      setBackendOffline(false);
    } catch {
      setNetworkInfo(null);
      setBackendOffline(true);
    } finally {
      setNetworkLoading(false);
    }
  }, []);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setReportsError("");
    try {
      const data = await fetchSavedAnalyses();
      setReports(data.reports || []);
      setAnalytics(data.analytics || null);
      setActiveReport((current) => current || (data.reports && data.reports[0]) || null);
    } catch (err) {
      setReportsError(err.message || "Could not load saved match reports.");
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
    loadReports();
  }, [loadMetadata, loadReports]);

  function handleAnalysisComplete(newReport) {
    setActiveReport(newReport);
    loadReports();
  }

  function handleReportUpdated(updatedReport) {
    setActiveReport((current) =>
      current && current.report_id === updatedReport.report_id ? updatedReport : current
    );
    loadReports();
  }

  async function handleUpdateReportResult(reportId, payload) {
    const updated = await updateMatchResult(reportId, payload);
    handleReportUpdated(updated);
    return updated;
  }

  async function handleDeleteReport(reportId) {
    await deleteSavedAnalysis(reportId);
    setActiveReport((current) =>
      current && current.report_id === reportId ? null : current
    );
    await loadReports();
  }

  return (
    <NavigationShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      squadCount={squadCount}
      reportCount={reports.length}
      networkInfo={networkInfo}
      networkLoading={networkLoading}
      backendOffline={backendOffline}
      onRetryConnection={() => {
        loadMetadata();
        loadReports();
      }}
      geminiConfigured={geminiConfigured}
      theme={theme}
      onSetTheme={setTheme}
      onToggleTheme={toggleTheme}
    >
      {activeTab === "analyzer" && (
        <MatchAnalyzerView
          squadCount={squadCount}
          activeReport={activeReport}
          onAnalysisComplete={handleAnalysisComplete}
          onReportUpdated={handleReportUpdated}
          onGoToSquad={() => setActiveTab("squad")}
        />
      )}

      {activeTab === "squad" && (
        <SquadView
          onSquadCountChange={setSquadCount}
          onOpenAnalyzer={() => setActiveTab("analyzer")}
        />
      )}

      {activeTab === "reports" && (
        <ReportsHistoryView
          reports={reports}
          analytics={analytics}
          loading={reportsLoading}
          error={reportsError}
          onRetry={loadReports}
          onSelectReport={(report) => {
            setActiveReport(report);
            setActiveTab("analyzer");
          }}
          onUpdateResult={handleUpdateReportResult}
          onDeleteReport={handleDeleteReport}
          onGoToAnalyzer={() => setActiveTab("analyzer")}
        />
      )}
    </NavigationShell>
  );
}
