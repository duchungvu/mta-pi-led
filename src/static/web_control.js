"use strict";

const state = {
  version: 1,
  stations: [],
  stationCatalog: [],
  stationById: new Map(),
  rotationSeconds: 5,
  refreshSeconds: 30,
  citibikeStationId: "",
  serverUrl: "",
  eventsBound: false,
  isSaving: false,
  saveQueued: false,
  autoSaveTimer: null,
  revision: 0,
};

const elements = {};
const dragState = {
  row: null,
  placeholder: null,
  preview: null,
  pointerId: null,
  initialOrder: "",
  previewTop: 0,
  pointerOffsetY: 0,
};

const ICONS = {
  grip: `
    <svg class="action-icon" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="7" cy="5" r="1.4" fill="currentColor"></circle>
      <circle cx="13" cy="5" r="1.4" fill="currentColor"></circle>
      <circle cx="7" cy="10" r="1.4" fill="currentColor"></circle>
      <circle cx="13" cy="10" r="1.4" fill="currentColor"></circle>
      <circle cx="7" cy="15" r="1.4" fill="currentColor"></circle>
      <circle cx="13" cy="15" r="1.4" fill="currentColor"></circle>
    </svg>
  `,
  close: `
    <svg class="action-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>
    </svg>
  `,
};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindSetupEvents();
  registerServiceWorker();
  startConnectionFlow();
});

function cacheElements() {
  elements.connectionSetup = document.getElementById("connection-setup");
  elements.mainApp = document.getElementById("main-app");
  elements.serverUrlInput = document.getElementById("server-url");
  elements.testConnection = document.getElementById("test-connection");
  elements.skipSetup = document.getElementById("skip-setup");
  elements.setupStatus = document.getElementById("setup-status");
  elements.connectionBanner = document.getElementById("connection-banner");
  elements.connectionStatus = document.getElementById("connection-status");
  elements.retryConnection = document.getElementById("retry-connection");
  elements.changeServer = document.getElementById("change-server");
  elements.flash = document.getElementById("flash");
  elements.saveStatus = document.getElementById("save-status");
  elements.rotationInput = document.getElementById("rotation-seconds");
  elements.refreshInput = document.getElementById("refresh-seconds");
  elements.stationCount = document.getElementById("station-count");
  elements.stationCountLabel = document.getElementById("station-count-label");
  elements.stationsTitle = document.getElementById("stations-title");
  elements.selectedStations = document.getElementById("selected-stations");
  elements.searchInput = document.getElementById("station-search");
  elements.searchResults = document.getElementById("search-results");
}

function getServerUrl() {
  return localStorage.getItem("serverUrl") || "";
}

function setServerUrl(url) {
  localStorage.setItem("serverUrl", url);
  state.serverUrl = url;
}

function apiUrl(path) {
  return state.serverUrl + path;
}

async function startConnectionFlow() {
  const saved = getServerUrl();
  if (saved) {
    state.serverUrl = saved;
    await showMainApp();
    return;
  }

  try {
    const response = await fetch("/api/ping");
    const payload = await response.json();
    if (response.ok && payload.status === "ok") {
      setServerUrl("");
      await showMainApp();
      return;
    }
  } catch {
    // First-run connection setup handles an unavailable same-origin server.
  }

  showSetup(false);
}

function showSetup(allowCancel) {
  elements.connectionSetup.hidden = false;
  elements.mainApp.hidden = true;
  elements.skipSetup.hidden = !allowCancel;
  elements.serverUrlInput.value = state.serverUrl;
  elements.setupStatus.textContent = "";
  elements.setupStatus.className = "setup-status";
  elements.serverUrlInput.focus();
}

async function showMainApp() {
  elements.connectionSetup.hidden = true;
  elements.mainApp.hidden = false;
  bindMainEvents();
  await initialize();
}

function bindSetupEvents() {
  elements.testConnection.addEventListener("click", testConnection);
  elements.serverUrlInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      testConnection();
    }
  });

  elements.skipSetup.addEventListener("click", () => {
    elements.connectionSetup.hidden = true;
    elements.mainApp.hidden = false;
  });
}

async function testConnection() {
  const url = elements.serverUrlInput.value.trim().replace(/\/+$/, "");
  elements.setupStatus.textContent = "Connecting…";
  elements.setupStatus.className = "setup-status";
  elements.testConnection.disabled = true;

  try {
    const response = await fetch(url + "/api/ping");
    const payload = await response.json();
    if (!response.ok || payload.status !== "ok") {
      throw new Error("Unexpected response from server.");
    }

    elements.setupStatus.textContent = "Connected";
    elements.setupStatus.className = "setup-status ok";
    setServerUrl(url);
    await showMainApp();
  } catch (error) {
    elements.setupStatus.textContent =
      error.message || "Cannot reach server. Check the URL and try again.";
    elements.setupStatus.className = "setup-status error";
  } finally {
    elements.testConnection.disabled = false;
  }
}

function bindMainEvents() {
  if (state.eventsBound) {
    return;
  }
  state.eventsBound = true;

  elements.searchInput.addEventListener("input", renderSearchResults);
  elements.rotationInput.addEventListener("change", () => {
    state.rotationSeconds = parsePositiveInt(elements.rotationInput.value, 5);
    queueAutoSave();
  });
  elements.refreshInput.addEventListener("change", () => {
    state.refreshSeconds = parsePositiveInt(elements.refreshInput.value, 30);
    queueAutoSave();
  });
  elements.retryConnection.addEventListener("click", initialize);
  elements.changeServer.addEventListener("click", () => showSetup(true));
  document.addEventListener("pointermove", moveActiveDrag, true);
  document.addEventListener("pointerup", finishActiveDrag, true);
  document.addEventListener("pointercancel", finishActiveDrag, true);
}

async function initialize() {
  updateConnectionState(true);
  setSaveStatus("saving", "Loading…");

  try {
    await Promise.all([loadStationCatalog(), loadConfig()]);
    renderAll();
    elements.connectionBanner.hidden = true;
    updateConnectionState(false);
    setSaveStatus("saved", "Saved");
  } catch (error) {
    showConnectionError();
    setSaveStatus("error", "Unavailable");
    setFlash("error", `Failed to load board settings: ${error.message}`);
  }
}

async function loadStationCatalog() {
  const payload = await fetchJson("/api/stations");
  const stations = Array.isArray(payload.stations) ? payload.stations : [];

  state.stationCatalog = stations;
  state.stationById.clear();
  for (const station of stations) {
    state.stationById.set(station.station_id, station);
  }
}

async function loadConfig() {
  const payload = await fetchJson("/api/board/config");
  const config = payload.config || {};

  state.version = Number(config.version) || 1;
  state.stations = Array.isArray(config.stations) ? config.stations.slice() : [];
  state.rotationSeconds = parsePositiveInt(config.rotation_seconds, 5);
  state.refreshSeconds = parsePositiveInt(config.refresh_seconds, 30);
  state.citibikeStationId = config.citibike_station_id || "";
  state.revision = 0;

  const warnings = Array.isArray(payload.warnings) ? payload.warnings : [];
  setFlash(warnings.length > 0 ? "error" : "", warnings.join(" "));
}

function renderAll() {
  renderSettings();
  renderSelectedStations();
  renderSearchResults();
}

function renderSettings() {
  setSelectValue(elements.rotationInput, state.rotationSeconds, "seconds");
  setSelectValue(elements.refreshInput, state.refreshSeconds, "seconds");
}

function setSelectValue(select, value, unit) {
  select.querySelectorAll("option[data-custom]").forEach((option) => option.remove());
  const stringValue = String(value);
  const existing = Array.from(select.options).some((option) => option.value === stringValue);

  if (!existing) {
    const custom = document.createElement("option");
    custom.value = stringValue;
    custom.textContent = `${stringValue} ${unit}`;
    custom.dataset.custom = "true";
    select.appendChild(custom);
  }
  select.value = stringValue;
}

function renderSelectedStations() {
  elements.selectedStations.textContent = "";

  if (state.stations.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "No stations are configured.";
    elements.selectedStations.appendChild(empty);
    updateStationCount();
    return;
  }

  state.stations.forEach((stationId, index) => {
    const station = state.stationById.get(stationId) || {
      station_id: stationId,
      name: stationId,
      lines: [],
    };
    elements.selectedStations.appendChild(createSelectedStationRow(station, index));
  });

  updateStationCount();
}

function createSelectedStationRow(station, index) {
  const row = document.createElement("li");
  row.className = "station-row";
  row.dataset.stationId = station.station_id;

  const dragHandle = document.createElement("button");
  dragHandle.type = "button";
  dragHandle.className = "drag-handle";
  dragHandle.innerHTML = ICONS.grip;
  dragHandle.setAttribute(
    "aria-label",
    `Drag ${station.name} to change its position. Use arrow keys to move it.`
  );
  attachDragHandlers(dragHandle, row, station.station_id);

  const order = document.createElement("span");
  order.className = "order-number";
  order.textContent = String(index + 1).padStart(2, "0");

  const copy = document.createElement("div");
  copy.className = "station-copy";
  const name = document.createElement("strong");
  name.textContent = station.name;
  const code = document.createElement("small");
  code.textContent = `Station ${station.station_id}`;
  copy.append(name, code);

  const logos = createRouteLogos(station.lines);

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "remove-button";
  removeButton.innerHTML = ICONS.close;
  removeButton.disabled = state.stations.length <= 1;
  removeButton.setAttribute("aria-label", `Remove ${station.name} from the board`);
  removeButton.addEventListener("click", () => removeStation(station.station_id));

  row.append(dragHandle, order, copy, logos, removeButton);
  return row;
}

function createRouteLogos(lines) {
  const logos = document.createElement("div");
  logos.className = "line-logos";
  logos.setAttribute("aria-label", `${lines.join(", ")} trains`);

  for (const line of lines) {
    const image = document.createElement("img");
    image.className = "line-logo";
    image.src = `/route-icons/${encodeURIComponent(line)}.png`;
    image.alt = `${line} train`;
    image.width = 28;
    image.height = 28;
    logos.appendChild(image);
  }
  return logos;
}

function renderSearchResults() {
  const query = elements.searchInput.value.trim().toLowerCase();
  elements.searchResults.textContent = "";

  if (!query) {
    return;
  }

  const matches = state.stationCatalog
    .filter((station) => {
      if (state.stations.includes(station.station_id)) {
        return false;
      }
      const searchable = `${station.station_id} ${station.name} ${station.lines.join(" ")}`.toLowerCase();
      return searchable.includes(query);
    })
    .slice(0, 6);

  if (matches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "No matching stations.";
    elements.searchResults.appendChild(empty);
    return;
  }

  for (const station of matches) {
    const item = document.createElement("li");
    item.className = "search-result";

    const copy = document.createElement("div");
    copy.className = "search-copy";
    const name = document.createElement("strong");
    name.textContent = station.name;
    const code = document.createElement("small");
    code.textContent = `Station ${station.station_id}`;
    copy.append(name, code);

    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "add-button";
    addButton.textContent = "Add";
    addButton.setAttribute("aria-label", `Add ${station.name} to the board`);
    addButton.addEventListener("click", () => addStation(station.station_id));

    item.append(copy, createRouteLogos(station.lines), addButton);
    elements.searchResults.appendChild(item);
  }
}

function addStation(stationId) {
  if (!state.stationById.has(stationId) || state.stations.includes(stationId)) {
    return;
  }

  state.stations.push(stationId);
  elements.searchInput.value = "";
  renderSelectedStations();
  renderSearchResults();
  queueAutoSave();
}

function removeStation(stationId) {
  if (state.stations.length <= 1) {
    setFlash("error", "The board needs at least one station.");
    return;
  }

  state.stations = state.stations.filter((value) => value !== stationId);
  renderSelectedStations();
  renderSearchResults();
  queueAutoSave();
}

function moveStationWithKeyboard(stationId, direction) {
  const currentIndex = state.stations.indexOf(stationId);
  const nextIndex = currentIndex + direction;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= state.stations.length) {
    return;
  }

  const reordered = state.stations.slice();
  [reordered[currentIndex], reordered[nextIndex]] = [
    reordered[nextIndex],
    reordered[currentIndex],
  ];
  state.stations = reordered;
  renderSelectedStations();
  queueAutoSave();

  requestAnimationFrame(() => {
    const row = elements.selectedStations.querySelector(
      `[data-station-id="${CSS.escape(stationId)}"]`
    );
    row?.querySelector(".drag-handle")?.focus();
  });
}

function attachDragHandlers(handle, row, stationId) {
  handle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      return;
    }
    event.preventDefault();
    moveStationWithKeyboard(stationId, event.key === "ArrowUp" ? -1 : 1);
  });

  row.addEventListener("pointerdown", (event) => {
    startDrag(event, row, handle);
  });
}

function startDrag(event, row, handle) {
  const target = event.target instanceof Element ? event.target : null;
  const interactiveTarget = target?.closest("button, a, input, select, textarea");
  const isSecondaryMouseButton = event.pointerType === "mouse" && event.button !== 0;

  if (dragState.row || isSecondaryMouseButton || (interactiveTarget && interactiveTarget !== handle)) {
    return;
  }

  const bounds = row.getBoundingClientRect();
  const placeholder = createDragPlaceholder(bounds.height);
  const preview = createDragPreview(row, bounds);

  dragState.row = row;
  dragState.placeholder = placeholder;
  dragState.preview = preview;
  dragState.pointerId = event.pointerId;
  dragState.initialOrder = stationOrderFromDom().join("|");
  dragState.previewTop = bounds.top;
  dragState.pointerOffsetY = event.clientY - bounds.top;
  row.replaceWith(placeholder);
  document.body.append(preview);
  document.body.classList.add("is-dragging-station");
  event.preventDefault();
}

function moveActiveDrag(event) {
  const row = dragState.row;
  if (!row || !dragState.placeholder || dragState.pointerId !== event.pointerId) {
    return;
  }

  updateDragPreview(event.clientY);
  const targetRow = document.elementFromPoint(event.clientX, event.clientY)?.closest(".station-row");
  if (!targetRow || targetRow.parentElement !== elements.selectedStations) {
    return;
  }

  const bounds = targetRow.getBoundingClientRect();
  const insertionPoint = event.clientY > bounds.top + bounds.height / 2
    ? targetRow.nextSibling
    : targetRow;
  moveDragPlaceholder(insertionPoint);
  event.preventDefault();
}

function finishActiveDrag(event) {
  const row = dragState.row;
  const placeholder = dragState.placeholder;
  if (!row || !placeholder || dragState.pointerId !== event.pointerId) {
    return;
  }

  placeholder.replaceWith(row);
  dragState.preview?.remove();
  document.body.classList.remove("is-dragging-station");

  updateOrderNumbersFromDom();
  const nextOrder = stationOrderFromDom();
  const changed = nextOrder.join("|") !== dragState.initialOrder;

  dragState.row = null;
  dragState.placeholder = null;
  dragState.preview = null;
  dragState.pointerId = null;
  dragState.initialOrder = "";
  dragState.previewTop = 0;
  dragState.pointerOffsetY = 0;

  if (changed) {
    state.stations = nextOrder;
    queueAutoSave();
  }
}

function createDragPlaceholder(height) {
  const placeholder = document.createElement("li");
  placeholder.className = "station-drag-placeholder";
  placeholder.style.height = `${height}px`;
  placeholder.setAttribute("aria-hidden", "true");
  return placeholder;
}

function createDragPreview(row, bounds) {
  const preview = row.cloneNode(true);
  preview.classList.add("station-drag-preview");
  preview.setAttribute("aria-hidden", "true");
  preview.style.left = `${bounds.left}px`;
  preview.style.top = `${bounds.top}px`;
  preview.style.width = `${bounds.width}px`;
  preview.style.height = `${bounds.height}px`;
  return preview;
}

function updateDragPreview(pointerY) {
  const offsetY = pointerY - dragState.pointerOffsetY - dragState.previewTop;
  dragState.preview.style.transform = `translate3d(0, ${offsetY}px, 0) scale(1.015)`;
}

function moveDragPlaceholder(insertionPoint) {
  const placeholder = dragState.placeholder;
  if (placeholder.nextSibling === insertionPoint || placeholder === insertionPoint) {
    return;
  }

  const previousPositions = new Map(
    Array.from(elements.selectedStations.querySelectorAll(".station-row"))
      .map((item) => [item, item.getBoundingClientRect().top])
  );
  elements.selectedStations.insertBefore(placeholder, insertionPoint);
  animateStationRows(previousPositions);
}

function animateStationRows(previousPositions) {
  elements.selectedStations.querySelectorAll(".station-row").forEach((item) => {
    const previousTop = previousPositions.get(item);
    const nextTop = item.getBoundingClientRect().top;
    const offsetY = previousTop - nextTop;
    if (!offsetY) {
      return;
    }

    item.getAnimations?.().forEach((animation) => animation.cancel());
    item.animate?.(
      [
        { transform: `translateY(${offsetY}px)` },
        { transform: "translateY(0)" },
      ],
      { duration: 170, easing: "cubic-bezier(0.2, 0, 0, 1)" }
    );
  });
}

function stationOrderFromDom() {
  return Array.from(elements.selectedStations.querySelectorAll(".station-row"))
    .map((row) => row.dataset.stationId)
    .filter(Boolean);
}

function updateOrderNumbersFromDom() {
  elements.selectedStations.querySelectorAll(".station-row").forEach((row, index) => {
    row.querySelector(".order-number").textContent = String(index + 1).padStart(2, "0");
  });
}

function updateStationCount() {
  const count = state.stations.length;
  elements.stationCount.textContent = String(count);
  elements.stationCountLabel.textContent = `${count === 1 ? "station" : "stations"} on board`;
}

function queueAutoSave() {
  state.revision += 1;
  setSaveStatus("saving", "Saving…");
  setFlash("", "");
  if (state.autoSaveTimer) {
    window.clearTimeout(state.autoSaveTimer);
  }
  state.autoSaveTimer = window.setTimeout(() => {
    state.autoSaveTimer = null;
    saveConfig();
  }, 350);
}

async function saveConfig() {
  if (state.stations.length === 0) {
    setSaveStatus("error", "Not saved");
    setFlash("error", "The board needs at least one station.");
    return;
  }

  if (state.isSaving) {
    state.saveQueued = true;
    return;
  }

  const payload = {
    version: state.version,
    stations: state.stations.slice(),
    rotation_seconds: state.rotationSeconds,
    refresh_seconds: state.refreshSeconds,
    citibike_station_id: state.citibikeStationId,
  };
  const saveRevision = state.revision;

  state.isSaving = true;
  setSaveStatus("saving", "Saving…");

  try {
    const response = await fetch(apiUrl("/api/board/config"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();

    if (response.status === 409) {
      await loadConfig();
      renderAll();
      setFlash("error", "The board changed elsewhere. Latest settings were reloaded.");
      setSaveStatus("error", "Reloaded");
      return;
    }

    if (!response.ok) {
      const message = Array.isArray(body.errors) ? body.errors.join(" ") : "Save failed.";
      throw new Error(message);
    }

    const saved = body.config || {};
    state.version = Number(saved.version) || state.version + 1;
    if (state.revision === saveRevision) {
      state.stations = Array.isArray(saved.stations) ? saved.stations.slice() : state.stations;
      state.rotationSeconds = parsePositiveInt(saved.rotation_seconds, state.rotationSeconds);
      state.refreshSeconds = parsePositiveInt(saved.refresh_seconds, state.refreshSeconds);
      state.citibikeStationId = saved.citibike_station_id || state.citibikeStationId;
    }
    updateConnectionState(false);
    elements.connectionBanner.hidden = true;
    setSaveStatus("saved", "Saved just now");
  } catch (error) {
    showConnectionError();
    setSaveStatus("error", "Not saved");
    setFlash("error", `Could not save changes: ${error.message}`);
  } finally {
    state.isSaving = false;
    if (state.saveQueued) {
      state.saveQueued = false;
      await saveConfig();
    }
  }
}

async function fetchJson(path) {
  const response = await fetch(apiUrl(path));
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }
  return response.json();
}

function parsePositiveInt(value, fallbackValue) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackValue;
}

function setSaveStatus(type, message) {
  elements.saveStatus.className = `save-status ${type}`;
  elements.saveStatus.textContent = message;
}

function setFlash(type, message) {
  elements.flash.className = type ? `flash ${type}` : "flash";
  elements.flash.textContent = message;
}

function updateConnectionState(offline) {
  elements.connectionStatus.className = offline
    ? "connection-status offline"
    : "connection-status";
  elements.connectionStatus.innerHTML = `
    <span class="online-dot" aria-hidden="true"></span>
    ${offline ? "Offline" : "Connected"}
  `;
}

function showConnectionError() {
  elements.connectionBanner.hidden = false;
  updateConnectionState(true);
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  const register = async () => {
    try {
      await removeLegacyServiceWorkers();
      await navigator.serviceWorker.register("/service-worker.js", { scope: "/" });
    } catch (error) {
      console.warn("Service worker registration failed:", error);
    }
  };

  if (document.readyState === "complete") {
    register();
  } else {
    window.addEventListener("load", register, { once: true });
  }
}

async function removeLegacyServiceWorkers() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  const legacyRegistrations = registrations.filter((registration) => {
    const worker = registration.active || registration.waiting || registration.installing;
    return worker && new URL(worker.scriptURL).pathname === "/static/sw.js";
  });

  await Promise.all(legacyRegistrations.map((registration) => registration.unregister()));
}
