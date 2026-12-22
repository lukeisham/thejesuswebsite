// Field-rendering helpers for the record edit pages. Each field is built by hand
// from a per-field options object. The builder has no generic assembly from a
// schema, because each editor needs its own field order and callbacks.
// Labels come from the calling page, never from server data (JS-6).
//
// Used by: admin/{evidence,essays,blog,debate,historiography}/edit-[id].html

window.AdminFormBuilder = {};

var AdminFormBuilder = window.AdminFormBuilder;

// Rich-text fields by id, so getFieldValue/setFieldValue reach the editor
// handle the same way they reach an input's value.
var richTextFields = {};

function buildFieldShell(opts) {
  var div = document.createElement("div");
  div.className = "admin-form-group";

  var lbl = document.createElement("label");
  lbl.className = "admin-form-group__label";
  lbl.setAttribute("for", opts.id);
  lbl.innerHTML =
    opts.label + (opts.required ? ' <span aria-hidden="true">*</span>' : "");
  div.appendChild(lbl);

  return div;
}

function appendHintAndError(div, opts) {
  var hintId = opts.id + "-hint";
  var errId = opts.id + "-error";

  if (opts.hint) {
    var hintEl = document.createElement("span");
    hintEl.className = "admin-form-hint";
    hintEl.id = hintId;
    hintEl.textContent = opts.hint;
    div.appendChild(hintEl);
  }

  var errEl = document.createElement("span");
  errEl.className = "admin-form-hint";
  errEl.id = errId;
  errEl.style.display = "none";
  errEl.style.color = "var(--admin-danger)";
  errEl.setAttribute("role", "alert");
  div.appendChild(errEl);

  return errEl;
}

/**
 * Append a labeled text/url/date/number input field. Pass `spellcheck: true` for
 * prose only: slugs, keywords, ids, URLs, verses, dates and names stay unchecked
 * (setup/ARCHITECTURE/admin-editor-parts.md row 13). Autocorrect is left to the
 * browser and macOS settings.
 *
 * @param {HTMLElement} container
 * @param {{id: string, label: string, type?: string, required?: boolean,
 *   placeholder?: string, hint?: string, value?: string, spellcheck?: boolean}} opts
 * @returns {HTMLElement|null} the field's wrapping div
 */
AdminFormBuilder.addField = function (container, opts) {
  opts = opts || {};
  if (!container || !opts.id) {
    console.warn(
      "AdminFormBuilder.addField: container and opts.id are required.",
    );
    return null;
  }

  var div = buildFieldShell(opts);
  var hintId = opts.id + "-hint";
  var errId = opts.id + "-error";

  var input = document.createElement("input");
  input.className = "admin-input";
  input.type =
    opts.type === "url"
      ? "url"
      : opts.type === "date"
        ? "date"
        : opts.type === "number"
          ? "number"
          : "text";
  input.id = opts.id;
  input.placeholder = opts.placeholder || "";
  input.spellcheck = opts.spellcheck === true;
  input.setAttribute("aria-describedby", hintId + " " + errId);
  if (opts.value !== undefined && opts.value !== null) input.value = opts.value;
  div.appendChild(input);

  appendHintAndError(div, opts);
  container.appendChild(div);
  return div;
};

/**
 * Append a labeled textarea field. Every textarea built here holds prose, so the
 * browser checks its spelling. Autocorrect is left to the browser and macOS
 * settings. A record body uses addRichTextField, whose editor sets its own.
 *
 * @param {HTMLElement} container
 * @param {{id: string, label: string, required?: boolean, placeholder?: string,
 *   hint?: string, value?: string, rows?: number, maxLength?: number}} opts
 *   `maxLength` stops typing at that length. Where the API also limits the field,
 *   the number must equal the API limit (e.g. api/lib/journal-field-validation.js).
 * @returns {HTMLElement|null} the field's wrapping div
 */
AdminFormBuilder.addTextarea = function (container, opts) {
  opts = opts || {};
  if (!container || !opts.id) {
    console.warn(
      "AdminFormBuilder.addTextarea: container and opts.id are required.",
    );
    return null;
  }

  var div = buildFieldShell(opts);
  var hintId = opts.id + "-hint";
  var errId = opts.id + "-error";

  var textarea = document.createElement("textarea");
  textarea.className = "admin-textarea";
  textarea.rows = opts.rows || 20;
  textarea.id = opts.id;
  textarea.placeholder = opts.placeholder || "";
  textarea.spellcheck = true;
  if (opts.maxLength) textarea.maxLength = opts.maxLength;
  textarea.setAttribute("aria-describedby", hintId + " " + errId);
  if (opts.value !== undefined && opts.value !== null)
    textarea.value = opts.value;
  div.appendChild(textarea);

  appendHintAndError(div, opts);
  container.appendChild(div);
  return div;
};

/**
 * Append a labeled <select> field.
 *
 * @param {HTMLElement} container
 * @param {{id: string, label: string, options: Array<{value: string, label: string}>,
 *   selected?: string, hint?: string}} opts
 * @returns {HTMLElement|null} the field's wrapping div
 */
AdminFormBuilder.addSelectField = function (container, opts) {
  opts = opts || {};
  if (!container || !opts.id) {
    console.warn(
      "AdminFormBuilder.addSelectField: container and opts.id are required.",
    );
    return null;
  }

  var div = buildFieldShell(opts);
  var hintId = opts.id + "-hint";
  var errId = opts.id + "-error";

  var select = document.createElement("select");
  select.className = "admin-select";
  select.id = opts.id;
  select.setAttribute("aria-describedby", hintId + " " + errId);
  (opts.options || []).forEach(function (o) {
    var optionEl = document.createElement("option");
    optionEl.value = o.value;
    optionEl.textContent = o.label;
    if (o.value === opts.selected) optionEl.selected = true;
    select.appendChild(optionEl);
  });
  div.appendChild(select);

  appendHintAndError(div, opts);
  container.appendChild(div);
  return div;
};

/**
 * Append a labeled rich-text editor field, beside addTextarea. The editor
 * surface carries spellcheck and lang="en-AU" (D-014); the label, hint and
 * error wiring match the other fields. A missing editor script shows a
 * visible error in the field, never a dead field.
 *
 * @param {HTMLElement} container
 * @param {{id: string, label: string, required?: boolean, hint?: string,
 *   placeholder?: string, value?: object|string|null,
 *   features?: object|string[], onChange?: function, editorOpts?: object}} opts
 *   `editorOpts` passes through to AdminRichTextEditor.mount (citation
 *   state, picture insert, toasts).
 * @returns {HTMLElement|null} the field's wrapping div, with the editor
 *   handle on its `richTextEditor` property
 */
AdminFormBuilder.addRichTextField = function (container, opts) {
  opts = opts || {};
  if (!container || !opts.id) {
    console.warn(
      "AdminFormBuilder.addRichTextField: container and opts.id are required.",
    );
    return null;
  }

  var div = buildFieldShell(opts);
  div.classList.add("admin-rich-text-field");
  var hintId = opts.id + "-hint";
  var errId = opts.id + "-error";

  var host = document.createElement("div");
  host.id = opts.id;
  host.setAttribute("aria-describedby", hintId + " " + errId);
  div.appendChild(host);

  appendHintAndError(div, opts);
  container.appendChild(div);

  if (typeof AdminRichTextEditor === "undefined") {
    console.error(
      "AdminFormBuilder.addRichTextField: AdminRichTextEditor is not loaded.",
    );
    var box = document.createElement("div");
    box.className = "rich-text-editor__error";
    box.setAttribute("role", "alert");
    box.textContent =
      "The editor could not load: the editor script is missing from this " +
      "page. Reload the page; do not save this record until the text is visible.";
    host.appendChild(box);
    div.richTextEditor = null;
    return div;
  }

  var editor = AdminRichTextEditor.mount(host, Object.assign({}, opts.editorOpts, {
    value: opts.value,
    features: opts.features,
    label: opts.label,
    placeholder: opts.placeholder,
    onChange: opts.onChange,
  }));
  div.richTextEditor = editor;
  richTextFields[opts.id] = editor;
  return div;
};

/**
 * The editor handle for a rich-text field built by addRichTextField.
 *
 * @param {string} id
 * @returns {object|null}
 */
AdminFormBuilder.getRichTextEditor = function (id) {
  return richTextFields[id] || null;
};

/**
 * Read a field's value by id. Checkboxes return a boolean, rich-text fields
 * return the document object, everything else returns the raw string
 * `.value`.
 *
 * @param {string} id
 * @returns {string|boolean|object|undefined}
 */
AdminFormBuilder.getFieldValue = function (id) {
  if (richTextFields[id]) return richTextFields[id].getValue();
  var el = document.getElementById(id);
  if (!el) {
    console.warn("AdminFormBuilder.getFieldValue: no element with id #" + id);
    return undefined;
  }
  if (el.type === "checkbox") return el.checked;
  return el.value;
};

/**
 * Write a field's value by id. Checkboxes take a boolean, rich-text fields
 * take a document, everything else takes the raw string `.value`.
 *
 * @param {string} id
 * @param {string|boolean|object} value
 */
AdminFormBuilder.setFieldValue = function (id, value) {
  if (richTextFields[id]) {
    richTextFields[id].setValue(value);
    return;
  }
  var el = document.getElementById(id);
  if (!el) {
    console.warn("AdminFormBuilder.setFieldValue: no element with id #" + id);
    return;
  }
  if (el.type === "checkbox") el.checked = !!value;
  else el.value = value;
};

/**
 * Hide and clear the `#<id>-error` hint for each field id, and remove the
 * `admin-input--error` class from the field itself.
 *
 * @param {string[]} ids
 */
AdminFormBuilder.clearFieldErrors = function (ids) {
  (ids || []).forEach(function (id) {
    var input = document.getElementById(id);
    var errEl = document.getElementById(id + "-error");
    if (errEl) {
      errEl.style.display = "none";
      errEl.textContent = "";
    }
    if (input) {
      input.classList.remove("admin-input--error");
      if (input.parentNode && input.parentNode.classList) {
        input.parentNode.classList.remove("admin-rich-text-field--error");
      }
    }
  });
};
