/**
 * Manuscripts admin page (admin/manuscripts/index.html).
 *
 * One chronological table over the manuscript registry, plus a single
 * add/edit editor. Rows come from GET /manuscripts/admin with server-side
 * search, filter and pagination; a save is one atomic POST /manuscripts or
 * PUT /manuscripts/:id carrying the manuscript and its webpages together,
 * and never carries published_draft — state changes only through
 * /publish/identifiers/:id, as a separate deliberate step after saving.
 *
 * DOM is built with element factories, never innerHTML with API data (JS-6).
 * Row and webpage buttons are wired via delegation so re-rendering never
 * leaves stale listeners behind.
 */

window.AdminManuscripts = {};

var AdminManuscripts = window.AdminManuscripts;

// The filter values the admin list endpoint accepts, in menu order.
var MANUSCRIPT_FILTERS = [
  "all",
  "published",
  "draft",
  "missing-date",
  "missing-location",
  "no-webpage",
  "never-mentioned",
];

var PAGE_LIMIT = 25;
var EM_DASH = "—";

var manuscripts = [];
var editingId = null; // null = the editor is adding a new manuscript
var editingItem = null;
var webpageRows = [];
var editorDirty = false;
var currentPage = 1;
var totalPages = 1;
var totalCount = 0;
var searchTimer = null;
// Replies can arrive out of order while the admin types. Only the latest draws.
var latestLoad = 0;
var els = {};

/* ── pure helpers ──────────────────────────────────────────────────────── */

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function trimmedOrNull(value) {
  return hasValue(value) ? String(value).trim() : null;
}

/** The name a mention badge and the entry heading show. */
function displayName(item) {
  if (!item) return "";
  return trimmedOrNull(item.common_name) || trimmedOrNull(item.technical_name) || "";
}

/**
 * Convert an entered year and era to the signed year the API stores:
 * BC years are negative, AD years positive, and there is no year 0.
 * @returns {number|null} null when no year was entered.
 */
function signedYear(year, era) {
  if (!hasValue(year)) return null;
  var entered = Number(year);
  if (!Number.isInteger(entered) || entered <= 0) {
    throw new Error("Enter a whole year above 0 — there is no year 0.");
  }
  return era === "BC" ? -entered : entered;
}

/** Split a stored signed year back into the year and era the editor shows. */
function splitSignedYear(signed) {
  if (signed === null || signed === undefined || signed === "") {
    return { year: "", era: "AD" };
  }
  var value = Number(signed);
  if (!Number.isInteger(value) || value === 0) return { year: "", era: "AD" };
  return value < 0
    ? { year: String(-value), era: "BC" }
    : { year: String(value), era: "AD" };
}

/**
 * Whether a location is written in the agreed format: bracketed,
 * capitalised, (Thing, City, Country) with unknown parts left out.
 */
function locationMatchesFormat(location) {
  if (!hasValue(location)) return true;
  var text = String(location).trim();
  if (!/^\([^()]+\)$/.test(text)) return false;
  return text
    .slice(1, -1)
    .split(",")
    .every(function (part) {
      return /^[A-Z0-9]/.test(part.trim());
    });
}

// Undated means no earliest year, matching the server order and its
// missing-date filter, so the page never reorders against the server.
function sortYear(item) {
  return item.date_start_year === null || item.date_start_year === undefined
    ? null
    : item.date_start_year;
}

/**
 * Chronological order: earliest year first, drafts in place among the
 * published, undated manuscripts last.
 */
function sortManuscripts(items) {
  return items.slice().sort(function (a, b) {
    var yearA = sortYear(a);
    var yearB = sortYear(b);
    if (yearA === null && yearB === null) {
      return displayName(a).localeCompare(displayName(b));
    }
    if (yearA === null) return 1;
    if (yearB === null) return -1;
    if (yearA !== yearB) return yearA - yearB;
    var endA = a.date_end_year === null || a.date_end_year === undefined
      ? yearA
      : a.date_end_year;
    var endB = b.date_end_year === null || b.date_end_year === undefined
      ? yearB
      : b.date_end_year;
    if (endA !== endB) return endA - endB;
    return displayName(a).localeCompare(displayName(b));
  });
}

/** The admin list address for one page of one search and filter. */
function buildListUrl(options) {
  var params = new URLSearchParams();
  params.set("page", String(options.page || 1));
  params.set("limit", String(options.limit || PAGE_LIMIT));
  params.set("filter", options.filter || "all");
  if (hasValue(options.search)) {
    params.set("search", String(options.search).trim());
    if (options.mode) params.set("mode", options.mode);
  }
  return "/manuscripts/admin?" + params.toString();
}

function isHttpUrl(value) {
  if (typeof Admin !== "undefined" && typeof Admin.isHttpUrl === "function") {
    return Admin.isHttpUrl(value);
  }
  try {
    var protocol = new URL(String(value).trim()).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch (err) {
    return false;
  }
}

/**
 * The webpage rows as the API stores them, in editor order. A row left
 * wholly blank is dropped; a half-filled row is refused, naming the row.
 */
function cleanLinks(rows) {
  var links = [];
  (rows || []).forEach(function (row, index) {
    var label = trimmedOrNull(row && row.label);
    var url = trimmedOrNull(row && row.url);
    if (!label && !url) return;
    if (!label || !url) {
      throw new Error("Webpage " + (index + 1) + " needs both a label and an address.");
    }
    if (!isHttpUrl(url)) {
      throw new Error("Webpage " + (index + 1) + " address must start with http:// or https://.");
    }
    links.push({ label: label, url: url });
  });
  return links;
}

/** Move one webpage row up (-1) or down (1); returns a new array. */
function moveLink(rows, index, direction) {
  var moved = rows.slice();
  var target = index + direction;
  if (index < 0 || index >= moved.length || target < 0 || target >= moved.length) {
    return moved;
  }
  var held = moved[index];
  moved[index] = moved[target];
  moved[target] = held;
  return moved;
}

/**
 * The date box still to fill, or null. validateManuscript in
 * api/routes/manuscripts.js refuses a date that is only part filled, with one
 * message for every case, so this names the box before the save is sent.
 */
function dateGap(values) {
  var shown = hasValue(values.date_display);
  var start = hasValue(values.date_start_year);
  if (hasValue(values.date_end_year) && !start) {
    return "Add the Earliest year, or clear the Latest year.";
  }
  if (start && !shown) return "Add the Date shown text, or clear the years.";
  if (shown && !start) return "Add the Earliest year, or clear Date shown.";
  return null;
}

/**
 * Collect the editor values into the one atomic save payload. It never
 * carries published_draft: publishing is a separate step.
 */
function buildPayload(values) {
  var commonName = trimmedOrNull(values.common_name);
  var technicalName = trimmedOrNull(values.technical_name);
  if (!commonName && !technicalName) {
    throw new Error("Give the manuscript a common name, a technical name, or both.");
  }
  var startYear = signedYear(values.date_start_year, values.date_start_era);
  var endYear = signedYear(values.date_end_year, values.date_end_era);
  var gap = dateGap(values);
  if (gap) throw new Error(gap);
  if (startYear !== null && endYear !== null && startYear > endYear) {
    throw new Error("The earliest year must not be after the latest year.");
  }
  return {
    common_name: commonName,
    technical_name: technicalName,
    date_display: trimmedOrNull(values.date_display),
    date_start_year: startYear,
    date_end_year: endYear,
    location: trimmedOrNull(values.location),
    description: trimmedOrNull(values.description),
    type: trimmedOrNull(values.type),
    csntm_id: trimmedOrNull(values.csntm_id),
    dss_id: trimmedOrNull(values.dss_id),
    ga_number: trimmedOrNull(values.ga_number),
    links: cleanLinks(values.links),
  };
}

/**
 * How the public entry and its mention badge will read. A part-filled date
 * cannot be saved, so its place says what is missing.
 */
function previewText(values) {
  var name = displayName(values) || "Unnamed manuscript";
  var common = trimmedOrNull(values.common_name);
  var technical = trimmedOrNull(values.technical_name);
  var date = dateGap(values) || trimmedOrNull(values.date_display) || "No date yet";
  var location = trimmedOrNull(values.location) || "No location yet";
  var technicalPrefix =
    common && technical && common !== technical ? technical + " · " : "";
  return (
    "Preview: " + name + " — " + technicalPrefix + date + " · " + location +
    ". Mention badge: " + name + "."
  );
}

function mentionCount(item) {
  return Number(item && item.mention_count) || 0;
}

function linkedCount(item) {
  return Number(item && item.linked_count) || 0;
}

/** Delete is refused while the manuscript is mentioned or linked anywhere. */
function canDelete(item) {
  return mentionCount(item) === 0 && linkedCount(item) === 0;
}

function deleteMessage(item) {
  var name = displayName(item) || "#" + item.id;
  var counts =
    "It is mentioned " + mentionCount(item) + " time(s) and linked " +
    linkedCount(item) + " time(s).";
  if (!canDelete(item)) {
    return name + " cannot be deleted while it is in use. " + counts;
  }
  return "Delete " + name + "? " + counts + " This cannot be undone.";
}

function entryUrl(item) {
  return "/resources/manuscripts.html#manuscript-" + item.id;
}

function copyToken(item) {
  return "[id:" + item.id + "]";
}

/* ── notices ───────────────────────────────────────────────────────────── */

function notify(message, type) {
  if (typeof window.showToast === "function") {
    window.showToast(message, type);
  }
}

// Every refusal is a toast carrying the detail, never a silent failure.
function notifyError(message, err) {
  var details = err && err.message ? err.message : String(err || "");
  if (typeof window.showToast === "function") {
    window.showToast(message, "error", { details: details });
  }
  if (els.error) {
    els.error.textContent = details ? message + " " + details : message;
    els.error.style.display = "block";
  }
}

function clearError() {
  if (!els.error) return;
  els.error.textContent = "";
  els.error.style.display = "none";
}

function ask(message) {
  return typeof confirm === "function" ? confirm(message) : true;
}

/* ── table ─────────────────────────────────────────────────────────────── */

function flagSpan(text) {
  var flag = document.createElement("span");
  flag.className = "manuscript-flag";
  flag.textContent = text;
  return flag;
}

function actionButton(action, label) {
  var button = document.createElement("button");
  button.type = "button";
  button.className = "admin-btn admin-btn--sm admin-btn--secondary";
  button.dataset.action = action;
  button.textContent = label;
  return button;
}

function buildRow(item) {
  var tr = document.createElement("tr");
  tr.dataset.id = String(item.id);

  var tdName = document.createElement("td");
  var strong = document.createElement("strong");
  strong.className = "manuscript-name";
  strong.textContent = displayName(item) || "(unnamed)";
  tdName.appendChild(strong);
  var common = trimmedOrNull(item.common_name);
  var technical = trimmedOrNull(item.technical_name);
  if (common && technical && common !== technical) {
    var technicalSpan = document.createElement("span");
    technicalSpan.className = "manuscript-technical-name";
    technicalSpan.textContent = technical;
    tdName.appendChild(technicalSpan);
  }
  if (item.ga_number) {
    var gaSpan = document.createElement("span");
    gaSpan.className = "manuscript-technical-name";
    gaSpan.textContent = "GA " + item.ga_number;
    tdName.appendChild(gaSpan);
  }
  tr.appendChild(tdName);

  var tdDate = document.createElement("td");
  tdDate.textContent = trimmedOrNull(item.date_display) || EM_DASH;
  if (sortYear(item) === null) {
    tdDate.appendChild(flagSpan("Undated — missing date"));
  }
  tr.appendChild(tdDate);

  var tdLocation = document.createElement("td");
  tdLocation.textContent = trimmedOrNull(item.location) || EM_DASH;
  if (!hasValue(item.location)) {
    tdLocation.appendChild(flagSpan("Missing location"));
  }
  tr.appendChild(tdLocation);

  var tdStatus = document.createElement("td");
  tdStatus.appendChild(Admin.statusBadge(item.published_draft));
  tr.appendChild(tdStatus);

  var tdMentions = document.createElement("td");
  tdMentions.textContent = String(mentionCount(item));
  tr.appendChild(tdMentions);

  var tdLinked = document.createElement("td");
  tdLinked.textContent = String(linkedCount(item));
  tr.appendChild(tdLinked);

  var tdActions = document.createElement("td");
  tdActions.className = "manuscript-actions";
  tdActions.appendChild(actionButton("edit", "Edit"));

  var view = document.createElement("a");
  view.className = "admin-btn admin-btn--sm admin-btn--secondary";
  view.href = entryUrl(item);
  view.textContent = "View entry";
  view.setAttribute(
    "aria-label",
    "View entry for " + (displayName(item) || "manuscript " + item.id),
  );
  tdActions.appendChild(view);

  var copy = actionButton("copy", "Copy " + copyToken(item));
  copy.setAttribute("aria-label", "Copy " + copyToken(item) + " for authoring");
  tdActions.appendChild(copy);

  var del = actionButton("delete", "Delete");
  del.className = "admin-btn admin-btn--sm admin-btn--danger";
  tdActions.appendChild(del);

  tr.appendChild(tdActions);
  return tr;
}

function renderTable() {
  if (!els.tbody) return;
  els.tbody.textContent = "";
  if (els.empty) els.empty.style.display = manuscripts.length ? "none" : "block";
  if (els.tableWrapper) {
    els.tableWrapper.style.display = manuscripts.length ? "" : "none";
  }
  manuscripts.forEach(function (item) {
    els.tbody.appendChild(buildRow(item));
  });
}

function renderPagination() {
  if (els.pageStatus) {
    els.pageStatus.textContent =
      "Page " + currentPage + " of " + totalPages + " — " +
      totalCount + (totalCount === 1 ? " manuscript" : " manuscripts");
  }
  if (els.prevPage) els.prevPage.disabled = currentPage <= 1;
  if (els.nextPage) els.nextPage.disabled = currentPage >= totalPages;
}

async function loadManuscripts() {
  var request = ++latestLoad;
  var result = await Admin.api.get(
    buildListUrl({
      page: currentPage,
      limit: PAGE_LIMIT,
      filter: els.filter ? els.filter.value : "all",
      search: els.search ? els.search.value : "",
      mode: els.mode ? els.mode.value : "exact",
    }),
  );
  if (request !== latestLoad) return;
  manuscripts = sortManuscripts(result.items || []);
  totalCount = Number(result.total) || 0;
  currentPage = Number(result.page) || currentPage;
  totalPages = Math.max(1, Number(result.totalPages) || 1);
  renderTable();
  renderPagination();
}

async function reloadList() {
  try {
    await loadManuscripts();
  } catch (err) {
    notifyError("Failed to load manuscripts.", err);
  }
}

function onTableClick(event) {
  var button = event.target.closest("button[data-action]");
  if (!button) return;
  var row = button.closest("tr[data-id]");
  if (!row) return;
  var id = Number(row.dataset.id);
  var item = manuscripts.find(function (candidate) {
    return candidate.id === id;
  });
  if (!item) return;

  if (button.dataset.action === "edit") openEditor(item);
  else if (button.dataset.action === "copy") copyTokenToClipboard(item);
  else if (button.dataset.action === "delete") confirmDelete(item);
}

async function copyTokenToClipboard(item) {
  try {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      throw new Error("Clipboard is not available in this browser.");
    }
    await navigator.clipboard.writeText(copyToken(item));
    notify("Copied " + copyToken(item) + ".", "success");
  } catch (err) {
    notifyError("Could not copy " + copyToken(item) + ".", err);
  }
}

/* ── delete confirmation ───────────────────────────────────────────────── */

function confirmDelete(item) {
  var existing = document.querySelector(".admin-modal-backdrop");
  if (existing) existing.remove();

  var backdrop = document.createElement("div");
  backdrop.className = "admin-modal-backdrop";
  backdrop.addEventListener("click", function (event) {
    if (event.target === backdrop) backdrop.remove();
  });

  var modal = document.createElement("div");
  modal.className = "admin-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Delete manuscript");

  var heading = document.createElement("h2");
  heading.className = "admin-modal__title";
  heading.textContent = canDelete(item) ? "Delete manuscript?" : "Manuscript in use";
  modal.appendChild(heading);

  var body = document.createElement("div");
  body.className = "admin-modal__body";
  var paragraph = document.createElement("p");
  paragraph.textContent = deleteMessage(item);
  body.appendChild(paragraph);
  modal.appendChild(body);

  var actions = document.createElement("div");
  actions.className = "admin-modal__actions";

  if (canDelete(item)) {
    var confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "admin-btn admin-btn--danger";
    confirmBtn.textContent = "Delete";
    confirmBtn.addEventListener("click", async function () {
      confirmBtn.disabled = true;
      confirmBtn.textContent = "Deleting…";
      try {
        await Admin.api.del("/manuscripts/" + item.id);
        backdrop.remove();
        if (editingId === item.id) closeEditor(true);
        notify("Manuscript deleted.", "success");
        await reloadList();
      } catch (err) {
        backdrop.remove();
        notifyError("Failed to delete manuscript.", err);
      }
    });
    actions.appendChild(confirmBtn);
  }

  var cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "admin-btn admin-btn--ghost";
  cancelBtn.textContent = canDelete(item) ? "Cancel" : "Close";
  cancelBtn.addEventListener("click", function () { backdrop.remove(); });
  actions.appendChild(cancelBtn);

  modal.appendChild(actions);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);
  cancelBtn.focus();
}

/* ── editor ────────────────────────────────────────────────────────────── */

function collectValues() {
  return {
    common_name: els.commonName.value,
    technical_name: els.technicalName.value,
    date_display: els.dateDisplay.value,
    date_start_year: els.dateStartYear.value,
    date_start_era: els.dateStartEra.value,
    date_end_year: els.dateEndYear.value,
    date_end_era: els.dateEndEra.value,
    location: els.location.value,
    description: els.description.value,
    type: els.type.value,
    csntm_id: els.csntmId.value,
    dss_id: els.dssId.value,
    ga_number: els.gaNumber.value,
    links: webpageRows,
  };
}

function updatePreview() {
  if (!els.preview) return;
  els.preview.textContent = previewText(collectValues());
}

function setDirty(dirty) {
  editorDirty = dirty;
}

function webpageField(index, field, labelText, placeholder, inputType) {
  var wrap = document.createElement("div");
  wrap.className = "admin-form-group";

  var inputId = "ms-webpage-" + field + "-" + index;
  var label = document.createElement("label");
  label.className = "admin-form-group__label";
  label.htmlFor = inputId;
  label.textContent = labelText + " " + (index + 1);
  wrap.appendChild(label);

  var input = document.createElement("input");
  input.className = "admin-input";
  input.id = inputId;
  input.type = inputType;
  input.spellcheck = false;
  input.placeholder = placeholder;
  input.value = webpageRows[index][field] || "";
  input.dataset.index = String(index);
  input.dataset.field = field;
  input.addEventListener("input", function () {
    webpageRows[index][field] = input.value;
    setDirty(true);
    updatePreview();
  });
  wrap.appendChild(input);
  return wrap;
}

function webpageButton(action, label, index) {
  var button = document.createElement("button");
  button.type = "button";
  button.className = "admin-btn admin-btn--sm admin-btn--secondary";
  button.dataset.action = action;
  button.dataset.index = String(index);
  button.textContent = label;
  button.setAttribute("aria-label", label + " webpage " + (index + 1));
  if (action === "move-up") button.disabled = index === 0;
  if (action === "move-down") button.disabled = index === webpageRows.length - 1;
  return button;
}

function renderWebpageRows() {
  if (!els.webpages) return;
  els.webpages.textContent = "";
  webpageRows.forEach(function (row, index) {
    var rowEl = document.createElement("div");
    rowEl.className = "manuscript-webpage-row";
    rowEl.appendChild(
      webpageField(index, "label", "Webpage label", "e.g. British Library record", "text"),
    );
    rowEl.appendChild(
      webpageField(index, "url", "Webpage address", "https://example.org/record", "url"),
    );

    var actions = document.createElement("div");
    actions.className = "manuscript-webpage-actions";
    actions.appendChild(webpageButton("move-up", "Move up", index));
    actions.appendChild(webpageButton("move-down", "Move down", index));
    var remove = webpageButton("remove", "Remove", index);
    remove.className = "admin-btn admin-btn--sm admin-btn--danger";
    actions.appendChild(remove);
    rowEl.appendChild(actions);

    els.webpages.appendChild(rowEl);
  });
}

function onWebpagesClick(event) {
  var button = event.target.closest("button[data-action]");
  if (!button) return;
  var index = Number(button.dataset.index);
  if (button.dataset.action === "remove") {
    webpageRows.splice(index, 1);
  } else if (button.dataset.action === "move-up") {
    webpageRows = moveLink(webpageRows, index, -1);
  } else if (button.dataset.action === "move-down") {
    webpageRows = moveLink(webpageRows, index, 1);
  } else {
    return;
  }
  setDirty(true);
  renderWebpageRows();
  updatePreview();
}

function showState() {
  if (els.publish) {
    els.publish.disabled = editingId === null;
    els.publish.textContent =
      editingItem && editingItem.published_draft ? "Unpublish" : "Publish";
  }
  if (els.state) {
    els.state.textContent = "";
    if (editingItem) els.state.appendChild(Admin.statusBadge(editingItem.published_draft));
  }
  if (els.editorTitle) {
    els.editorTitle.textContent = editingId === null ? "New Manuscript" : "Edit Manuscript";
  }
  if (els.save) {
    els.save.textContent = editingId === null ? "Save as Draft" : "Save Changes";
  }
}

function guardUnsaved() {
  if (!editorDirty) return true;
  return ask("You have unsaved changes. Discard them?");
}

function openEditor(item) {
  if (els.editor && els.editor.style.display !== "none" && !guardUnsaved()) return;
  clearError();
  editingId = item ? item.id : null;
  editingItem = item || null;

  els.commonName.value = (item && item.common_name) || "";
  els.technicalName.value = (item && item.technical_name) || "";
  els.dateDisplay.value = (item && item.date_display) || "";
  var start = splitSignedYear(item && item.date_start_year);
  els.dateStartYear.value = start.year;
  els.dateStartEra.value = start.era;
  var end = splitSignedYear(item && item.date_end_year);
  els.dateEndYear.value = end.year;
  els.dateEndEra.value = end.era;
  els.location.value = (item && item.location) || "";
  els.description.value = (item && item.description) || "";
  els.type.value = (item && item.type) || "";
  els.csntmId.value = (item && item.csntm_id) || "";
  els.dssId.value = (item && item.dss_id) || "";
  els.gaNumber.value = (item && item.ga_number) || "";

  webpageRows = item && item.links && item.links.length
    ? item.links.map(function (link) {
        return { label: link.label || "", url: link.url || "" };
      })
    : [{ label: "", url: "" }];

  renderWebpageRows();
  showState();
  updatePreview();
  setDirty(false);
  els.editor.style.display = "block";
  els.editor.scrollIntoView({ behavior: "smooth" });
  els.commonName.focus();
}

function closeEditor(force) {
  if (!force && !guardUnsaved()) return false;
  if (els.editor) els.editor.style.display = "none";
  editingId = null;
  editingItem = null;
  setDirty(false);
  return true;
}

function setBusy(busy) {
  if (els.save) els.save.disabled = busy;
  if (els.publish) els.publish.disabled = busy || editingId === null;
}

/** One atomic save of the manuscript and its webpages together. */
function performSave(payload, id) {
  return id === null
    ? Admin.api.post("/manuscripts", payload)
    : Admin.api.put("/manuscripts/" + id, payload);
}

async function saveManuscript() {
  clearError();
  var payload;
  try {
    payload = buildPayload(collectValues());
  } catch (err) {
    notifyError("Could not save manuscript.", err);
    return;
  }

  // A location outside the agreed format is stored only after asking.
  if (payload.location && !locationMatchesFormat(payload.location)) {
    var proceed = ask(
      "The location \"" + payload.location + "\" is not in the " +
      "(Thing, City, Country) bracketed format. Store it exactly as typed?",
    );
    if (!proceed) return;
  }

  var wasNew = editingId === null;
  setBusy(true);
  try {
    var result = await performSave(payload, editingId);
    var saved = result && result.item ? result.item : result;
    if (saved && saved.id !== undefined) editingId = saved.id;
    var wasPublished = 0;
    if (editingItem) wasPublished = editingItem.published_draft;
    editingItem = Object.assign({}, editingItem || {}, payload, saved || {}, {
      id: editingId,
      links: payload.links,
    });
    editingItem.published_draft = wasPublished;
    setDirty(false);
    showState();
    notify(
      wasNew
        ? "Saved as draft. Publish it as a separate step when ready."
        : "Changes saved.",
      "success",
    );
    await reloadList();
  } catch (err) {
    // The editor stays open with its contents intact.
    notifyError("Failed to save manuscript.", err);
  } finally {
    setBusy(false);
  }
}

/** Publish state changes only through /publish/identifiers/:id. */
function publishManuscript(id, published) {
  return published
    ? Admin.unpublishItem("identifiers", id)
    : Admin.publishItem("identifiers", id);
}

async function togglePublish() {
  clearError();
  if (editingId === null) {
    notifyError(
      "Save the manuscript as a draft first.",
      new Error("Publishing is a separate step after saving."),
    );
    return;
  }
  if (editorDirty) {
    notifyError(
      "Save your changes before publishing.",
      new Error("Publishing does not save the editor contents."),
    );
    return;
  }
  var published = Boolean(editingItem && editingItem.published_draft);
  if (!published && !hasValue(els.technicalName.value)) {
    notifyError(
      "A technical name is required before publishing.",
      new Error("Add the technical name, save, then publish."),
    );
    return;
  }
  setBusy(true);
  try {
    await publishManuscript(editingId, published);
    if (editingItem) editingItem.published_draft = published ? 0 : 1;
    showState();
    notify(published ? "Manuscript unpublished." : "Manuscript published.", "success");
    await reloadList();
  } catch (err) {
    notifyError(
      published ? "Failed to unpublish manuscript." : "Failed to publish manuscript.",
      err,
    );
  } finally {
    setBusy(false);
  }
}

/* ── boot ──────────────────────────────────────────────────────────────── */

AdminManuscripts.init = async function () {
  els = {
    loading: document.getElementById("manuscripts-loading"),
    error: document.getElementById("manuscripts-error"),
    search: document.getElementById("ms-search"),
    mode: document.getElementById("ms-mode"),
    filter: document.getElementById("ms-filter"),
    editor: document.getElementById("manuscript-editor"),
    editorTitle: document.getElementById("manuscript-editor-title"),
    commonName: document.getElementById("ms-common-name"),
    technicalName: document.getElementById("ms-technical-name"),
    dateDisplay: document.getElementById("ms-date-display"),
    dateStartYear: document.getElementById("ms-date-start-year"),
    dateStartEra: document.getElementById("ms-date-start-era"),
    dateEndYear: document.getElementById("ms-date-end-year"),
    dateEndEra: document.getElementById("ms-date-end-era"),
    location: document.getElementById("ms-location"),
    description: document.getElementById("ms-description"),
    type: document.getElementById("ms-type"),
    csntmId: document.getElementById("ms-csntm-id"),
    dssId: document.getElementById("ms-dss-id"),
    gaNumber: document.getElementById("ms-ga-number"),
    webpages: document.getElementById("ms-webpages"),
    preview: document.getElementById("ms-preview"),
    save: document.getElementById("btn-save-manuscript"),
    publish: document.getElementById("btn-publish-manuscript"),
    state: document.getElementById("manuscript-state"),
    empty: document.getElementById("manuscripts-empty"),
    tableWrapper: document.getElementById("manuscripts-table-wrapper"),
    tbody: document.getElementById("manuscripts-tbody"),
    prevPage: document.getElementById("btn-prev-page"),
    nextPage: document.getElementById("btn-next-page"),
    pageStatus: document.getElementById("manuscripts-page-status"),
  };

  document
    .getElementById("btn-new-manuscript")
    .addEventListener("click", function () { openEditor(null); });
  document
    .getElementById("btn-cancel-manuscript")
    .addEventListener("click", function () { closeEditor(false); });
  document
    .getElementById("btn-add-webpage")
    .addEventListener("click", function () {
      webpageRows.push({ label: "", url: "" });
      setDirty(true);
      renderWebpageRows();
    });
  els.save.addEventListener("click", saveManuscript);
  els.publish.addEventListener("click", togglePublish);
  els.tbody.addEventListener("click", onTableClick);
  els.webpages.addEventListener("click", onWebpagesClick);
  els.editor.addEventListener("input", function () {
    setDirty(true);
    updatePreview();
  });
  els.editor.addEventListener("change", function () {
    setDirty(true);
    updatePreview();
  });

  els.search.addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      currentPage = 1;
      reloadList();
    }, 200);
  });
  els.mode.addEventListener("change", function () {
    currentPage = 1;
    reloadList();
  });
  els.filter.addEventListener("change", function () {
    currentPage = 1;
    reloadList();
  });
  els.prevPage.addEventListener("click", function () {
    if (currentPage > 1) {
      currentPage -= 1;
      reloadList();
    }
  });
  els.nextPage.addEventListener("click", function () {
    if (currentPage < totalPages) {
      currentPage += 1;
      reloadList();
    }
  });

  window.addEventListener("beforeunload", function (event) {
    if (editorDirty) {
      event.preventDefault();
      event.returnValue = "You have unsaved changes.";
    }
  });

  var ok = await AdminAuth.requireSession();
  if (!ok) {
    els.loading.remove();
    notifyError("Unable to verify session.", new Error("Please sign in again."));
    return;
  }

  try {
    await loadManuscripts();
  } catch (err) {
    notifyError("Failed to load manuscripts.", err);
  } finally {
    els.loading.remove();
  }
};

// Pure helpers, exposed for the tests (TEST-9: the real module, not a copy).
AdminManuscripts.FILTERS = MANUSCRIPT_FILTERS;
AdminManuscripts.signedYear = signedYear;
AdminManuscripts.splitSignedYear = splitSignedYear;
AdminManuscripts.locationMatchesFormat = locationMatchesFormat;
AdminManuscripts.sortManuscripts = sortManuscripts;
AdminManuscripts.buildListUrl = buildListUrl;
AdminManuscripts.cleanLinks = cleanLinks;
AdminManuscripts.moveLink = moveLink;
AdminManuscripts.buildPayload = buildPayload;
AdminManuscripts.previewText = previewText;
AdminManuscripts.canDelete = canDelete;
AdminManuscripts.deleteMessage = deleteMessage;
AdminManuscripts.buildRow = buildRow;
AdminManuscripts.performSave = performSave;
AdminManuscripts.publishManuscript = publishManuscript;

// The page has no inline script, so its frame is built here, from
// admin-layout.js. It comes first because init() binds the topbar button by id.
document.addEventListener("DOMContentLoaded", function () {
  const adminShell = document.querySelector(".admin-shell");
  AdminLayout.injectSidebar(adminShell, "manuscripts");
  AdminLayout.injectTopbar(adminShell, "Manuscripts", null, null, [
    { label: "+ New Manuscript", id: "btn-new-manuscript", variant: "primary" },
  ]);
  AdminManuscripts.init();
});
