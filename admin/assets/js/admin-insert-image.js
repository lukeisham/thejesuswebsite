// "Insert Image" button for the content textareas of the record editors:
// upload, ask for a caption, insert a [figure] shortcode at the cursor.
//
// Load admin.js (Admin.uploadImage) and admin-figure-shortcodes.js (the
// shortcode writer) before this script.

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

// For node --test. The browser has no `module`.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { insertAtCursor: insertAtCursor };
}
