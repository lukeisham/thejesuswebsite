/**
 * Central identifiers admin page (admin/identifiers/index.html).
 *
 * A table of the identifiers of one chosen type, a page at a time, plus a single
 * create/edit form. Rows come from GET /identifiers/admin?has=<columns>;
 * writes go through POST/PUT/DELETE /identifiers/:id. An existing record
 * changes state only through /publish/identifiers/:id.
 *
 * DOM is built with element factories, never innerHTML with API data (JS-6).
 * Row buttons are wired via delegation on the tbody so re-rendering the list
 * never leaves stale listeners behind.
 */

window.AdminIdentifiers = {};

var AdminIdentifiers = window.AdminIdentifiers;

// Identifier records carry one type's worth of fields; the rest stay NULL.
// This table drives both the grouped form and the "Type" column in the list.
var FIELD_GROUPS = [
  {
    key: "isbn",
    label: "Book (ISBN)",
    fields: [
      { name: "isbn", label: "ISBN" },
      { name: "isbn_book_title", label: "Book title", spellcheck: true },
      { name: "isbn_book_author", label: "Book author" },
    ],
  },
  {
    key: "iaa",
    label: "IAA",
    fields: [
      // The Israel Antiquities Authority number of a site, never of an object.
      { name: "iaa_number", label: "IAA site number" },
      { name: "iaa_location", label: "IAA location" },
    ],
  },
  {
    key: "pleiades",
    label: "Pleiades",
    fields: [
      { name: "pleiades_number", label: "Pleiades number" },
      { name: "pleiades_name", label: "Pleiades name" },
    ],
  },
  {
    key: "mega-jordan",
    label: "MEGA-Jordan",
    fields: [{ name: "mega_jordan_number", label: "MEGA-Jordan number" }],
  },
  {
    key: "eamena",
    label: "EAMENA",
    fields: [{ name: "eamena_number", label: "EAMENA ID" }],
  },
  {
    key: "viaf",
    label: "VIAF",
    fields: [{ name: "viaf_number", label: "VIAF ID" }],
  },
  {
    key: "chinese-historical",
    label: "Chinese historical",
    fields: [{ name: "chinese_historical_number", label: "Chinese historical number" }],
  },
  {
    key: "trismegistos",
    label: "Trismegistos",
    fields: [{ name: "trismegistos_number", label: "Trismegistos number" }],
  },
  {
    key: "orcid",
    label: "ORCID",
    fields: [{ name: "orcid_id", label: "ORCID iD" }],
  },
  {
    key: "wikidata",
    label: "Wikidata",
    fields: [{ name: "wikidata_id", label: "Wikidata ID" }],
  },
  {
    key: "trismegistos-person",
    label: "Trismegistos People",
    fields: [{ name: "trismegistos_person_number", label: "Trismegistos People number" }],
  },
  {
    key: "lgpn",
    label: "LGPN",
    fields: [{ name: "lgpn_id", label: "LGPN ID" }],
  },
  {
    key: "pir",
    label: "PIR",
    fields: [{ name: "pir_reference", label: "PIR reference" }],
  },
  {
    key: "doi",
    label: "DOI",
    fields: [{ name: "doi", label: "DOI" }],
  },
  {
    key: "edh",
    label: "EDH",
    fields: [{ name: "edh_id", label: "EDH number (HD000001)" }],
  },
  {
    key: "edcs",
    label: "EDCS",
    fields: [{ name: "edcs_id", label: "EDCS-ID" }],
  },
  {
    key: "phi",
    label: "PHI",
    fields: [{ name: "phi_number", label: "PHI number" }],
  },
  {
    key: "edr",
    label: "EDR",
    fields: [{ name: "edr_id", label: "EDR number (EDR000001)" }],
  },
  {
    key: "edb",
    label: "EDB",
    fields: [{ name: "edb_number", label: "EDB number" }],
  },
  {
    key: "cil",
    label: "CIL",
    fields: [{ name: "cil_reference", label: "CIL reference" }],
  },
  {
    key: "ig",
    label: "IG",
    fields: [{ name: "ig_reference", label: "IG reference" }],
  },
  {
    key: "seg",
    label: "SEG",
    fields: [{ name: "seg_reference", label: "SEG reference" }],
  },
  {
    key: "ae",
    label: "AE",
    fields: [{ name: "ae_reference", label: "AE reference" }],
  },
  {
    key: "ldab",
    label: "LDAB",
    fields: [{ name: "ldab_number", label: "LDAB number" }],
  },
  {
    key: "hgv",
    label: "HGV",
    fields: [{ name: "hgv_number", label: "HGV number" }],
  },
  {
    key: "ddbdp",
    label: "DDbDP",
    fields: [{ name: "ddbdp_id", label: "DDbDP identifier (series;volume;number)" }],
  },
  {
    key: "rpc",
    label: "RPC",
    fields: [{ name: "rpc_number", label: "RPC number (volume/number)" }],
  },
  {
    key: "ric",
    label: "RIC",
    fields: [{ name: "ric_reference", label: "RIC reference" }],
  },
  {
    key: "diktyon",
    label: "Diktyon",
    fields: [{ name: "diktyon_id", label: "Diktyon ID" }],
  },
  {
    key: "event",
    label: "Event",
    fields: [
      { name: "event_name", label: "Event name" },
      { name: "event_date", label: "Event date" },
      { name: "event_location", label: "Event location" },
    ],
  },
  {
    key: "source",
    label: "Source",
    fields: [
      { name: "source_title", label: "Source title", spellcheck: true },
      { name: "source_author", label: "Source author" },
      { name: "source_date", label: "Source date" },
      { name: "source_location", label: "Source location" },
    ],
  },
  {
    key: "individual",
    label: "Individual",
    fields: [
      { name: "individual", label: "Individual" },
      { name: "individual_location", label: "Individual location" },
    ],
  },
  {
    key: "manuscript",
    label: "Manuscript",
    fields: [
      { name: "manuscript_number", label: "Manuscript number" },
      { name: "manuscript_title", label: "Manuscript title", spellcheck: true },
      { name: "manuscript_location", label: "Manuscript location" },
    ],
  },
];

var EM_DASH = "—";
var PAGE_SIZE = 50;

var identifiers = []; // the rows of the page on screen
var currentPage = 1;
var totalPages = 1;
var latestLoad = 0; // an older reply must not overwrite a newer choice
var editingId = null; // null = the form is in "create" mode
var els = {};

/* ── helpers ───────────────────────────────────────────────────────────── */

function notify(message, type) {
  if (typeof window.showToast === "function") {
    window.showToast(message, type);
  }
}

function showError(message) {
  els.error.textContent = message;
  els.error.style.display = "block";
  notify(message, "error");
}

function clearError() {
  els.error.textContent = "";
  els.error.style.display = "none";
}

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

/**
 * Which type group a record belongs to — the first group with any field set.
 * @returns {string} the group's label, or an em dash when nothing is filled.
 */
function typeLabelFor(item) {
  for (var i = 0; i < FIELD_GROUPS.length; i++) {
    var group = FIELD_GROUPS[i];
    for (var j = 0; j < group.fields.length; j++) {
      if (hasValue(item[group.fields[j].name])) return group.label;
    }
  }
  return EM_DASH;
}

/** A manuscript identifier is edited in the Manuscripts backend, which owns
 * its date, location and webpages on the same canonical row. */
function isManuscript(item) {
  return (
    hasValue(item.manuscript_number) ||
    hasValue(item.manuscript_title) ||
    hasValue(item.manuscript_location)
  );
}

function chosenGroup() {
  return FIELD_GROUPS.find(function (group) {
    return group.key === els.typeFilter.value;
  });
}

function fieldInputId(name) {
  return "ident-" + name.replace(/_/g, "-");
}

/* ── form ──────────────────────────────────────────────────────────────── */

function buildFormGroup(field) {
  var wrap = document.createElement("div");
  wrap.className = "admin-form-group";

  var label = document.createElement("label");
  label.className = "admin-form-group__label";
  label.htmlFor = fieldInputId(field.name);
  label.textContent = field.label;
  wrap.appendChild(label);

  var input = document.createElement("input");
  input.className = "admin-input";
  input.type = "text";
  input.spellcheck = field.spellcheck === true;
  input.id = fieldInputId(field.name);
  input.name = field.name;
  wrap.appendChild(input);

  return wrap;
}

/** Build the grouped type sections once, at boot. */
function buildTypeSections(container) {
  FIELD_GROUPS.forEach(function (group) {
    var section = document.createElement("fieldset");
    section.className = "identifier-fieldset";

    var legend = document.createElement("legend");
    legend.className = "identifier-fieldset__legend";
    legend.textContent = group.label;
    section.appendChild(legend);

    var grid = document.createElement("div");
    grid.className = "identifier-field-grid";
    group.fields.forEach(function (field) {
      grid.appendChild(buildFormGroup(field));
    });
    section.appendChild(grid);

    container.appendChild(section);
  });
}

function eachField(callback) {
  FIELD_GROUPS.forEach(function (group) {
    group.fields.forEach(callback);
  });
}

function resetForm() {
  els.title.value = "";
  els.externalUrl.value = "";
  eachField(function (field) {
    document.getElementById(fieldInputId(field.name)).value = "";
  });
}

function fillForm(item) {
  els.title.value = item.title || "";
  els.externalUrl.value = item.external_url || "";
  eachField(function (field) {
    document.getElementById(fieldInputId(field.name)).value =
      item[field.name] || "";
  });
}

/** Collect the form into a request payload. Empty strings are sent as null. */
function readForm() {
  var payload = {
    title: els.title.value.trim() || null,
    external_url: els.externalUrl.value.trim() || null,
  };
  eachField(function (field) {
    payload[field.name] =
      document.getElementById(fieldInputId(field.name)).value.trim() || null;
  });
  return payload;
}

/** Label the publish button and badge for the record in the form, if it has one. */
function showState(item) {
  els.publish.textContent = item && item.published_draft ? "Unpublish" : "Publish";
  els.state.textContent = "";
  if (item) els.state.appendChild(Admin.statusBadge(item.published_draft));
}

function openForm(item) {
  clearError();
  editingId = item ? item.id : null;
  els.formTitle.textContent = item ? "Edit Identifier" : "New Identifier";
  els.save.textContent = item ? "Save Changes" : "Save as Draft";
  showState(item);
  if (item) fillForm(item);
  else resetForm();
  els.form.style.display = "block";
  els.form.scrollIntoView({ behavior: "smooth" });
  els.title.focus();
}

function closeForm() {
  els.form.style.display = "none";
  editingId = null;
}

function setBusy(busy) {
  els.save.disabled = busy;
  els.publish.disabled = busy;
}

async function submitForm(publish) {
  clearError();
  var payload = readForm();

  setBusy(true);
  try {
    if (editingId === null) {
      payload.published_draft = publish ? 1 : 0;
      await Admin.api.post("/identifiers", payload);
      notify("Identifier created.", "success");
    } else {
      await Admin.api.put("/identifiers/" + editingId, payload);
      if (publish) await Admin.publishItem("identifiers", editingId);
      notify("Identifier updated.", "success");
    }
    closeForm();
    showTypeOf(payload);
    await refresh();
  } catch (err) {
    showError("Failed to save identifier: " + err.message);
  } finally {
    setBusy(false);
  }
}

// Unpublish saves nothing: the edits stay in the open form.
async function togglePublished() {
  var item = identifiers.find(function (candidate) {
    return candidate.id === editingId;
  });
  if (!item || !item.published_draft) return submitForm(true);

  clearError();
  setBusy(true);
  try {
    await Admin.unpublishItem("identifiers", item.id);
    item.published_draft = 0;
    showState(item);
    renderTable();
  } catch (err) {
    showError("Failed to unpublish identifier: " + err.message);
  } finally {
    setBusy(false);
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

  var heading = document.createElement("h2");
  heading.className = "admin-modal__title";
  heading.textContent = "Delete identifier?";
  modal.appendChild(heading);

  var body = document.createElement("div");
  body.className = "admin-modal__body";
  var paragraph = document.createElement("p");
  paragraph.textContent =
    "Delete #" +
    item.id +
    " " +
    (item.title || typeLabelFor(item)) +
    "? This cannot be undone.";
  body.appendChild(paragraph);
  modal.appendChild(body);

  var actions = document.createElement("div");
  actions.className = "admin-modal__actions";

  var confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.className = "admin-btn admin-btn--danger";
  confirmBtn.textContent = "Delete";
  confirmBtn.addEventListener("click", async function () {
    confirmBtn.disabled = true;
    confirmBtn.textContent = "Deleting…";
    try {
      await Admin.api.del("/identifiers/" + item.id);
      backdrop.remove();
      if (editingId === item.id) closeForm();
      notify("Identifier deleted.", "success");
      await refresh();
    } catch (err) {
      backdrop.remove();
      showError("Failed to delete identifier: " + err.message);
    }
  });
  actions.appendChild(confirmBtn);

  var cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "admin-btn admin-btn--ghost";
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", function () { backdrop.remove(); });
  actions.appendChild(cancelBtn);

  modal.appendChild(actions);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);
  confirmBtn.focus();
}

/* ── table ─────────────────────────────────────────────────────────────── */

function buildRow(item) {
  var tr = document.createElement("tr");
  tr.dataset.id = String(item.id);

  var tdId = document.createElement("td");
  tdId.textContent = item.id;
  tr.appendChild(tdId);

  var tdTitle = document.createElement("td");
  var strong = document.createElement("strong");
  strong.textContent = item.title || "(untitled)";
  tdTitle.appendChild(strong);
  // Read only here: /identifiers refuses manuscript fields, so the number is
  // typed on the Manuscripts page (admin-manuscripts.js).
  if (hasValue(item.manuscript_ga_number)) {
    var gaNumber = document.createElement("div");
    gaNumber.textContent = "GA " + item.manuscript_ga_number;
    tdTitle.appendChild(gaNumber);
  }
  tr.appendChild(tdTitle);

  var tdUrl = document.createElement("td");
  if (Admin.isHttpUrl(item.external_url)) {
    var link = document.createElement("a");
    link.className = "identifier-url";
    link.href = item.external_url.trim();
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = item.external_url;
    tdUrl.appendChild(link);
  } else if (hasValue(item.external_url)) {
    // Not http(s), so it is not made a link (a javascript: URL would run on click).
    tdUrl.textContent = item.external_url;
  } else {
    tdUrl.textContent = EM_DASH;
  }
  tr.appendChild(tdUrl);

  var tdType = document.createElement("td");
  var badge = document.createElement("span");
  badge.className = "identifier-type-badge";
  badge.textContent = typeLabelFor(item);
  tdType.appendChild(badge);
  tr.appendChild(tdType);

  var tdStatus = document.createElement("td");
  tdStatus.appendChild(Admin.statusBadge(item.published_draft));
  tr.appendChild(tdStatus);

  var tdActions = document.createElement("td");
  tdActions.className = "identifier-actions";

  var editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "admin-btn admin-btn--sm admin-btn--secondary";
  editBtn.dataset.action = "edit";
  editBtn.textContent = "Edit";
  tdActions.appendChild(editBtn);

  if (isManuscript(item)) {
    var manuscriptsLink = document.createElement("a");
    manuscriptsLink.className = "admin-btn admin-btn--sm admin-btn--secondary";
    manuscriptsLink.href = "../manuscripts/index.html";
    manuscriptsLink.textContent = "Edit in Manuscripts";
    tdActions.appendChild(manuscriptsLink);
  }

  var delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "admin-btn admin-btn--sm admin-btn--danger";
  delBtn.dataset.action = "delete";
  delBtn.textContent = "Delete";
  tdActions.appendChild(delBtn);

  tr.appendChild(tdActions);
  return tr;
}

function renderTable() {
  els.tbody.textContent = "";
  els.empty.textContent = chosenGroup()
    ? "No records of this type."
    : "Choose a type to see its records.";
  els.empty.style.display = identifiers.length ? "none" : "block";
  els.pager.style.display = totalPages > 1 ? "" : "none";
  els.pageLabel.textContent = "Page " + currentPage + " of " + totalPages;
  els.previous.disabled = currentPage <= 1;
  els.next.disabled = currentPage >= totalPages;
  els.tableWrapper.style.display = identifiers.length ? "" : "none";
  identifiers.forEach(function (item) {
    els.tbody.appendChild(buildRow(item));
  });
}

function onTableClick(event) {
  var button = event.target.closest("button[data-action]");
  if (!button) return;
  var row = button.closest("tr[data-id]");
  if (!row) return;

  var id = Number(row.dataset.id);
  var item = identifiers.find(function (candidate) {
    return candidate.id === id;
  });
  if (!item) return;

  if (button.dataset.action === "edit") openForm(item);
  else if (button.dataset.action === "delete") confirmDelete(item);
}

/* ── boot ──────────────────────────────────────────────────────────────── */

async function loadIdentifiers() {
  var request = ++latestLoad;
  var group = chosenGroup();
  if (!group) {
    identifiers = [];
    currentPage = totalPages = 1;
    return;
  }
  var params = new URLSearchParams({
    has: group.fields.map(function (field) { return field.name; }).join(","),
    page: currentPage,
    limit: PAGE_SIZE,
  });
  if (els.statusFilter.value) params.set("published", els.statusFilter.value);
  var reply = await Admin.api.get("/identifiers/admin?" + params);
  if (request !== latestLoad) return;
  identifiers = reply.items;
  totalPages = reply.totalPages;
  // A delete can empty the last page.
  if (currentPage > totalPages) {
    currentPage = totalPages;
    return loadIdentifiers();
  }
}

async function refresh() {
  await loadIdentifiers();
  renderTable();
}

/** Load and draw a page on the admin's request, with its loading and error states. */
async function showPage(page) {
  currentPage = page;
  clearError();
  closeForm();
  // Old rows must not stand under the new choice while it loads or if it fails.
  identifiers = [];
  totalPages = 1;
  renderTable();
  if (!chosenGroup()) return;
  els.empty.style.display = "none";
  els.loading.style.display = "";
  var request = latestLoad + 1;
  try {
    await refresh();
  } catch (err) {
    showError("Failed to load identifiers: " + err.message);
  } finally {
    if (request >= latestLoad) els.loading.style.display = "none";
  }
}

// So a saved record is in the list the admin then sees.
function showTypeOf(payload) {
  var group = FIELD_GROUPS.find(function (candidate) {
    return candidate.fields.some(function (field) { return hasValue(payload[field.name]); });
  });
  if (!group || group.key === els.typeFilter.value) return;
  els.typeFilter.value = group.key;
  els.statusFilter.value = "";
  currentPage = 1;
}

AdminIdentifiers.init = async function () {
  els = {
    loading: document.getElementById("identifiers-loading"),
    error: document.getElementById("identifiers-error"),
    empty: document.getElementById("identifiers-empty"),
    tableWrapper: document.getElementById("identifiers-table-wrapper"),
    tbody: document.getElementById("identifiers-tbody"),
    form: document.getElementById("identifier-form"),
    formTitle: document.getElementById("identifier-form-title"),
    fieldSections: document.getElementById("identifier-type-sections"),
    title: document.getElementById("ident-title"),
    externalUrl: document.getElementById("ident-external-url"),
    publish: document.getElementById("btn-publish-identifier"),
    state: document.getElementById("identifier-state"),
    save: document.getElementById("btn-save-identifier"),
    typeFilter: document.getElementById("filter-identifier-type"),
    statusFilter: document.getElementById("filter-identifier-status"),
    pager: document.getElementById("identifiers-pager"),
    pageLabel: document.getElementById("identifiers-page-label"),
    previous: document.getElementById("btn-identifiers-previous"),
    next: document.getElementById("btn-identifiers-next"),
  };

  buildTypeSections(els.fieldSections);

  document
    .getElementById("btn-new-identifier")
    .addEventListener("click", function () { openForm(null); });
  document
    .getElementById("btn-cancel-identifier")
    .addEventListener("click", closeForm);
  els.save.addEventListener("click", function () { return submitForm(false); });
  els.publish.addEventListener("click", togglePublished);
  els.tbody.addEventListener("click", onTableClick);
  FIELD_GROUPS.forEach(function (group) {
    var option = document.createElement("option");
    option.value = group.key;
    option.textContent = group.label;
    els.typeFilter.appendChild(option);
  });
  els.typeFilter.addEventListener("change", function () { return showPage(1); });
  els.statusFilter.addEventListener("change", function () { return showPage(1); });
  els.previous.addEventListener("click", function () { return showPage(currentPage - 1); });
  els.next.addEventListener("click", function () { return showPage(currentPage + 1); });

  var ok = await AdminAuth.requireSession();
  if (!ok) showError("Unable to verify session.");
};

// The page has no inline script, so its frame is built here, from
// admin-layout.js. It comes first because init() binds the topbar button by id.
document.addEventListener("DOMContentLoaded", function () {
  const adminShell = document.querySelector(".admin-shell");
  AdminLayout.injectSidebar(adminShell, "identifiers");
  AdminLayout.injectTopbar(adminShell, "Identifiers", null, null, [
    { label: "+ New Identifier", id: "btn-new-identifier", variant: "primary" },
  ]);
  AdminIdentifiers.init();
});
