// "Insert Image" for the record editors. With a rich-text editor handle it
// resolves the picture picker result and inserts a figure node at the
// restored editor cursor; cancelling leaves no half-inserted node, and a
// failed upload or insert is a visible error, never a silent no-op. The
// older textarea wiring inserts a [figure] shortcode for pages not yet on
// the editor.
//
// Load admin.js (Admin.uploadImage) before this script, plus
// admin-figure-shortcodes.js for the textarea wiring and
// admin-rich-text-editor.js for the figure-node wiring.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminInsertImage = {};

var AdminInsertImage = globalScope.AdminInsertImage;

/**
 * Insert text at a cursor position, replacing any selection.
 *
 * @param {string} text          current textarea value
 * @param {string} insertion     text to insert
 * @param {number} selectionStart cursor start
 * @param {number} selectionEnd   cursor end
 * @returns {{ text: string, cursorPos: number }}
 */
function insertAtCursor(text, insertion, selectionStart, selectionEnd) {
  var before = text.slice(0, selectionStart);
  var after = text.slice(selectionEnd);
  var newText = before + insertion + after;
  var cursorPos = (before + insertion).length;
  return { text: newText, cursorPos: cursorPos };
}

/**
 * Wire an "Insert Image" button to a textarea.
 *
 * @param {string} buttonSelector    CSS selector for the trigger button
 * @param {string} textareaSelector  CSS selector for the target textarea
 */
AdminInsertImage.wire = function (buttonSelector, textareaSelector) {
  var btn = document.querySelector(buttonSelector);
  var textarea = document.querySelector(textareaSelector);

  if (!btn || !textarea) return;

  var fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/jpeg,image/png,image/gif,image/webp";
  fileInput.style.display = "none";
  document.body.appendChild(fileInput);

  var promptEl = document.createElement("div");
  promptEl.className = "aimg-insert-prompt";
  promptEl.hidden = true;
  promptEl.setAttribute("role", "dialog");
  promptEl.setAttribute("aria-label", "Image caption");

  var promptLabel = document.createElement("label");
  promptLabel.className = "admin-form-group__label";
  promptLabel.setAttribute("for", "aimg-insert-caption");
  promptLabel.textContent = "Caption (optional)";

  var captionInput = document.createElement("input");
  captionInput.type = "text";
  captionInput.className = "admin-input";
  captionInput.spellcheck = true;
  captionInput.id = "aimg-insert-caption";
  captionInput.placeholder = "e.g. The earliest known manuscript fragment";

  var promptActions = document.createElement("div");
  promptActions.className = "aimg-insert-prompt__actions";

  var insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className = "admin-btn admin-btn--primary admin-btn--sm";
  insertBtn.textContent = "Insert";

  var cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
  cancelBtn.textContent = "Cancel";

  promptActions.appendChild(insertBtn);
  promptActions.appendChild(cancelBtn);

  promptEl.appendChild(promptLabel);
  promptEl.appendChild(captionInput);
  promptEl.appendChild(promptActions);

  btn.parentNode.insertBefore(promptEl, btn.nextSibling);

  var pendingUpload = null;

  function resetPrompt() {
    captionInput.value = "";
    promptEl.hidden = true;
    pendingUpload = null;
    fileInput.value = "";
  }

  btn.addEventListener("click", function () {
    fileInput.click();
  });

  fileInput.addEventListener("change", async function () {
    var file = fileInput.files && fileInput.files[0];
    if (!file) return;

    btn.disabled = true;
    btn.textContent = "Uploading…";

    try {
      pendingUpload = await Admin.uploadImage(file);
      promptEl.hidden = false;
      captionInput.focus();
    } catch (err) {
      var msg = "Upload failed: " + (err.message || "Unknown error");
      if (typeof showToast === "function") {
        showToast(msg, "error");
      } else {
        alert(msg);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = "Insert Image";
      fileInput.value = "";
    }
  });

  insertBtn.addEventListener("click", function () {
    if (!pendingUpload) return;

    var shortcode = AdminFigureShortcodes.buildFigureShortcode({
      src: pendingUpload.image_path,
      caption: captionInput.value.trim(),
      width: pendingUpload.width,
      height: pendingUpload.height,
    });

    var result = insertAtCursor(
      textarea.value,
      shortcode,
      textarea.selectionStart,
      textarea.selectionEnd,
    );

    textarea.value = result.text;
    textarea.focus();
    textarea.setSelectionRange(result.cursorPos, result.cursorPos);

    // Slug, validation and caption-panel handlers listen for this.
    textarea.dispatchEvent(new Event("input", { bubbles: true }));

    resetPrompt();
  });

  cancelBtn.addEventListener("click", function () {
    resetPrompt();
  });

  captionInput.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      resetPrompt();
    }
    if (e.key === "Enter") {
      e.preventDefault();
      insertBtn.click();
    }
  });
};

/**
 * The figure block for a picker result: {picture, caption, alt, credit,
 * align, size} for a body insert, or a bare picture reference. A cancelled
 * picker resolves null and gives null here, so nothing is inserted.
 *
 * @param {object|null} result
 * @returns {object|null} figure block
 */
function figureFromPickerResult(result) {
  if (!result) return null;
  var picture = result.picture || result;
  var overrides = {};
  ["caption", "alt", "credit", "align", "size"].forEach(function (key) {
    if (result[key] !== undefined) overrides[key] = result[key];
  });
  return AdminRichTextEditor.figureFromUpload(picture, overrides);
}

AdminInsertImage.figureFromPickerResult = figureFromPickerResult;

/**
 * Wire an "Insert Image" button to a rich-text editor. The picker, when the
 * page provides one, resolves the picture contract result (null on cancel);
 * otherwise the button uploads a chosen file through Admin.uploadImage and
 * asks for caption, alt text, credit and alignment before inserting.
 *
 * @param {string} buttonSelector  CSS selector for the trigger button
 * @param {object|function(): object} editorOrFn  editor handle, or a
 *   function returning it
 * @param {{pickPicture?: function(): Promise<object|null>,
 *   uploadImage?: function(object): Promise<object>}} [opts]
 * @returns {boolean} wired
 */
AdminInsertImage.wireRichText = function (buttonSelector, editorOrFn, opts) {
  opts = opts || {};
  var btn = document.querySelector(buttonSelector);
  if (!btn) {
    console.warn("AdminInsertImage.wireRichText: no button matches " + buttonSelector);
    return false;
  }

  function editorHandle() {
    var editor = typeof editorOrFn === "function" ? editorOrFn() : editorOrFn;
    return editor && !editor.error ? editor : null;
  }

  var statusEl = document.createElement("div");
  statusEl.className = "aimg-insert-status";
  statusEl.setAttribute("role", "alert");
  statusEl.hidden = true;
  btn.parentNode.insertBefore(statusEl, btn.nextSibling);

  function showError(message) {
    statusEl.textContent = message;
    statusEl.hidden = false;
    if (typeof showToast === "function") showToast(message, "error");
  }

  function clearError() {
    statusEl.textContent = "";
    statusEl.hidden = true;
  }

  function insertResult(result) {
    var figure = figureFromPickerResult(result);
    if (!figure) return; // cancelled: no half-inserted node
    var editor = editorHandle();
    if (!editor) {
      showError("The picture could not be inserted: the editor is not available.");
      return;
    }
    if (!editor.insertFigure(figure)) {
      showError("The picture could not be inserted.");
      return;
    }
    clearError();
  }

  if (opts.pickPicture) {
    btn.addEventListener("click", async function () {
      clearError();
      var editor = editorHandle();
      if (editor && typeof editor.saveSelection === "function") editor.saveSelection();
      try {
        insertResult(await opts.pickPicture());
      } catch (err) {
        showError("Insert Image failed: " + (err.message || "unknown error"));
      }
    });
    return true;
  }

  var fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/jpeg,image/png,image/gif,image/webp";
  fileInput.style.display = "none";
  document.body.appendChild(fileInput);

  var promptEl = document.createElement("div");
  promptEl.className = "aimg-insert-prompt";
  promptEl.hidden = true;
  promptEl.setAttribute("role", "dialog");
  promptEl.setAttribute("aria-label", "Picture details");

  function promptField(labelText, id, spellcheck) {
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
    promptEl.appendChild(label);
    promptEl.appendChild(input);
    return input;
  }

  var captionInput = promptField("Caption (optional)", "aimg-rich-caption", true);
  var altInput = promptField("Alt text", "aimg-rich-alt", true);
  var creditInput = promptField("Credit (optional)", "aimg-rich-credit", false);

  var alignLabel = document.createElement("label");
  alignLabel.className = "admin-form-group__label";
  alignLabel.setAttribute("for", "aimg-rich-align");
  alignLabel.textContent = "Alignment";
  var alignSelect = document.createElement("select");
  alignSelect.className = "admin-input";
  alignSelect.id = "aimg-rich-align";
  [
    { value: "", label: "None (in the text flow)" },
    { value: "left", label: "Left" },
    { value: "right", label: "Right" },
  ].forEach(function (opt) {
    var optionEl = document.createElement("option");
    optionEl.value = opt.value;
    optionEl.textContent = opt.label;
    alignSelect.appendChild(optionEl);
  });
  promptEl.appendChild(alignLabel);
  promptEl.appendChild(alignSelect);

  var promptActions = document.createElement("div");
  promptActions.className = "aimg-insert-prompt__actions";
  var insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className = "admin-btn admin-btn--primary admin-btn--sm";
  insertBtn.textContent = "Insert";
  var cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
  cancelBtn.textContent = "Cancel";
  promptActions.appendChild(insertBtn);
  promptActions.appendChild(cancelBtn);
  promptEl.appendChild(promptActions);
  btn.parentNode.insertBefore(promptEl, statusEl.nextSibling);

  var pendingUpload = null;

  function resetPrompt() {
    captionInput.value = "";
    altInput.value = "";
    creditInput.value = "";
    alignSelect.value = "";
    promptEl.hidden = true;
    pendingUpload = null;
    fileInput.value = "";
  }

  btn.addEventListener("click", function () {
    clearError();
    var editor = editorHandle();
    if (editor && typeof editor.saveSelection === "function") editor.saveSelection();
    fileInput.click();
  });

  fileInput.addEventListener("change", async function () {
    var file = fileInput.files && fileInput.files[0];
    if (!file) return;
    btn.disabled = true;
    btn.textContent = "Uploading…";
    try {
      var upload = opts.uploadImage ||
        (typeof Admin !== "undefined" ? Admin.uploadImage : null);
      if (!upload) throw new Error("Picture upload is not available on this page.");
      pendingUpload = await upload(file);
      promptEl.hidden = false;
      captionInput.focus();
    } catch (err) {
      showError("Upload failed: " + (err.message || "unknown error"));
      resetPrompt();
    } finally {
      btn.disabled = false;
      btn.textContent = "Insert Image";
      fileInput.value = "";
    }
  });

  insertBtn.addEventListener("click", function () {
    if (!pendingUpload) return;
    insertResult({
      picture: pendingUpload,
      caption: captionInput.value.trim(),
      alt: altInput.value.trim(),
      credit: creditInput.value.trim(),
      align: alignSelect.value || null,
    });
    resetPrompt();
  });

  cancelBtn.addEventListener("click", resetPrompt);

  return true;
};

// For node --test. The browser has no `module`.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    insertAtCursor: insertAtCursor,
    figureFromPickerResult: figureFromPickerResult,
  };
}
