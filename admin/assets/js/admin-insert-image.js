// "Insert Image" for the record editors: choose a picture from the library
// or upload one through the one pipeline, then one placement step (caption,
// alt text, credit, alignment) prefilled from the registry row. The flow
// resolves {picture, caption, alt, credit, align, size} or null on cancel
// and never splices nodes itself: the wiring inserts a figure node at
// the restored editor cursor. Cancelling after an upload
// leaves a registered, unused picture the grid can see.
//
// A missing library script disables the button with a visible reason, and
// every click shows a busy state that clears on cancel, selection or error:
// a working click and a dead one must never look the same.
//
// Load order: admin-http.js, admin.js, admin-picture-library.js, then this
// script, plus admin-rich-text-editor.js for the figure-node wiring.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminInsertImage = {};

var AdminInsertImage = globalScope.AdminInsertImage;

function insertLibrary(opts) {
  if (opts && (opts.choosePicture || opts.uploadPicture || opts.pickPicture)) {
    return opts;
  }
  var lib = globalScope.AdminPictureLibrary;
  return lib && typeof lib.choose === "function" ? lib : null;
}

function showToastError(message) {
  if (typeof globalScope.showToast === "function") {
    globalScope.showToast(message, "error");
    return true;
  }
  return false;
}

/**
 * The placement result for a chosen picture and the placement fields. Text
 * left as prefilled is copied into the result: the public renderer
 * (rich-text.js) reads only the figure and never the
 * registry, so a value left out here never shows. A cleared field resolves
 * "" (explicitly blank); null means neither side has any text.
 *
 * @param {object} picture  contract picture reference
 * @param {{caption?: string, alt?: string, credit?: string,
 *   align?: string|null}} fields
 * @returns {{picture: object, caption: string|null, alt: string|null,
 *   credit: string|null, align: string|null, size: string|null}}
 */
function placementResult(picture, fields) {
  fields = fields || {};
  function snapshot(key) {
    var value = fields[key] === undefined ? "" : String(fields[key]).trim();
    var registry = picture[key] === null || picture[key] === undefined
      ? ""
      : String(picture[key]).trim();
    if (value) return value;
    return registry ? "" : null;
  }
  return {
    picture: picture,
    caption: snapshot("caption"),
    alt: picture.is_decorative ? "" : snapshot("alt"),
    credit: snapshot("credit"),
    align: fields.align === "left" || fields.align === "right" ? fields.align : null,
    size:
      picture.width && picture.height
        ? picture.width + "x" + picture.height
        : null,
  };
}

AdminInsertImage.placementResult = placementResult;

/**
 * Why a placement cannot be inserted yet, or null. Alt text is required
 * unless the picture is decorative; publishing is never blocked by this,
 * only this insert.
 *
 * @param {object} picture
 * @param {{alt?: string}} fields
 * @returns {string|null}
 */
function placementProblem(picture, fields) {
  if (picture.is_decorative) return null;
  var alt = fields && fields.alt ? String(fields.alt).trim() : "";
  if (!alt) {
    return "Add alt text for this picture, or mark it decorative in the Pictures library.";
  }
  return null;
}

AdminInsertImage.placementProblem = placementProblem;

/**
 * Choose a picture and place it: library/upload dialog, then the placement
 * dialog. Resolves the placement result, or null on cancel at either step.
 *
 * @param {{choosePicture?: function(): Promise<object|null>,
 *   uploadPicture?: function(object): Promise<object>}} [opts]
 * @returns {Promise<object|null>}
 */
AdminInsertImage.choosePicture = async function (opts) {
  opts = opts || {};
  var lib = insertLibrary(opts);
  if (!lib) {
    throw new Error(
      "Pictures are not available on this page: the picture library script " +
        "is missing. Reload the page.",
    );
  }
  // A pickPicture seam resolves a ready placement result, dialog included.
  if (opts.pickPicture) return opts.pickPicture();
  var choose = opts.choosePicture || lib.choose;
  var picture = await choose({ title: "Insert a picture" });
  if (!picture) return null;
  return placementDialog(picture);
};

function placementDialog(picture) {
  return new Promise(function (resolve) {
    var overlay = document.createElement("div");
    overlay.className = "pictures-dialog-overlay";
    var dialog = document.createElement("div");
    dialog.className = "pictures-dialog aimg-insert-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", "Picture placement");

    var heading = document.createElement("h2");
    heading.className = "pictures-dialog__title";
    heading.textContent = "Place this picture";
    dialog.appendChild(heading);

    var preview = document.createElement("img");
    preview.className = "aimg-insert-dialog__preview";
    preview.src = picture.display_path || picture.image_path;
    preview.alt = "";
    preview.loading = "lazy";
    dialog.appendChild(preview);

    var statusEl = document.createElement("p");
    statusEl.className = "pictures-dialog__status";
    statusEl.setAttribute("role", "alert");
    dialog.appendChild(statusEl);

    function field(labelText, id, value, spellcheck) {
      var group = document.createElement("div");
      group.className = "admin-form-group";
      var label = document.createElement("label");
      label.className = "admin-form-group__label";
      label.setAttribute("for", id);
      label.textContent = labelText;
      var input = document.createElement("input");
      input.type = "text";
      input.className = "admin-input";
      input.id = id;
      input.spellcheck = spellcheck;
      if (spellcheck) input.setAttribute("lang", "en-AU");
      input.value = value || "";
      group.appendChild(label);
      group.appendChild(input);
      dialog.appendChild(group);
      return input;
    }

    var captionInput = field("Caption (optional)", "aimg-place-caption", picture.caption, true);
    var altInput = field("Alt text", "aimg-place-alt", picture.alt, true);
    altInput.disabled = Boolean(picture.is_decorative);
    if (picture.is_decorative) {
      statusEl.textContent = "This picture is decorative, so it carries no alt text.";
    }
    var creditInput = field("Credit (optional)", "aimg-place-credit", picture.credit, false);

    var alignGroup = document.createElement("div");
    alignGroup.className = "admin-form-group";
    var alignLabel = document.createElement("label");
    alignLabel.className = "admin-form-group__label";
    alignLabel.setAttribute("for", "aimg-place-align");
    alignLabel.textContent = "Alignment";
    var alignSelect = document.createElement("select");
    alignSelect.className = "admin-input";
    alignSelect.id = "aimg-place-align";
    [
      { value: "", label: "None (in the text flow)" },
      { value: "left", label: "Left" },
      { value: "right", label: "Right" },
    ].forEach(function (option) {
      var el = document.createElement("option");
      el.value = option.value;
      el.textContent = option.label;
      alignSelect.appendChild(el);
    });
    alignGroup.appendChild(alignLabel);
    alignGroup.appendChild(alignSelect);
    dialog.appendChild(alignGroup);

    var actions = document.createElement("div");
    actions.className = "pictures-dialog__actions";
    var insertBtn = document.createElement("button");
    insertBtn.type = "button";
    insertBtn.className = "admin-btn admin-btn--primary admin-btn--sm";
    insertBtn.textContent = "Insert";
    var cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
    cancelBtn.textContent = "Cancel";
    actions.appendChild(insertBtn);
    actions.appendChild(cancelBtn);
    dialog.appendChild(actions);

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    var settled = false;
    function finish(result) {
      if (settled) return;
      settled = true;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      resolve(result);
    }

    insertBtn.addEventListener("click", function () {
      var fields = {
        caption: captionInput.value,
        alt: altInput.value,
        credit: creditInput.value,
        align: alignSelect.value || null,
      };
      var problem = placementProblem(picture, fields);
      if (problem) {
        statusEl.textContent = problem;
        if (typeof altInput.focus === "function") altInput.focus();
        return;
      }
      finish(placementResult(picture, fields));
    });
    cancelBtn.addEventListener("click", function () {
      finish(null);
    });
    overlay.addEventListener("click", function (event) {
      if (event && event.target === overlay) finish(null);
    });
    dialog.addEventListener("keydown", function (event) {
      if (event && event.key === "Escape") finish(null);
      if (event && event.key === "Enter" && event.target !== alignSelect) {
        if (event.preventDefault) event.preventDefault();
        insertBtn.click();
      }
    });
    if (typeof captionInput.focus === "function") captionInput.focus();
  });
}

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
  return globalScope.AdminRichTextEditor.figureFromUpload(picture, overrides);
}

AdminInsertImage.figureFromPickerResult = figureFromPickerResult;

function statusBeside(btn) {
  var statusEl = document.createElement("div");
  statusEl.className = "aimg-insert-status";
  statusEl.setAttribute("role", "alert");
  statusEl.hidden = true;
  if (btn.parentNode) btn.parentNode.insertBefore(statusEl, btn.nextSibling);
  return statusEl;
}

function wireButtonFlow(btn, opts, insertResult) {
  var statusEl = statusBeside(btn);
  var idleLabel = btn.textContent || "Insert Image";

  function showError(message) {
    statusEl.textContent = message;
    statusEl.hidden = false;
    showToastError(message);
  }
  function clearError() {
    statusEl.textContent = "";
    statusEl.hidden = true;
  }
  function setBusy(busy) {
    btn.disabled = busy;
    btn.textContent = busy ? "Choosing picture…" : idleLabel;
    btn.setAttribute("aria-busy", busy ? "true" : "false");
  }

  if (!insertLibrary(opts)) {
    var message =
      "Insert Image is not available: the picture library script is " +
      "missing from this page. Reload the page.";
    btn.disabled = true;
    btn.setAttribute("aria-disabled", "true");
    btn.title = message;
    showError(message);
    return false;
  }

  btn.addEventListener("click", async function () {
    clearError();
    if (typeof opts.onBeforeChoose === "function") opts.onBeforeChoose();
    setBusy(true);
    try {
      var result = await AdminInsertImage.choosePicture(opts);
      if (result) insertResult(result, showError, clearError);
    } catch (err) {
      showError("Insert Image failed: " + (err.message || "unknown error"));
    } finally {
      setBusy(false);
    }
  });
  return true;
}

/**
 * Wire an "Insert Image" button to a rich-text editor. The placement flow
 * resolves the picture contract result (null on cancel) and the figure
 * node is inserted at the restored editor cursor.
 *
 * @param {string} buttonSelector  CSS selector for the trigger button
 * @param {object|function(): object} editorOrFn  editor handle, or a
 *   function returning it
 * @param {object} [opts]  choosePicture/uploadPicture seams for tests; a
 *   pickPicture option resolves a ready placement result instead
 * @returns {boolean} wired
 */
AdminInsertImage.wireRichText = function (buttonSelector, editorOrFn, opts) {
  opts = opts || {};
  var btn = document.querySelector(buttonSelector);
  if (!btn) {
    showToastError(
      "Insert Image is not available: no button matches " + buttonSelector + ".",
    );
    return false;
  }

  function editorHandle() {
    var editor = typeof editorOrFn === "function" ? editorOrFn() : editorOrFn;
    return editor && !editor.error ? editor : null;
  }

  var flowOpts = Object.assign({}, opts, {
    onBeforeChoose: function () {
      var editor = editorHandle();
      if (editor && typeof editor.saveSelection === "function") {
        editor.saveSelection();
      }
    },
  });
  return wireButtonFlow(btn, flowOpts, function (result, showError, clearError) {
    var editor = editorHandle();
    if (!editor) {
      showError("The picture could not be inserted: the editor is not available.");
      return;
    }
    var figure = figureFromPickerResult(result);
    if (!figure || !editor.insertFigure(figure)) {
      showError("The picture could not be inserted.");
      return;
    }
    clearError();
  });
};

/**
 * Create and wire an "Insert Image" button immediately after a content
 * field. The button inserts figure nodes into opts.editor. A missing
 * library script leaves a disabled button with the reason beside it,
 * never a normal-looking dead button.
 *
 * @param {string} contentFieldId  id of the field to insert the button after
 * @param {{editor?: object|function(): object}} [opts]
 * @returns {HTMLButtonElement|null} the created button
 */
AdminInsertImage.wireButton = function (contentFieldId, opts) {
  opts = opts || {};
  var contentField = document.getElementById(contentFieldId);
  if (!contentField || !contentField.parentNode) {
    showToastError(
      "Insert Image is not available: the text field #" + contentFieldId +
        " is missing from this page.",
    );
    return null;
  }
  var insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className =
    "admin-btn admin-btn--secondary admin-btn--sm aimg-insert-btn";
  insertBtn.id = "insert-image-btn";
  insertBtn.textContent = "Insert Image";
  contentField.parentNode.insertBefore(insertBtn, contentField.nextSibling);
  AdminInsertImage.wireRichText("#insert-image-btn", opts.editor, opts);
  return insertBtn;
};

/**
 * Insert a picture into a rich-text editor from its toolbar Picture
 * button: the same choose-and-place flow as the Insert Image button, with
 * the editor selection saved first and restored by the insert. Errors are
 * shown as a toast; cancel inserts nothing.
 *
 * @param {object} editor  rich-text editor handle
 * @param {object} [opts]  choosePicture/uploadPicture seams for tests
 * @returns {Promise<boolean>} inserted
 */
AdminInsertImage.insertIntoEditor = async function (editor, opts) {
  opts = opts || {};
  if (!editor || editor.error) {
    showToastError("The picture could not be inserted: the editor is not available.");
    return false;
  }
  if (typeof editor.saveSelection === "function") editor.saveSelection();
  try {
    var result = opts.pickPicture
      ? await opts.pickPicture()
      : await AdminInsertImage.choosePicture(opts);
    if (!result) return false;
    var figure = figureFromPickerResult(result);
    if (!figure || !editor.insertFigure(figure)) {
      showToastError("The picture could not be inserted.");
      return false;
    }
    return true;
  } catch (err) {
    showToastError("Insert Image failed: " + (err.message || "unknown error"));
    return false;
  }
};

// For node --test. The browser has no `module`.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    figureFromPickerResult: figureFromPickerResult,
    placementResult: placementResult,
    placementProblem: placementProblem,
  };
}
