/**
 * Admin maps metadata module.
 *
 * Manages the "Map details" collapsible panel: displays and saves map_name
 * and description, and holds the base-image picture picker. Choosing or
 * uploading a base image through the picker saves image_path at once,
 * unlike the name and description, which wait for the Save button.
 *
 * All API calls go through Admin.api.* (JS-5). No innerHTML with DB values (JS-6).
 *
 * @module admin-maps/maps-metadata
 */

window.AdminMapsMetadata = {};
const Metadata = window.AdminMapsMetadata;

/* ── State ────────────────────────────────────────────────────────────────── */

/** @type {Object|null} */
let currentMap = null;

/** @type {Object|null} the base-image picker handle */
let imagePicker = null;

/* ── Initialisation ────────────────────────────────────────────────────────── */

/**
 * Cache DOM references and wire the metadata panel controls.
 */
Metadata.init = function () {
  const toggleBtn = document.getElementById("map-details-toggle");
  if (toggleBtn) {
    toggleBtn.addEventListener("click", Metadata.togglePanel);
  }

  const saveBtn = document.getElementById("map-details-save");
  if (saveBtn) {
    saveBtn.addEventListener("click", Metadata.onSave);
  }

  const pickerMount = document.getElementById("map-image-picker-mount");
  if (pickerMount && !imagePicker) {
    if (window.AdminImagePicker) {
      imagePicker = window.AdminImagePicker.mount(pickerMount, {
        altMode: "canonical",
        chooseLabel: "Choose base image",
        removeLabel: "Clear base image",
        initialPath: currentMap ? currentMap.image_path || "" : "",
        onChange: function (value) {
          // Alt, caption and credit edits keep the path and save to the
          // registry through the picker; only a new path saves the map.
          if (
            currentMap &&
            currentMap.id &&
            value.image_path !== (currentMap.image_path || "")
          ) {
            Metadata.saveImagePath(value.image_path || null);
          }
        },
      });
    } else {
      pickerMount.textContent =
        "The picture picker could not load: its script is missing from " +
        "this page. Reload the page; the base image cannot be changed " +
        "until it loads.";
      pickerMount.setAttribute("role", "alert");
      if (typeof window.showToast === "function") {
        window.showToast(pickerMount.textContent, "error");
      }
    }
  }
};

/* ── Panel visibility ─────────────────────────────────────────────────────── */

/**
 * Toggle the metadata panel open/closed.
 */
Metadata.togglePanel = function () {
  const panel = document.getElementById("map-details-panel");
  const toggleBtn = document.getElementById("map-details-toggle");
  if (!panel || !toggleBtn) return;

  const isOpen = panel.classList.toggle("admin-maps-metadata--open");
  toggleBtn.setAttribute("aria-expanded", String(isOpen));
  toggleBtn.textContent = isOpen ? "▲ Map Details" : "▼ Map Details";
};

/* ── Loading map into the panel ────────────────────────────────────────────── */

/**
 * Refresh the metadata panel with the currently active map.
 *
 * @param {Object} map - Map object (from maps list or API fetch).
 */
Metadata.loadMap = function (map) {
  currentMap = map;
  if (!map) return;

  // Map name
  const nameInput = document.getElementById("map-details-name");
  if (nameInput) nameInput.value = map.map_name || "";

  // Description
  const descInput = document.getElementById("map-details-description");
  if (descInput) descInput.value = map.description || "";

  // Base-image picker: setValue fires onChange with the stored path,
  // which the change handler ignores because it matches the map.
  if (imagePicker) {
    imagePicker.setValue({ image_path: map.image_path || "" });
  }

  // Image path display
  const pathDisplay = document.getElementById("map-details-image-path");
  if (pathDisplay) {
    pathDisplay.textContent = map.image_path || "(none)";
  }

  // Clear error
  const errorEl = document.getElementById("map-details-error");
  if (errorEl) errorEl.textContent = "";

};

/* ── Save ──────────────────────────────────────────────────────────────────── */

/**
 * Save metadata changes to the API.
 */
Metadata.onSave = async function () {
  if (!currentMap || !currentMap.id) return;

  const nameInput = document.getElementById("map-details-name");
  const descInput = document.getElementById("map-details-description");
  const errorEl = document.getElementById("map-details-error");

  const mapName = nameInput ? nameInput.value.trim() : "";
  if (mapName === "") {
    if (errorEl) errorEl.textContent = "Map name cannot be empty.";
    if (nameInput) nameInput.focus();
    return;
  }

  const payload = {
    map_name: mapName,
    description: descInput ? descInput.value.trim() : "",
  };

  if (errorEl) errorEl.textContent = "";

  try {
    const updated = await Admin.api.put("/maps/" + currentMap.id, payload);
    currentMap.map_name = updated.map_name;
    currentMap.description = updated.description;

    // Update page title
    const titleEl = document.getElementById("map-editor-title");
    if (titleEl) titleEl.textContent = updated.map_name || "Map Editor";

    // Update selector option
    const selector = document.getElementById("map-selector");
    if (selector && selector.selectedOptions.length > 0) {
      const opt = selector.selectedOptions[0];
      opt.textContent =
        updated.map_name +
        " (" +
        (updated.pin_count != null ? updated.pin_count : "?") +
        " pins)";
    }

    // Refresh the canvas image alt and the panel
    Metadata.loadMap(updated);
  } catch (e) {
    console.error("Failed to save map metadata:", e);
    if (errorEl) errorEl.textContent = e.message || "Save failed.";
  }
};

/* ── Base image ──────────────────────────────────────────────────────────── */

/**
 * Save a newly chosen base image at once and reload the canvas. The picker
 * has already registered the picture through the one upload pipeline, or
 * chosen an existing library picture; this only writes its path.
 *
 * @param {string|null} imagePath
 */
Metadata.saveImagePath = async function (imagePath) {
  if (!currentMap || !currentMap.id) return;
  const errorEl = document.getElementById("map-details-error");
  if (errorEl) errorEl.textContent = "";

  try {
    const updated = await Admin.api.put("/maps/" + currentMap.id, {
      image_path: imagePath,
    });
    currentMap.image_path = updated.image_path;

    if (window.AdminMapsRender && window.AdminMapsRender.loadMap) {
      try {
        await window.AdminMapsRender.loadMap(updated);
      } catch (e) {
        console.error("Failed to reload map image:", e);
        if (errorEl) {
          errorEl.textContent =
            "Map image saved but failed to refresh on canvas: " +
            (e.message || "Unknown error");
        }
      }
    }

    Metadata.loadMap(updated);
  } catch (e) {
    console.error("Failed to save map image:", e);
    if (errorEl) errorEl.textContent = e.message || "Image save failed.";
    // Put the picker back on the stored image, so the panel never shows
    // a base image the map does not hold.
    if (imagePicker) {
      imagePicker.setValue({ image_path: currentMap.image_path || "" });
    }
  }
};
