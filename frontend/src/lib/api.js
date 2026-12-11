const API_PORT = import.meta.env.VITE_API_PORT || "8000";

// Resolve host dynamically so Xiaomi Pad 7 and phones on Wi-Fi call the PC LAN IP instead of localhost.
export function getApiBaseUrl() {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "");
  }
  const protocol = window.location.protocol === "https:" ? "https:" : "http:";
  const hostname = window.location.hostname || "localhost";
  return `${protocol}//${hostname}:${API_PORT}`;
}

export function resolveMediaUrl(url) {
  const cleaned = String(url || "").trim();
  if (!cleaned) return "";
  if (cleaned.startsWith("/")) {
    return `${getApiBaseUrl()}${cleaned}`;
  }
  return cleaned;
}

async function parseResponse(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail =
      (payload && typeof payload.detail === "string" && payload.detail) ||
      `Request failed (${response.status}).`;
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }
  return payload;
}

export async function fetchHealth() {
  return parseResponse(await fetch(`${getApiBaseUrl()}/api/health`));
}

export async function fetchNetworkInfo() {
  return parseResponse(await fetch(`${getApiBaseUrl()}/api/network-info`));
}

export async function fetchSquad({ position = "ALL", search = "", supersubOnly = false } = {}) {
  const params = new URLSearchParams();
  if (position && position !== "ALL") params.set("position", position);
  if (search && search.trim()) params.set("search", search.trim());
  if (supersubOnly) params.set("supersub_only", "true");
  const qs = params.toString() ? `?${params.toString()}` : "";
  return parseResponse(await fetch(`${getApiBaseUrl()}/api/squad${qs}`));
}

export async function uploadSquadScreenshots(files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/squad/upload`, {
      method: "POST",
      body: formData,
    })
  );
}

export async function upsertManualPlayer(player) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/squad`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(player),
    })
  );
}

export async function quickUpdatePlayer(playerId, updates) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/squad/${playerId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    })
  );
}

export async function refreshSquadImages({ force = false } = {}) {
  const qs = force ? "?force=true" : "";
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/squad/refresh-images${qs}`, {
      method: "POST",
    })
  );
}

export async function uploadPlayerAvatar(playerId, file) {
  const formData = new FormData();
  formData.append("file", file);
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/squad/${playerId}/avatar`, {
      method: "POST",
      body: formData,
    })
  );
}

export async function deleteSquadPlayer(playerId) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/squad/${playerId}`, { method: "DELETE" })
  );
}

export async function analyzeMatch({ matchStatsImages, gameplayImages = [], notes = "" }) {
  const formData = new FormData();
  for (const file of matchStatsImages) {
    formData.append("match_stats_images", file);
  }
  for (const file of gameplayImages) {
    formData.append("gameplay_images", file);
  }
  if (notes && notes.trim()) {
    formData.append("notes", notes.trim());
  }
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/analyze-match`, {
      method: "POST",
      body: formData,
    })
  );
}

export async function quickScoutOpponent({ opponentImage, notes = "" }) {
  const formData = new FormData();
  formData.append("opponent_image", opponentImage);
  if (notes && notes.trim()) {
    formData.append("notes", notes.trim());
  }
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/quick-scout`, {
      method: "POST",
      body: formData,
    })
  );
}

export async function updateMatchResult(reportId, payload) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/analyses/${reportId}/result`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function updateReportLineup(reportId, payload) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/analyses/${reportId}/lineup`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function fetchSavedAnalyses() {
  return parseResponse(await fetch(`${getApiBaseUrl()}/api/analyses`));
}

export async function deleteSavedAnalysis(reportId) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/analyses/${reportId}`, { method: "DELETE" })
  );
}

// ==================== MANAGERS & BOOSTER ====================

export async function fetchManagers() {
  return parseResponse(await fetch(`${getApiBaseUrl()}/api/managers`));
}

export async function upsertManager(payload) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/managers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function activateManager(managerId) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/managers/${managerId}/activate`, {
      method: "PATCH",
    })
  );
}

export async function deleteManager(managerId) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/managers/${managerId}`, {
      method: "DELETE",
    })
  );
}

// ==================== MULTI-GAME PLAN SLOTS ====================

export async function fetchGamePlans() {
  return parseResponse(await fetch(`${getApiBaseUrl()}/api/game-plans`));
}

export async function upsertGamePlan(payload) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/game-plans`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function activateGamePlan(planId) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/game-plans/${planId}/activate`, {
      method: "PATCH",
    })
  );
}

export async function deleteGamePlan(planId) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/game-plans/${planId}`, {
      method: "DELETE",
    })
  );
}

// ==================== SCOUT WISHLIST & AI RECOMMENDER ====================

export async function fetchScoutWishlist() {
  return parseResponse(await fetch(`${getApiBaseUrl()}/api/scout/wishlist`));
}

export async function addScoutWishlistItem(payload) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/scout/wishlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function deleteScoutWishlistItem(itemId) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/scout/wishlist/${itemId}`, {
      method: "DELETE",
    })
  );
}

export async function fetchScoutRecommendations(payload = {}) {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/scout/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

// ==================== HALF-TIME QUICK ADJUSTER ====================

export async function fetchHalfTimeAdjust({
  matchState = "drawing",
  scoreLine = "0-0",
  currentFormation = "4-3-3",
  currentPlaystyle = "Long Ball Counter",
  currentXI = [],
  currentBench = [],
  statsImage = null,
}) {
  const formData = new FormData();
  formData.append("match_state", matchState);
  formData.append("score_line", scoreLine);
  formData.append("current_formation", currentFormation);
  formData.append("current_playstyle", currentPlaystyle);
  if (currentXI.length > 0) {
    formData.append("current_xi_json", JSON.stringify(currentXI));
  }
  if (currentBench.length > 0) {
    formData.append("current_bench_json", JSON.stringify(currentBench));
  }
  if (statsImage) {
    formData.append("stats_image", statsImage);
  }
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/half-time-adjust`, {
      method: "POST",
      body: formData,
    })
  );
}
