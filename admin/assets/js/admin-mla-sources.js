// Reusable MLA Bibliography panel — attach/detach existing mla_sources, create
// new ones, edit them inline, and insert a citation at the editor cursor.
// Used by evidence, essays, historiography, responses, and blog post editors
// (JS-6: DOM built with element factories, never innerHTML with source data;
// event delegation for the attached list). Citations are atomic nodes in the
// document, inserted through the editor handle the page passes in; detaching
// a cited source warns first, naming how many citations it breaks.
//
// Note: Admin MUST be loaded before this script so Admin.api is available.

window.AdminMlaSources = {};

var AdminMlaSources = window.AdminMlaSources;

var HINT_TEXT = {
  default:
    "Put the cursor where the citation belongs, then use Insert citation " +
    "beside an attached source. The public page renders each citation as a " +
    "superscript link and the attached sources as the full MLA reference list.",
  blog:
    "Put the cursor where the citation belongs, then use Insert citation " +
    "beside an attached source. In a blog post each citation renders as " +
    'parenthetical "(Author)" text, and attached sources render as a full ' +
    "Bibliography at the end of the post on the public site.",
};

/**
 * Format an mla_sources row into a single-line MLA-ish citation string for
 * display in the admin (not the full public typographic rendering).
 *
 * @param {object} source
 * @returns {string}
 */
function formatCitation(source) {
  if (source.mla_journal_article_title) {
    var parts = [];
    if (source.mla_journal_article_author)
      parts.push(source.mla_journal_article_author + ".");
    parts.push('"' + source.mla_journal_article_title + '."');
    if (source.mla_journal_title) parts.push(source.mla_journal_title + ",");
    if (source.mla_journal_volume)
      parts.push("vol. " + source.mla_journal_volume + ",");
    if (source.mla_journal_issue)
      parts.push("no. " + source.mla_journal_issue + ",");
    if (source.mla_journal_date) parts.push(source.mla_journal_date + ",");
    if (source.mla_journal_page_reference)
      parts.push("pp. " + source.mla_journal_page_reference + ".");
    return parts.join(" ");
  }
  if (source.mla_book_title) {
    var bParts = [];
    if (source.mla_book_author) bParts.push(source.mla_book_author + ".");
    bParts.push(source.mla_book_title + ".");
    var bPlaceAndPublisher = [source.mla_book_place_of_publication, source.mla_book_publisher].filter(Boolean).join(": ");
    if (bPlaceAndPublisher) bParts.push(bPlaceAndPublisher + ",");
    if (source.mla_book_date) bParts.push(source.mla_book_date + ".");
    if (source.mla_book_page_reference)
      bParts.push("p. " + source.mla_book_page_reference + ".");
    return bParts.join(" ");
  }
  if (source.mla_website_title) {
    var wParts = [];
    if (source.mla_website_author) wParts.push(source.mla_website_author + ".");
    wParts.push('"' + source.mla_website_title + '."');
    if (source.mla_website_publisher)
      wParts.push(source.mla_website_publisher + ",");
    if (source.mla_website_date) wParts.push(source.mla_website_date + ",");
    if (source.mla_website_url) wParts.push(source.mla_website_url + ".");
    return wParts.join(" ");
  }
  return "Untitled source (#" + source.id + ")";
}

/**
 * Short label for a citation chip in the editor: the author surname where
 * the source has one, else a shortened title.
 *
 * @param {object} source
 * @returns {string}
 */
function citationChipLabel(source) {
  var author = source.mla_book_author || source.mla_journal_article_author ||
    source.mla_website_author || "";
  var surname = author.split(",")[0].trim().split(" ").pop();
  if (surname) return surname;
  var title = source.mla_book_title || source.mla_journal_article_title ||
    source.mla_website_title || "";
  return title ? title.slice(0, 24) : "Citation";
}

var FIELD_GROUPS = {
  website: [
    { key: "mla_website_author", label: "Author" },
    { key: "mla_website_title", label: "Title", spellcheck: true },
    { key: "mla_website_publisher", label: "Publisher / Site Name" },
    { key: "mla_website_date", label: "Date" },
    { key: "mla_website_url", label: "URL" },
  ],
  book: [
    { key: "mla_book_author", label: "Author" },
    { key: "mla_book_title", label: "Title", spellcheck: true },
    { key: "mla_book_place_of_publication", label: "Place of Publication" },
    { key: "mla_book_publisher", label: "Publisher" },
    { key: "mla_book_date", label: "Date" },
    { key: "mla_book_page_reference", label: "Page Reference" },
  ],
  journal: [
    { key: "mla_journal_article_author", label: "Author" },
    { key: "mla_journal_article_title", label: "Article Title", spellcheck: true },
    { key: "mla_journal_title", label: "Journal Title", spellcheck: true },
    { key: "mla_journal_volume", label: "Volume" },
    { key: "mla_journal_issue", label: "Issue" },
    { key: "mla_journal_date", label: "Date" },
    { key: "mla_journal_page_reference", label: "Page Reference" },
  ],
};

/**
 * Build the panel and mount it into `container`.
 *
 * @param {Element} container
 * @param {{ initialSourceIds?: number[], hintVariant?: 'default'|'blog',
 *   editor?: object|function(): object }?} opts
 *   `editor` is the rich-text editor handle (or a function returning it, for
 *   pages that mount the editor after the panel). Insert citation and the
 *   detach warning act through it.
 * @returns {{ getSelectedIds: function, syncEditorCitations: function }}
 *   `syncEditorCitations` re-sends the attached list to the editor, for a
 *   page whose editor mounts after the panel.
 */
AdminMlaSources.mount = function (container, opts) {
  if (!(container instanceof Element)) {
    throw new Error("AdminMlaSources.mount requires a DOM element container.");
  }

  opts = opts || {};
  var selectedIds = (opts.initialSourceIds || []).slice();

  function editorHandle() {
    var editor = typeof opts.editor === "function" ? opts.editor() : opts.editor;
    return editor && !editor.error ? editor : null;
  }

  // Keep the editor's broken-citation state in step with the attached list.
  function syncEditorCitations() {
    var editor = editorHandle();
    if (editor && typeof editor.setCitationState === "function") {
      editor.setCitationState({
        sources: selectedIds.map(function (id) {
          var source = catalogById[id];
          return { id: id, label: source ? citationChipLabel(source) : null };
        }),
      });
    }
  }
  var catalog = []; // full mla_sources rows, fetched once
  var catalogById = {};

  var root = document.createElement("div");
  root.className = "amla-panel";

  var hint = document.createElement("span");
  hint.className = "admin-form-hint amla-panel__hint";
  hint.textContent = HINT_TEXT[opts.hintVariant] || HINT_TEXT.default;

  var listEl = document.createElement("ul");
  listEl.className = "amla-panel__list";

  var attachRow = document.createElement("div");
  attachRow.className = "amla-panel__attach-row";

  var attachSelect = document.createElement("select");
  attachSelect.className = "admin-select amla-panel__attach-select";

  var attachBtn = document.createElement("button");
  attachBtn.type = "button";
  attachBtn.className = "admin-btn admin-btn--secondary admin-btn--sm";
  attachBtn.textContent = "Attach";

  attachRow.appendChild(attachSelect);
  attachRow.appendChild(attachBtn);

  var deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "admin-btn admin-btn--danger admin-btn--sm";
  deleteBtn.textContent = "Delete source";
  attachRow.appendChild(deleteBtn);

  var addToggleBtn = document.createElement("button");
  addToggleBtn.type = "button";
  addToggleBtn.className =
    "admin-btn admin-btn--ghost admin-btn--sm amla-panel__add-toggle";
  addToggleBtn.textContent = "+ Add new source";

  var formHost = document.createElement("div");
  formHost.className = "amla-panel__form-host";
  formHost.hidden = true;

  var statusEl = document.createElement("span");
  statusEl.className = "amla-panel__status";
  statusEl.setAttribute("role", "alert");

  root.appendChild(hint);
  root.appendChild(listEl);
  root.appendChild(attachRow);
  root.appendChild(addToggleBtn);
  root.appendChild(formHost);
  root.appendChild(statusEl);
  container.appendChild(root);

  function setStatus(message, isError) {
    statusEl.textContent = message || "";
    statusEl.className = isError
      ? "amla-panel__status amla-panel__status--error"
      : "amla-panel__status";
  }

  function renderAttachedList() {
    listEl.textContent = "";
    selectedIds.forEach(function (id) {
      var source = catalogById[id];
      var li = document.createElement("li");
      li.className = "amla-panel__item";
      li.dataset.sourceId = String(id);

      var text = document.createElement("span");
      text.className = "amla-panel__item-text";
      text.textContent = source
        ? formatCitation(source)
        : "Source #" + id + " (not found)";
      li.appendChild(text);

      var actions = document.createElement("span");
      actions.className = "amla-panel__item-actions";

      var insertBtn = document.createElement("button");
      insertBtn.type = "button";
      insertBtn.className = "admin-btn admin-btn--secondary admin-btn--sm";
      insertBtn.textContent = "Insert citation";
      insertBtn.dataset.action = "insert";
      actions.appendChild(insertBtn);

      var editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
      editBtn.textContent = "Edit";
      editBtn.dataset.action = "edit";
      actions.appendChild(editBtn);

      var removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "admin-btn admin-btn--danger admin-btn--sm";
      removeBtn.textContent = "Remove";
      removeBtn.dataset.action = "remove";
      actions.appendChild(removeBtn);

      li.appendChild(actions);
      listEl.appendChild(li);
    });
  }

  function renderAttachSelect() {
    attachSelect.textContent = "";
    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "— Select a source to attach —";
    attachSelect.appendChild(placeholder);

    catalog
      .filter(function (source) {
        return selectedIds.indexOf(source.id) === -1;
      })
      .forEach(function (source) {
        var option = document.createElement("option");
        option.value = String(source.id);
        option.textContent = formatCitation(source);
        attachSelect.appendChild(option);
      });
  }

  function refreshCatalogIndex() {
    catalogById = {};
    catalog.forEach(function (source) {
      catalogById[source.id] = source;
    });
  }

  async function reload() {
    try {
      var sources = await Admin.api.get("/sources");
      catalog = sources || [];
      refreshCatalogIndex();
      renderAttachedList();
      renderAttachSelect();
      syncEditorCitations();
    } catch (err) {
      // The attached ids are known even when the catalogue is not, so
      // broken citations still show; only their labels wait for a load.
      syncEditorCitations();
      setStatus(err.message || "Failed to load sources.", true);
    }
  }

  // ── Attach existing ──

  attachBtn.addEventListener("click", function () {
    var id = Number(attachSelect.value);
    if (!id) return;
    selectedIds.push(id);
    renderAttachedList();
    renderAttachSelect();
    syncEditorCitations();
    setStatus("");
  });

  // ── Delete from the catalogue ──

  // api/routes/sources.js refuses a source that a saved record still cites, and
  // its message is shown as it is.
  deleteBtn.addEventListener("click", async function () {
    var id = Number(attachSelect.value);
    if (!id) return;
    if (!confirm("Delete this source permanently? This cannot be undone.")) return;
    deleteBtn.disabled = true;
    try {
      await Admin.api.del("/sources/" + id);
      catalog = catalog.filter(function (source) {
        return source.id !== id;
      });
      refreshCatalogIndex();
      renderAttachSelect();
      setStatus("Source deleted.");
    } catch (err) {
      setStatus(err.message || "Failed to delete source.", true);
    } finally {
      deleteBtn.disabled = false;
    }
  });

  // ── Detach / edit (event delegation on the list, JS-6) ──

  listEl.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-action]");
    if (!button) return;
    var li = button.closest("li[data-source-id]");
    if (!li) return;
    var id = Number(li.dataset.sourceId);

    if (button.dataset.action === "insert") {
      var editor = editorHandle();
      if (!editor || typeof editor.insertMla !== "function") {
        setStatus("Open this record in the editor to insert a citation.", true);
        return;
      }
      if (editor.insertMla(id)) {
        setStatus("Citation inserted at the cursor.");
      } else {
        setStatus("The citation could not be inserted.", true);
      }
    } else if (button.dataset.action === "remove") {
      var editorForCount = editorHandle();
      var citations = editorForCount && typeof editorForCount.countCitations === "function"
        ? editorForCount.countCitations(id)
        : 0;
      if (citations > 0 && !confirm(
        "This source is cited " + citations + (citations === 1 ? " time" : " times") +
        " in the text. Removing it will break " +
        (citations === 1 ? "that citation" : "those citations") +
        " until the source is attached again. Remove it anyway?")) {
        return;
      }
      selectedIds = selectedIds.filter(function (existingId) {
        return existingId !== id;
      });
      renderAttachedList();
      renderAttachSelect();
      syncEditorCitations();
      setStatus(citations > 0
        ? "Source removed. " + citations +
          (citations === 1 ? " citation is" : " citations are") +
          " now broken until it is attached again."
        : "");
    } else if (button.dataset.action === "edit") {
      openForm(catalogById[id]);
    }
  });

  // ── Add / edit form ──

  function fieldGroupForKind(kind) {
    return FIELD_GROUPS[kind] || FIELD_GROUPS.website;
  }

  function detectKind(source) {
    if (source && source.mla_journal_article_title) return "journal";
    if (source && source.mla_book_title) return "book";
    return "website";
  }

  function openForm(existingSource) {
    formHost.hidden = false;
    formHost.textContent = "";
    addToggleBtn.hidden = true;

    var kindSelect = document.createElement("select");
    kindSelect.className = "admin-select amla-panel__kind-select";
    ["website", "book", "journal"].forEach(function (kind) {
      var option = document.createElement("option");
      option.value = kind;
      option.textContent =
        kind === "website"
          ? "Website"
          : kind === "book"
            ? "Book"
            : "Journal Article";
      kindSelect.appendChild(option);
    });
    kindSelect.value = detectKind(existingSource);

    var fieldsHost = document.createElement("div");
    fieldsHost.className = "amla-panel__fields";

    var inputs = {};

    function renderFields(kind) {
      fieldsHost.textContent = "";
      inputs = {};
      fieldGroupForKind(kind).forEach(function (field) {
        var group = document.createElement("div");
        group.className = "admin-form-group";

        var label = document.createElement("label");
        var inputId =
          "amla-" + field.key + "-" + Math.random().toString(36).slice(2, 8);
        label.className = "admin-form-group__label";
        label.setAttribute("for", inputId);
        label.textContent = field.label;

        var input = document.createElement("input");
        input.type = "text";
        input.className = "admin-input";
        input.spellcheck = field.spellcheck === true;
        input.id = inputId;
        input.value = (existingSource && existingSource[field.key]) || "";

        group.appendChild(label);
        group.appendChild(input);
        fieldsHost.appendChild(group);
        inputs[field.key] = input;
      });
    }

    renderFields(kindSelect.value);
    kindSelect.addEventListener("change", function () {
      renderFields(kindSelect.value);
    });

    var saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "admin-btn admin-btn--primary admin-btn--sm";
    saveBtn.textContent = existingSource ? "Save Changes" : "Create & Attach";

    var cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
    cancelBtn.textContent = "Cancel";

    function closeForm() {
      formHost.hidden = true;
      formHost.textContent = "";
      addToggleBtn.hidden = false;
      setStatus("");
    }

    saveBtn.addEventListener("click", async function () {
      // The /sources route refuses a save with no citation text (api/routes/sources.js).
      // This check gives the admin the reason before any request is sent. It
      // judges the row as it will be after the save, as the route does: a kind
      // that is not on screen keeps its stored text.
      var anyFilled = Object.values(FIELD_GROUPS)
        .flat()
        .some(function (field) {
          var input = inputs[field.key];
          var value = input
            ? input.value
            : existingSource && existingSource[field.key];
          return String(value || "").trim() !== "";
        });
      if (!anyFilled) {
        setStatus("Enter at least one field before saving.", true);
        return;
      }

      var payload = {};
      // An emptied field on edit must be null so the column clears.
      var emptyValue = existingSource ? null : undefined;
      Object.keys(inputs).forEach(function (key) {
        payload[key] = inputs[key].value.trim() || emptyValue;
      });

      saveBtn.disabled = true;
      try {
        var saved = existingSource
          ? await Admin.api.put("/sources/" + existingSource.id, payload)
          : await Admin.api.post("/sources", payload);

        var isNew = !existingSource;
        var existingIndex = catalog.findIndex(function (source) {
          return source.id === saved.id;
        });
        if (existingIndex === -1) {
          catalog.push(saved);
        } else {
          catalog[existingIndex] = saved;
        }
        refreshCatalogIndex();
        if (isNew) selectedIds.push(saved.id);
        renderAttachedList();
        renderAttachSelect();
        syncEditorCitations();
        closeForm();
      } catch (err) {
        setStatus(err.message || "Failed to save source.", true);
      } finally {
        saveBtn.disabled = false;
      }
    });

    cancelBtn.addEventListener("click", closeForm);

    var actionsRow = document.createElement("div");
    actionsRow.className = "amla-panel__form-actions";
    actionsRow.appendChild(saveBtn);
    actionsRow.appendChild(cancelBtn);

    formHost.appendChild(kindSelect);
    formHost.appendChild(fieldsHost);
    formHost.appendChild(actionsRow);
  }

  addToggleBtn.addEventListener("click", function () {
    openForm(null);
  });

  // Sync before the catalogue load settles: the attached ids alone
  // decide which citations are broken, so they show broken at once
  // rather than only after a successful fetch. Labels follow on load.
  syncEditorCitations();
  reload();

  return {
    getSelectedIds: function () {
      return selectedIds.slice();
    },
    syncEditorCitations: syncEditorCitations,
  };
};
