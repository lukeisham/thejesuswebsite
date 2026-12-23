/**
 * Admin maps holding pen module.
 *
 * Renders the records with no pin as draggable chips above the map canvas
 * (GET /maps/admin/unplaced, api/routes/maps.js), narrowed by the category and
 * title filter of admin/diagrams/maps.html.
 * Dropping a chip onto the map stages a new pin locally (no API call).
 * Depends on AdminMapsRender for coordinate conversion and AdminMapsStaged
 * for the staged-changes store, and on `AdminEraUtils.eraToKebab`
 * (admin-era-utils.js) for the chip's `era--<kebab>` class.
 *
 * @module admin-maps/maps-holding-pen
 */

window.AdminMapsHoldingPen = {};
const HoldingPen = window.AdminMapsHoldingPen;

/* ── State ────────────────────────────────────────────────────────────────── */

/** @type {HTMLElement|null}  Holds chips only: a render clears it. */
let penList = null;

/** @type {Array<Object>} */
let unplacedEvidence = [];

/** @type {Object|null}  Evidence chip selected for click-to-place. */
let selectedEvidence = null;

/** @type {HTMLElement|null} */
let selectedChipEl = null;

/* ── Initialisation ───────────────────────────────────────────────────────── */

/**
 * Cache DOM refs and wire the filter, the drop target and click-to-place.
 */
HoldingPen.init = function () {
  penList = document.getElementById("holding-pen-list");

  // A chip that the filter hides must not stay armed for the next map click.
  const onFilter = () => {
    HoldingPen.clearSelection();
    HoldingPen.render();
  };
  document.getElementById("holding-pen-category")?.addEventListener("change", onFilter);
  document.getElementById("holding-pen-search")?.addEventListener("input", onFilter);

  const canvas = document.getElementById("map-canvas");
  if (canvas) {
    canvas.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      canvas.classList.add("holding-pen--drop-target");
    });
    canvas.addEventListener("dragleave", () => {
      canvas.classList.remove("holding-pen--drop-target");
    });
    canvas.addEventListener("drop", HoldingPen.onDrop);
    canvas.addEventListener("click", HoldingPen.onCanvasClick);
  }
};

/* ── Click-to-place selection ─────────────────────────────────────────────── */

/**
 * Select a chip, arming the canvas so the next click places it there.
 * Selecting again deselects.
 *
 * @param {Object} evidence
 * @param {HTMLElement} chipEl
 */
HoldingPen.selectChip = function (evidence, chipEl) {
  if (selectedEvidence && selectedEvidence.id === evidence.id) {
    HoldingPen.clearSelection();
    return;
  }

  if (selectedChipEl) {
    selectedChipEl.classList.remove("holding-pen__chip--selected");
  }

  selectedEvidence = evidence;
  selectedChipEl = chipEl;
  chipEl.classList.add("holding-pen__chip--selected");

  const canvas = document.getElementById("map-canvas");
  if (canvas) canvas.classList.add("admin-map-canvas--adding");
};

/**
 * Clear the current chip selection and disarm the canvas.
 */
HoldingPen.clearSelection = function () {
  if (selectedChipEl) {
    selectedChipEl.classList.remove("holding-pen__chip--selected");
  }
  selectedEvidence = null;
  selectedChipEl = null;

  const canvas = document.getElementById("map-canvas");
  if (canvas) canvas.classList.remove("admin-map-canvas--adding");
};

/* ── Loading ──────────────────────────────────────────────────────────────── */

/**
 * Fetch the unpinned records and render the pen. The list is the same
 * for every map.
 *
 * @param {number} mapId
 * @returns {Promise<void>}
 */
HoldingPen.loadForMap = async function (mapId) {
  HoldingPen.clearSelection();
  try {
    unplacedEvidence = await Admin.api.get(
      "/maps/admin/unplaced",
    );
  } catch (e) {
    console.error("Failed to load unplaced evidence:", e);
    unplacedEvidence = [];
    if (penList) {
      penList.innerHTML = "";
      const errorMsg = document.createElement("p");
      errorMsg.style.color = "var(--admin-error-color)";
      errorMsg.textContent = "Failed to load unpinned records: " + (e.message || "Unknown error");
      penList.appendChild(errorMsg);
    }
    showCount("");
    return;
  }
  HoldingPen.render();
};

/* ── Rendering ────────────────────────────────────────────────────────────── */

/**
 * The records that match the chosen category and title text. An empty choice
 * matches every record.
 *
 * @param {Array<{title: string, gospel_category: string}>} records
 * @param {{category: string, text: string}} filter
 * @returns {Array<Object>}
 */
HoldingPen.filterRecords = function (records, { category, text }) {
  const wanted = text.trim().toLowerCase();
  return records.filter(
    (record) =>
      (!category || record.gospel_category === category) &&
      record.title.toLowerCase().includes(wanted),
  );
};

function showCount(text) {
  const countEl = document.getElementById("holding-pen-count");
  if (countEl) countEl.textContent = text;
}

/**
 * Render chips for the unplaced evidence that matches the filter.
 */
HoldingPen.render = function () {
  if (!penList) return;

  penList.innerHTML = "";

  const shown = HoldingPen.filterRecords(unplacedEvidence, {
    category: document.getElementById("holding-pen-category")?.value ?? "",
    text: document.getElementById("holding-pen-search")?.value ?? "",
  });
  showCount(`${shown.length} of ${unplacedEvidence.length} unpinned`);

  if (shown.length === 0) {
    const empty = document.createElement("p");
    empty.className = "holding-pen__empty";
    empty.textContent =
      unplacedEvidence.length === 0
        ? "Every record that can have a pin has one."
        : "No unpinned record matches.";
    penList.appendChild(empty);
    return;
  }

  for (const record of shown) {
    penList.appendChild(HoldingPen.createChip(record));
  }
};

/**
 * Create a single draggable chip element.
 *
 * @param {Object} evidence
 * @returns {HTMLElement}
 */
HoldingPen.createChip = function (evidence) {
  const chip = document.createElement("button");
  chip.className = "holding-pen__chip";
  chip.draggable = true;
  chip.dataset.evidenceId = String(evidence.id);

  if (evidence.timeline_era) {
    const swatch = document.createElement("span");
    swatch.className =
      "holding-pen__chip-swatch era-swatch--" +
      AdminEraUtils.eraToKebab(evidence.timeline_era);
    chip.appendChild(swatch);
  }

  const titleEl = document.createElement("span");
  titleEl.className = "holding-pen__chip-title";
  titleEl.textContent = evidence.title;
  chip.appendChild(titleEl);

  // Click — select for click-to-place (next canvas click places the pin)
  chip.addEventListener("click", (e) => {
    e.preventDefault();
    HoldingPen.selectChip(evidence, chip);
  });

  chip.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("text/plain", String(evidence.id));
    e.dataTransfer.effectAllowed = "copy";
    chip.classList.add("holding-pen__chip--dragging");
  });

  chip.addEventListener("dragend", () => {
    chip.classList.remove("holding-pen__chip--dragging");
  });

  // ── Right-click: "Place on Map" without dragging ──────────────────────
  chip.addEventListener("contextmenu", async function (e) {
    e.preventDefault();

    if (!window.AdminMapsPinMenu || !window.AdminMapsPinMenu.open) return;

    var result = await window.AdminMapsPinMenu.open(e.clientX, e.clientY, [
      { label: "Place on Map" },
    ]);
    if (!result) return;

    var maps = window.AdminMapsRegions.getMaps();
    var currentKey = window.AdminMapsRegions.getCurrentMapKey();
    var mapId = null;
    for (var j = 0; j < maps.length; j++) {
      if (maps[j].map_key === currentKey) {
        mapId = maps[j].id;
        break;
      }
    }
    if (!mapId) return;

    // Stage a create at a default centred position (50, 50)
    if (window.AdminMapsStaged) {
      window.AdminMapsStaged.stageCreate(mapId, evidence, 50, 50);
    }

    unplacedEvidence = unplacedEvidence.filter(function (ev) {
      return ev.id !== evidence.id;
    });
    HoldingPen.render();
  });

  return chip;
};

/* ── Drop handler ─────────────────────────────────────────────────────────── */

/**
 * Handle a chip being dropped onto the canvas.
 *
 * @param {DragEvent} e
 */
HoldingPen.onDrop = function (e) {
  e.preventDefault();
  const canvas = document.getElementById("map-canvas");
  if (canvas) {
    canvas.classList.remove("holding-pen--drop-target");
  }

  const evidenceId = Number(e.dataTransfer.getData("text/plain"));
  if (!evidenceId) return;

  let evidence = null;
  for (let i = 0; i < unplacedEvidence.length; i++) {
    if (unplacedEvidence[i].id === evidenceId) {
      evidence = unplacedEvidence[i];
      break;
    }
  }
  if (!evidence) return;

  const rect = window.AdminMapsRender.getImageRect();
  if (!rect) return;

  const containerRect = canvas.getBoundingClientRect();
  const screenX = e.clientX - containerRect.left;
  const screenY = e.clientY - containerRect.top;

  const pct = window.AdminMapsRender.screenToPercent(screenX, screenY, rect);

  const maps = window.AdminMapsRegions.getMaps();
  const currentKey = window.AdminMapsRegions.getCurrentMapKey();
  let mapId = null;
  for (let j = 0; j < maps.length; j++) {
    if (maps[j].map_key === currentKey) {
      mapId = maps[j].id;
      break;
    }
  }
  if (!mapId) return;

  if (window.AdminMapsStaged) {
    window.AdminMapsStaged.stageCreate(mapId, evidence, pct.x, pct.y);
  }

  unplacedEvidence = unplacedEvidence.filter((ev) => ev.id !== evidenceId);
  HoldingPen.render();
};

/* ── Click-to-place handler ───────────────────────────────────────────────── */

/**
 * Handle a canvas click while a chip is selected — stage a pin there.
 *
 * @param {MouseEvent} e
 */
HoldingPen.onCanvasClick = function (e) {
  if (!selectedEvidence) return;

  // Don't fire if we clicked on an existing pin
  if (e.target.closest(".admin-map-pin")) return;

  const evidence = selectedEvidence;
  const canvas = document.getElementById("map-canvas");

  const rect = window.AdminMapsRender.getImageRect();
  if (!rect) return;

  const containerRect = canvas.getBoundingClientRect();
  const screenX = e.clientX - containerRect.left;
  const screenY = e.clientY - containerRect.top;

  const pct = window.AdminMapsRender.screenToPercent(screenX, screenY, rect);

  const maps = window.AdminMapsRegions.getMaps();
  const currentKey = window.AdminMapsRegions.getCurrentMapKey();
  let mapId = null;
  for (let j = 0; j < maps.length; j++) {
    if (maps[j].map_key === currentKey) {
      mapId = maps[j].id;
      break;
    }
  }
  if (!mapId) return;

  if (window.AdminMapsStaged) {
    window.AdminMapsStaged.stageCreate(mapId, evidence, pct.x, pct.y);
  }

  unplacedEvidence = unplacedEvidence.filter((ev) => ev.id !== evidence.id);
  HoldingPen.clearSelection();
  HoldingPen.render();
};
