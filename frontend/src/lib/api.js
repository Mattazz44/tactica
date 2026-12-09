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

export async function refreshSquadImages() {
  return parseResponse(
    await fetch(`${getApiBaseUrl()}/api/squad/refresh-images`, {
      method: "POST",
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
