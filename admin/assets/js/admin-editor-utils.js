// Form helpers shared by the admin record editors: id-list parsing, identifier
// names, the admin's single HTML escaper, required/slug validation, auto-slug, and mounting of the
// rich-text editor, image and bibliography panels. One copy here means a fix reaches every editor.
//
// Used by: admin/{evidence,essays,blog,debate,historiography}/edit-[id].html,
// the popular and academic challenge edit-[id].html pages, and the new.html
// pages of essays, blog, debate, historiography, evidence and the challenges.
// admin-sites.js and admin-record-form.js label their identifier checklists
// with identifierName.
// admin/collections/index.html, admin/news/index.html and admin/wikipedia/index.html
// use wireAutoSlug only. The slug rule itself is Admin.slugify in admin.js, which
// must load first (the other admin scripts load it the same way).
// The mounted cards take
// their spacing from forms.css, which every one of these pages gets through
// admin.css.
// Tested by: admin/tests/admin-editor-utils.test.js

window.AdminEditorUtils = {};

var AdminEditorUtils = window.AdminEditorUtils;

/**
 * @param {object} identifier  a row of GET /identifiers/admin
 * @returns {string} The text that names it in a checklist.
 */
AdminEditorUtils.identifierName = function (identifier) {
  var key = [
    "title", "manuscript_title", "manuscript_number", "iaa_number", "pleiades_name",
    "pleiades_number", "mega_jordan_number", "eamena_number", "viaf_number",
    "chinese_historical_number", "trismegistos_number", "orcid_id", "wikidata_id", "trismegistos_person_number", "lgpn_id", "pir_reference", "doi", "edh_id", "edcs_id", "phi_number", "edr_id", "edb_number", "cil_reference", "ig_reference", "seg_reference", "ae_reference", "ldab_number", "hgv_number", "ddbdp_id", "rpc_number", "ric_reference", "diktyon_id", "source_title", "event_name", "individual", "isbn_book_title", "isbn",
  ].find(function (name) { return identifier[name]; });
  return key ? String(identifier[key]) : "Identifier " + identifier.id;
};

/**
 * Parse a comma-separated string of IDs into an array of integers.
 * Non-numeric entries are dropped. Blank input gives [], not undefined: the
 * models rewrite a link set only when its key is present, so an omitted key
 * would keep the links that the admin has just emptied.
 *
 * @param {string} str
 * @returns {number[]}
 */
AdminEditorUtils.parseIdList = function (str) {
  if (!str || !str.trim()) return [];
  return str
    .split(",")
    .map(function (s) {
      return parseInt(s.trim(), 10);
    })
    .filter(function (n) {
      return !isNaN(n);
    });
};

// Admin scripts are classic scripts, so they cannot statically import the ES
// module frontend/assets/js/utils/escape-html.js, and the editors need an
// escaper before a dynamic import() could resolve. This is the admin's one
// escaper (JS-6). It must produce the same output as that module; the test in
// admin/tests/admin-editor-utils.test.js compares the two.
var ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#x27;",
};

/**
 * Escape a value for HTML text content and quoted attributes. Never use it
 * for a URL, an inline script or a style. Null/undefined give an empty
 * string; other non-strings are converted to strings first.
 *
 * @param {*} val
 * @returns {string}
 */
AdminEditorUtils.esc = function (val) {
  var str = typeof val === "string" ? val : String(val == null ? "" : val);
  return str.replace(/[&<>"']/g, function (c) {
    return ESCAPE_MAP[c];
  });
};

// Must equal SLUG_PATTERN in api/lib/journal-field-validation.js, which
// rejects any slug this pattern rejects. If the two differ, the form accepts a
// slug that the API then refuses.
AdminEditorUtils.SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Clear the form-level error banner and any per-field error state.
 *
 * @param {HTMLElement} formError   the form-level error banner element
 * @param {Array<{input?: HTMLElement, errEl?: HTMLElement}>} [fields]
 */
AdminEditorUtils.clearErrors = function (formError, fields) {
  if (formError) {
    formError.style.display = "none";
    formError.textContent = "";
  }
  (fields || []).forEach(function (field) {
    if (field.errEl) {
      field.errEl.style.display = "none";
      field.errEl.textContent = "";
    }
    if (field.input) {
      field.input.classList.remove("admin-input--error");
    }
  });
};

/**
 * Clear errors, then validate that every field in `fields` is non-blank.
 * A field with `slug: true` must also match SLUG_PATTERN.
 *
 * @param {HTMLElement} formError
 * @param {Array<{input: HTMLElement, errEl: HTMLElement, label: string, slug?: boolean}>} fields
 * @returns {boolean} true if every field is valid
 */
AdminEditorUtils.validate = function (formError, fields) {
  AdminEditorUtils.clearErrors(formError, fields);
  var valid = true;
  (fields || []).forEach(function (field) {
    var value = field.input.value.trim();
    var message = "";
    if (!value) {
      message = field.label + " is required.";
    } else if (field.slug && !AdminEditorUtils.SLUG_PATTERN.test(value)) {
      message = field.label + " must be lowercase letters, numbers, and hyphens.";
    }
    if (message) {
      field.errEl.textContent = message;
      field.errEl.style.display = "block";
      field.input.classList.add("admin-input--error");
      valid = false;
    }
  });
  return valid;
};

/**
 * Fill the slug from the title as the editor types, until the slug field is
 * edited by hand. A slug that is already filled when this is called is never
 * rewritten: it is the public URL of a saved record, so call this after the
 * stored value is in the field.
 *
 * @param {HTMLInputElement} titleInput
 * @param {HTMLInputElement} slugInput
 * @returns {void}
 */
AdminEditorUtils.wireAutoSlug = function (titleInput, slugInput) {
  var slugAuto = !slugInput.value.trim();
  titleInput.addEventListener("input", function () {
    if (slugAuto) slugInput.value = Admin.slugify(titleInput.value);
  });
  slugInput.addEventListener("input", function () {
    slugAuto = false;
  });
};

/**
 * Build the "Images" card (title + mount point) and mount
 * AdminFigureCaptions into it, tracking the editor's figure nodes. Shared
 * so every editor calls one line instead of hand-rolling the same card
 * markup (SR-4) — mirrors mountMlaPanel's shape below.
 *
 * @param {HTMLElement} containerEl  element to append the Images card to
 * @param {{editor: object}} opts
 *   {editor} with the rich-text editor handle whose figure nodes the
 *   panel edits
 * @returns {{rescan: function}|null} the mounted AdminFigureCaptions panel
 */
AdminEditorUtils.mountFigureCaptionsPanel = function (containerEl, opts) {
  if (!containerEl) {
    console.warn(
      "AdminEditorUtils.mountFigureCaptionsPanel: containerEl is required.",
    );
    return null;
  }
  if (typeof AdminFigureCaptions === "undefined") {
    console.error(
      "AdminEditorUtils.mountFigureCaptionsPanel: AdminFigureCaptions is not loaded.",
    );
    var errorCard = document.createElement("div");
    errorCard.className = "admin-form-card admin-form-card--stacked";
    var errorTitle = document.createElement("div");
    errorTitle.className = "admin-form-card__title";
    errorTitle.textContent = "Images";
    var errorText = document.createElement("p");
    errorText.setAttribute("role", "alert");
    errorText.textContent =
      "The Images panel could not load: its script is missing from this " +
      "page. Reload the page; picture captions cannot be edited until it loads.";
    errorCard.appendChild(errorTitle);
    errorCard.appendChild(errorText);
    containerEl.appendChild(errorCard);
    if (typeof showToast === "function") showToast(errorText.textContent, "error");
    return null;
  }

  var imagesCard = document.createElement("div");
  imagesCard.className = "admin-form-card admin-form-card--stacked";

  var imagesTitle = document.createElement("div");
  imagesTitle.className = "admin-form-card__title";
  imagesTitle.textContent = "Images";
  imagesCard.appendChild(imagesTitle);

  var imagesMount = document.createElement("div");
  imagesCard.appendChild(imagesMount);

  containerEl.appendChild(imagesCard);

  var panelOpts = opts || {};
  return AdminFigureCaptions.mount(imagesMount, panelOpts);
};

/**
 * Build the "Bibliography" card (title + mount point) and mount the Sources
 * panel into it, seeded from this record's existing MLA source links. Always
 * reads `link.id`, the field the API returns for a linked MLA source, so no
 * editor reads a different key.
 *
 * @param {HTMLElement} containerEl   element to append the Bibliography card to
 * @param {Array<{id: number}>} mlaSources  the record's existing mla_sources links
 * @param {{hintVariant?: string, editor?: object,
 *   sourcesPanel: {mount: function(HTMLElement, object): object}}} opts
 *   `sourcesPanel` is the Sources panel module, passed in by the page. It is
 *   required: without it the function warns and returns null.
 * @returns {{getSelectedIds: function}|null} the mounted Sources panel
 */
AdminEditorUtils.mountMlaPanel = function (containerEl, mlaSources, opts) {
  opts = opts || {};

  if (!containerEl) {
    console.warn("AdminEditorUtils.mountMlaPanel: containerEl is required.");
    return null;
  }
  // Passed in rather than read as a global: this module sits below Sources (MOD-8).
  if (!opts.sourcesPanel) {
    console.warn(
      "AdminEditorUtils.mountMlaPanel: opts.sourcesPanel is required.",
    );
    return null;
  }

  var mlaCard = document.createElement("div");
  mlaCard.className = "admin-form-card admin-form-card--stacked";

  var mlaTitle = document.createElement("div");
  mlaTitle.className = "admin-form-card__title";
  mlaTitle.textContent = "Bibliography";
  mlaCard.appendChild(mlaTitle);

  var mlaMount = document.createElement("div");
  mlaMount.id = "mla-sources-mount";
  mlaCard.appendChild(mlaMount);

  containerEl.appendChild(mlaCard);

  var mountOpts = {
    initialSourceIds: (mlaSources || []).map(function (link) {
      return link.id;
    }),
  };
  if (opts.hintVariant) mountOpts.hintVariant = opts.hintVariant;
  if (opts.editor) mountOpts.editor = opts.editor;

  return opts.sourcesPanel.mount(mlaMount, mountOpts);
};

/**
 * Mount the rich-text editor into a container: the one wiring helper every
 * record editor uses, so mount, value get/set, change events and the
 * Ctrl/Cmd+Enter save shortcut behave the same on every page. A missing
 * editor script or vendored library is a visible error in the field, never
 * a dead field.
 *
 * @param {HTMLElement} containerEl  element to mount the editor into
 * @param {{value?: object|string|null, onChange?: function,
 *   features?: object|string[], label?: string,
 *   onSaveShortcut?: function(): void}} [opts]
 *   Remaining options pass through to AdminRichTextEditor.mount.
 * @returns {object|null} the editor handle, or null when the editor script
 *   is not loaded (the container shows the error)
 */
AdminEditorUtils.mountRichTextEditor = function (containerEl, opts) {
  opts = opts || {};
  if (!containerEl) {
    console.warn("AdminEditorUtils.mountRichTextEditor: containerEl is required.");
    return null;
  }
  if (typeof AdminRichTextEditor === "undefined") {
    console.error(
      "AdminEditorUtils.mountRichTextEditor: AdminRichTextEditor is not loaded.",
    );
    var box = document.createElement("div");
    box.className = "rich-text-editor__error";
    box.setAttribute("role", "alert");
    box.textContent =
      "The editor could not load: the editor script is missing from this " +
      "page. Reload the page; do not save this record until the text is visible.";
    containerEl.appendChild(box);
    return null;
  }
  var handle = AdminRichTextEditor.mount(containerEl, opts);
  if (opts.onSaveShortcut) {
    containerEl.addEventListener("keydown", function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        opts.onSaveShortcut();
      }
    });
  }
  return handle;
};
