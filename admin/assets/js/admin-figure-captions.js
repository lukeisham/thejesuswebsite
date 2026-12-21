// The Images panel — one row per picture in the body, editing
// caption, alt text, credit and alignment, or removing the picture.
//
// With a rich-text editor handle the rows are the document's figure nodes,
// edited through the wrapper (never by mutating the library model, and with
// no shortcode splicing). Without one it keeps the older behaviour for
// pages not yet on the editor: one row per [figure] shortcode in a content
// textarea, written back via AdminFigureShortcodes, which must then be
// loaded before this script.
//
// Used by every record editor through AdminEditorUtils.mountFigureCaptionsPanel.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there, so
// the non-DOM helpers below can be unit tested by requiring this file.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminFigureCaptions = {};

var AdminFigureCaptions = globalScope.AdminFigureCaptions;

var RESCAN_DEBOUNCE_MS = 250;

/**
 * Derive one row view-model per parsed figure, in document order. Pure —
 * no DOM. Re-deriving this from a fresh parseFigures() on every render is
 * what guarantees row N always maps to the Nth *current* figure rather
 * than a stale offset: there is no persisted row/figure mapping to drift.
 *
 * @param {string} text - current textarea value
 * @returns {Array<object>} rows with caption, alt and credit keeping null
 *   (inherit) apart from "" (explicitly blank)
 */
function buildRowViewModels(text) {
  return AdminFigureShortcodes.parseFigures(text).map(function (figure, index) {
    return {
      index: index,
      captionId: "afig-caption-" + index,
      altId: "afig-alt-" + index,
      creditId: "afig-credit-" + index,
      alignId: "afig-align-" + index,
      src: figure.src,
      caption: figure.caption,
      alt: figure.alt,
      credit: figure.credit,
      align: figure.align,
    };
  });
}

/**
 * Create a debounced rescan scheduler. Pure factory — takes the timer
 * functions as arguments so tests can inject fakes instead of relying on
 * real elapsed time.
 *
 * @param {function} fn - function to call after the delay
 * @param {number} delayMs
 * @param {function} [setTimeoutFn]
 * @param {function} [clearTimeoutFn]
 * @returns {function} call to (re)schedule; resets any pending call
 */
function createDebouncer(fn, delayMs, setTimeoutFn, clearTimeoutFn) {
  var setFn = setTimeoutFn || setTimeout;
  var clearFn = clearTimeoutFn || clearTimeout;
  var timer = null;
  return function () {
    if (timer) clearFn(timer);
    timer = setFn(fn, delayMs);
  };
}

AdminFigureCaptions.buildRowViewModels = buildRowViewModels;
AdminFigureCaptions.createDebouncer = createDebouncer;

/**
 * One row view-model per figure node, in document order. Pure — no DOM.
 * Caption, alt and credit keep null (inherit the registry value) apart
 * from "" (explicitly blank); the inputs show "" for both, and only a
 * field the author changes is written back, so clearing a field is an
 * explicit blank that wins over the registry and an untouched field
 * keeps inheriting.
 *
 * @param {Array<object>} figures  figure fields from the editor handle
 * @returns {Array<object>}
 */
function buildFigureRowViewModels(figures) {
  return (figures || []).map(function (figure, index) {
    return {
      index: index,
      captionId: "afig-caption-" + index,
      altId: "afig-alt-" + index,
      creditId: "afig-credit-" + index,
      alignId: "afig-align-" + index,
      pictureId: figure.pictureId === undefined ? null : figure.pictureId,
      src: figure.src,
      caption: figure.caption === undefined ? null : figure.caption,
      alt: figure.alt === undefined ? null : figure.alt,
      credit: figure.credit === undefined ? null : figure.credit,
      align: figure.align || null,
      size: figure.size || null,
    };
  });
}

AdminFigureCaptions.buildFigureRowViewModels = buildFigureRowViewModels;

/**
 * Mount the panel into `container`. With opts.editor the rows track the
 * editor's figure nodes; otherwise they track the textarea identified by
 * opts.textareaId.
 *
 * @param {Element} container
 * @param {{ textareaId?: string, editor?: object|function(): object }} opts
 * @returns {{ rescan: function }|null}
 */
AdminFigureCaptions.mount = function (container, opts) {
  opts = opts || {};

  if (!container || typeof container.appendChild !== "function") {
    throw new Error("AdminFigureCaptions.mount requires a DOM element container.");
  }

  if (opts.editor) return mountFigureEditorPanel(container, opts);

  var textarea = document.getElementById(opts.textareaId);
  if (!textarea) {
    var error = document.createElement("p");
    error.className = "afig-caption-empty";
    error.setAttribute("role", "alert");
    error.textContent =
      "The Images panel could not load: the text field is missing from " +
      "this page. Reload the page.";
    container.appendChild(error);
    return null;
  }

  var list = document.createElement("div");
  list.className = "afig-caption-list";
  container.appendChild(list);

  var currentFigures = [];

  function writeBack(index, updates) {
    var figure = currentFigures[index];
    if (!figure) return;

    var scrollTop = textarea.scrollTop;
    var selectionStart = textarea.selectionStart;
    var selectionEnd = textarea.selectionEnd;

    textarea.value = AdminFigureShortcodes.replaceFigureAt(
      textarea.value,
      figure,
      updates,
    );

    textarea.scrollTop = scrollTop;
    textarea.setSelectionRange(selectionStart, selectionEnd);

    textarea.dispatchEvent(new Event("input", { bubbles: true }));

    render();
  }

  function removeAt(index) {
    var figure = currentFigures[index];
    if (!figure) return;

    var scrollTop = textarea.scrollTop;

    textarea.value = AdminFigureShortcodes.removeFigureAt(
      textarea.value,
      figure,
    );

    textarea.scrollTop = scrollTop;

    textarea.dispatchEvent(new Event("input", { bubbles: true }));

    render();
  }

  function buildRow(viewModel) {
    var index = viewModel.index;
    var row = document.createElement("div");
    row.className = "afig-caption-row";

    var thumb = document.createElement("img");
    thumb.className = "afig-caption-row__thumb";
    thumb.src = viewModel.src;
    thumb.alt = viewModel.alt || "Picture " + (index + 1) + " in this text";
    thumb.loading = "lazy";
    row.appendChild(thumb);

    var fields = document.createElement("div");
    fields.className = "afig-caption-row__fields";
    row.appendChild(fields);

    function labelledField(labelText, id, value, spellcheck) {
      var wrap = document.createElement("div");
      var label = document.createElement("label");
      label.className = "admin-form-group__label";
      label.setAttribute("for", id);
      label.textContent = labelText;
      var input = document.createElement("input");
      input.type = "text";
      input.className = "admin-input";
      input.spellcheck = spellcheck;
      if (spellcheck) input.setAttribute("lang", "en-AU");
      input.id = id;
      input.value = value || "";
      wrap.appendChild(label);
      wrap.appendChild(input);
      fields.appendChild(wrap);
      return input;
    }

    var captionInput = labelledField("Caption", viewModel.captionId, viewModel.caption, true);
    var altInput = labelledField("Alt text", viewModel.altId, viewModel.alt, true);
    var creditInput = labelledField("Credit", viewModel.creditId, viewModel.credit, false);

    var alignLabel = document.createElement("label");
    alignLabel.className = "admin-form-group__label";
    alignLabel.setAttribute("for", viewModel.alignId);
    alignLabel.textContent = "Alignment";
    var alignSelect = document.createElement("select");
    alignSelect.className = "admin-input";
    alignSelect.id = viewModel.alignId;
    [
      { value: "", label: "None (in the text flow)" },
      { value: "left", label: "Left" },
      { value: "right", label: "Right" },
    ].forEach(function (opt) {
      var optionEl = document.createElement("option");
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      if ((viewModel.align || "") === opt.value) optionEl.selected = true;
      alignSelect.appendChild(optionEl);
    });
    fields.appendChild(alignLabel);
    fields.appendChild(alignSelect);

    // Only the field the author changed is written: an untouched null
    // keeps inheriting the registry value instead of becoming blank.
    function commitField(key, input) {
      var updates = {};
      updates[key] = input.value;
      writeBack(index, updates);
    }
    captionInput.addEventListener("change", function () { commitField("caption", captionInput); });
    altInput.addEventListener("change", function () { commitField("alt", altInput); });
    creditInput.addEventListener("change", function () { commitField("credit", creditInput); });
    alignSelect.addEventListener("change", function () {
      writeBack(index, { align: alignSelect.value || null });
    });

    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "admin-btn admin-btn--danger admin-btn--sm";
    removeBtn.textContent = "Remove image";
    removeBtn.addEventListener("click", function () {
      removeAt(index);
    });
    fields.appendChild(removeBtn);

    return row;
  }

  function render() {
    currentFigures = AdminFigureShortcodes.parseFigures(textarea.value);
    var viewModels = buildRowViewModels(textarea.value);

    while (list.firstChild) list.removeChild(list.firstChild);

    if (viewModels.length === 0) {
      var empty = document.createElement("p");
      empty.className = "afig-caption-empty";
      empty.textContent =
        "No pictures in this text yet — use Insert Image to add one.";
      list.appendChild(empty);
      return;
    }

    viewModels.forEach(function (viewModel) {
      list.appendChild(buildRow(viewModel));
    });
  }

  var scheduleRescan = createDebouncer(render, RESCAN_DEBOUNCE_MS);

  textarea.addEventListener("input", scheduleRescan);

  render();

  return { rescan: render };
};

// Editor mode: rows edit figure nodes through the wrapper commands.
function mountFigureEditorPanel(container, opts) {
  function editorHandle() {
    var editor = typeof opts.editor === "function" ? opts.editor() : opts.editor;
    return editor && !editor.error ? editor : null;
  }

  var list = document.createElement("div");
  list.className = "afig-caption-list";
  container.appendChild(list);

  function labelledField(labelText, id, value, spellcheck) {
    var wrap = document.createElement("div");
    var label = document.createElement("label");
    label.className = "admin-form-group__label";
    label.setAttribute("for", id);
    label.textContent = labelText;
    var input = document.createElement("input");
    input.type = "text";
    input.className = "admin-input";
    input.spellcheck = spellcheck;
    if (spellcheck) input.setAttribute("lang", "en-AU");
    input.id = id;
    input.value = value || "";
    wrap.appendChild(label);
    wrap.appendChild(input);
    return { wrap: wrap, input: input };
  }

  function buildRow(viewModel) {
    var index = viewModel.index;
    var row = document.createElement("div");
    row.className = "afig-caption-row";

    var thumb = document.createElement("img");
    thumb.className = "afig-caption-row__thumb";
    thumb.src = viewModel.src;
    thumb.alt = viewModel.alt || "Picture " + (index + 1) + " in this text";
    thumb.loading = "lazy";
    row.appendChild(thumb);

    var fields = document.createElement("div");
    fields.className = "afig-caption-row__fields";
    row.appendChild(fields);

    var caption = labelledField("Caption", viewModel.captionId, viewModel.caption, true);
    var alt = labelledField("Alt text", viewModel.altId, viewModel.alt, true);
    var credit = labelledField("Credit", viewModel.creditId, viewModel.credit, false);
    fields.appendChild(caption.wrap);
    fields.appendChild(alt.wrap);
    fields.appendChild(credit.wrap);

    var alignLabel = document.createElement("label");
    alignLabel.className = "admin-form-group__label";
    alignLabel.setAttribute("for", viewModel.alignId);
    alignLabel.textContent = "Alignment";
    var alignSelect = document.createElement("select");
    alignSelect.className = "admin-input";
    alignSelect.id = viewModel.alignId;
    [
      { value: "", label: "None (in the text flow)" },
      { value: "left", label: "Left" },
      { value: "right", label: "Right" },
    ].forEach(function (opt) {
      var optionEl = document.createElement("option");
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      if ((viewModel.align || "") === opt.value) optionEl.selected = true;
      alignSelect.appendChild(optionEl);
    });
    fields.appendChild(alignLabel);
    fields.appendChild(alignSelect);

    // Only the field the author changed is written: an untouched null
    // keeps inheriting the registry value instead of becoming blank.
    function commitField(key, input) {
      var editor = editorHandle();
      if (!editor) return;
      var updates = {};
      updates[key] = input.value;
      editor.updateFigure(index, updates);
    }
    caption.input.addEventListener("change", function () { commitField("caption", caption.input); });
    alt.input.addEventListener("change", function () { commitField("alt", alt.input); });
    credit.input.addEventListener("change", function () { commitField("credit", credit.input); });
    alignSelect.addEventListener("change", function () {
      var editor = editorHandle();
      if (editor) editor.updateFigure(index, { align: alignSelect.value || null });
    });

    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "admin-btn admin-btn--danger admin-btn--sm";
    removeBtn.textContent = "Remove image";
    removeBtn.addEventListener("click", function () {
      var editor = editorHandle();
      if (editor) editor.removeFigure(index);
      render();
    });
    fields.appendChild(removeBtn);

    return row;
  }

  function render() {
    var editor = editorHandle();
    var viewModels = buildFigureRowViewModels(editor ? editor.listFigures() : []);
    while (list.firstChild) list.removeChild(list.firstChild);
    if (!viewModels.length) {
      var empty = document.createElement("p");
      empty.className = "afig-caption-empty";
      empty.textContent =
        "No pictures in this text yet — use Picture on the toolbar to add one.";
      list.appendChild(empty);
      return;
    }
    viewModels.forEach(function (viewModel) {
      list.appendChild(buildRow(viewModel));
    });
  }

  var editor = editorHandle();
  if (editor && typeof editor.addChangeListener === "function") {
    var scheduleRescan = createDebouncer(render, RESCAN_DEBOUNCE_MS);
    editor.addChangeListener(scheduleRescan);
  }
  render();

  return { rescan: render };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminFigureCaptions;
}
