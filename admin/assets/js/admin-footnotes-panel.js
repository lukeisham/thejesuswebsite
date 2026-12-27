// Footnotes panel for the body editors: essay, response, historiography, blog
// and evidence pages.
// Shaped like admin-mla-sources.js (SR-8): a window.Admin* namespace, DOM built
// with element factories (JS-6), one delegated click listener on the list.
//
// With a rich-text editor handle, footnotes are atomic nodes in the document:
// the panel lists them in document order (that order is the public
// numbering, so it updates itself when notes move), inserts at the cursor,
// and edits or removes through the editor handle. Without an editor handle
// it shows a plain list, where
// a body marker [fn:N] points to the footnote at list position N.
// The essay, response and historiography edit pages also send getFootnotes()
// as the `footnotes` key of the save payload, which the API stores in its
// footnote tables. Blog and evidence records have no such table.
// MAX_COUNT and MAX_LENGTH must equal FOOTNOTE_MAX_COUNT and
// FOOTNOTE_MAX_LENGTH in api/lib/journal-field-validation.js;
// api/tests/guide-essay-records.test.js checks this.

window.AdminFootnotesPanel = {};

var AdminFootnotesPanel = window.AdminFootnotesPanel;

var MAX_COUNT = 100;
var MAX_LENGTH = 1000;

var FOOTNOTE_HINT_TEXT =
  "Plain text. In the article, write [fn:1] where footnote 1 belongs. " +
  "Numbers follow the order of this list, so after you move or remove a " +
  "footnote, update the [fn:N] markers in the text. Empty footnotes are not saved.";

var EDITOR_HINT_TEXT =
  "Plain text. Put the cursor where the footnote belongs, write it below " +
  "and choose Insert footnote. Numbering follows the order of the notes " +
  "in the text and updates itself; edit or remove a note here or by " +
  "clicking its marker in the text.";

/**
 * Mount the footnotes panel.
 *
 * @param {Element} container - Element to append the panel into.
 * @param {Array<{content: string}>} [footnotes] - Saved footnotes, in list
 *   order (list mode only; with an editor the document is the source).
 * @param {{editor?: object|function(): object}} [opts] - rich-text editor
 *   handle, or a function returning it.
 * @returns {{ getFootnotes: function(): Array<{content: string}>,
 *   rescan: function }|null}
 *   `getFootnotes()` returns the non-blank footnotes in order. Returns null
 *   when the container is missing.
 */
AdminFootnotesPanel.mount = function (container, footnotes, opts) {
  opts = opts || {};
  if (!container || typeof container.appendChild !== "function") {
    console.warn("AdminFootnotesPanel.mount: container is required.");
    return null;
  }

  function editorHandle() {
    var editor = typeof opts.editor === "function" ? opts.editor() : opts.editor;
    return editor && !editor.error ? editor : null;
  }

  if (opts.editor) return mountEditorPanel(container, editorHandle);

  var fields = []; // one textarea per row, in list order

  var root = document.createElement("div");
  root.className = "afn-panel";

  var hint = document.createElement("span");
  hint.className = "admin-form-hint afn-panel__hint";
  hint.textContent = FOOTNOTE_HINT_TEXT;

  var listEl = document.createElement("ol");
  listEl.className = "afn-panel__list";

  var addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className =
    "admin-btn admin-btn--ghost admin-btn--sm afn-panel__add";
  addBtn.textContent = "+ Add footnote";

  root.appendChild(hint);
  root.appendChild(listEl);
  root.appendChild(addBtn);
  container.appendChild(root);

  function currentTexts() {
    return fields.map(function (field) {
      return field.value;
    });
  }

  function buildButton(label, action, index, disabled) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "admin-btn admin-btn--ghost admin-btn--sm";
    btn.textContent = label;
    btn.dataset.action = action;
    btn.dataset.index = String(index);
    btn.disabled = disabled;
    return btn;
  }

  function render(texts) {
    listEl.textContent = "";
    fields = [];

    texts.forEach(function (text, i) {
      var li = document.createElement("li");
      li.className = "afn-panel__item";

      var marker = document.createElement("div");
      marker.className = "afn-panel__marker";
      marker.textContent = "[fn:" + (i + 1) + "]";
      li.appendChild(marker);

      var field = document.createElement("textarea");
      field.className = "admin-textarea afn-panel__field";
      field.rows = 2;
      field.maxLength = MAX_LENGTH;
      field.spellcheck = true;
      field.value = text;
      field.setAttribute("aria-label", "Footnote " + (i + 1));
      li.appendChild(field);
      fields.push(field);

      var actions = document.createElement("div");
      actions.className = "afn-panel__actions";
      actions.appendChild(buildButton("Up", "up", i, i === 0));
      actions.appendChild(
        buildButton("Down", "down", i, i === texts.length - 1),
      );
      actions.appendChild(buildButton("Remove", "remove", i, false));
      li.appendChild(actions);

      listEl.appendChild(li);
    });

    addBtn.disabled = texts.length >= MAX_COUNT;
  }

  // One listener on the list (JS-6): buttons carry their action and row index.
  listEl.addEventListener("click", function (event) {
    var target = event.target;
    var action = target && target.dataset && target.dataset.action;
    if (!action) return;

    var index = Number(target.dataset.index);
    var texts = currentTexts();
    if (action === "remove") {
      texts.splice(index, 1);
    } else if (action === "up" && index > 0) {
      texts.splice(index - 1, 0, texts.splice(index, 1)[0]);
    } else if (action === "down" && index < texts.length - 1) {
      texts.splice(index + 1, 0, texts.splice(index, 1)[0]);
    }
    render(texts);
  });

  addBtn.addEventListener("click", function () {
    var texts = currentTexts();
    if (texts.length >= MAX_COUNT) return;
    texts.push("");
    render(texts);
    fields[fields.length - 1].focus();
  });

  render(
    (footnotes || []).map(function (footnote) {
      return footnote.content;
    }),
  );

  return {
    getFootnotes: function () {
      return currentTexts()
        .map(function (text) {
          return text.trim();
        })
        .filter(Boolean)
        .map(function (text) {
          return { content: text };
        });
    },
    rescan: function () {},
  };
};

// Editor mode: the document holds the notes; this panel is a view of them.
function mountEditorPanel(container, editorHandle) {
  var root = document.createElement("div");
  root.className = "afn-panel";

  var hint = document.createElement("span");
  hint.className = "admin-form-hint afn-panel__hint";
  hint.textContent = EDITOR_HINT_TEXT;

  var listEl = document.createElement("ol");
  listEl.className = "afn-panel__list";

  var newField = document.createElement("textarea");
  newField.className = "admin-textarea afn-panel__field";
  newField.rows = 2;
  newField.maxLength = MAX_LENGTH;
  newField.spellcheck = true;
  newField.setAttribute("lang", "en-AU");
  newField.setAttribute("aria-label", "New footnote text");
  newField.placeholder = "New footnote text";

  var insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className = "admin-btn admin-btn--ghost admin-btn--sm afn-panel__add";
  insertBtn.textContent = "Insert footnote at cursor";

  var status = document.createElement("span");
  status.className = "admin-form-hint afn-panel__status";
  status.setAttribute("role", "alert");

  root.appendChild(hint);
  root.appendChild(listEl);
  root.appendChild(newField);
  root.appendChild(insertBtn);
  root.appendChild(status);
  container.appendChild(root);

  var fields = [];

  function render() {
    var editor = editorHandle();
    var notes = editor ? editor.listFootnotes() : [];
    listEl.textContent = "";
    fields = [];
    if (!notes.length) {
      var empty = document.createElement("li");
      empty.className = "afn-panel__empty";
      empty.textContent = "No footnotes yet.";
      listEl.appendChild(empty);
    }
    notes.forEach(function (note, i) {
      var li = document.createElement("li");
      li.className = "afn-panel__item";

      var marker = document.createElement("div");
      marker.className = "afn-panel__marker";
      marker.textContent = "Footnote " + (i + 1);
      li.appendChild(marker);

      var field = document.createElement("textarea");
      field.className = "admin-textarea afn-panel__field";
      field.rows = 2;
      field.maxLength = MAX_LENGTH;
      field.spellcheck = true;
      field.setAttribute("lang", "en-AU");
      field.value = note.text;
      field.setAttribute("aria-label", "Footnote " + (i + 1));
      li.appendChild(field);
      fields.push(field);

      var actions = document.createElement("div");
      actions.className = "afn-panel__actions";
      var saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
      saveBtn.textContent = "Save";
      saveBtn.dataset.action = "save";
      saveBtn.dataset.index = String(i);
      actions.appendChild(saveBtn);
      var removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
      removeBtn.textContent = "Remove";
      removeBtn.dataset.action = "remove";
      removeBtn.dataset.index = String(i);
      actions.appendChild(removeBtn);
      li.appendChild(actions);

      listEl.appendChild(li);
    });
    insertBtn.disabled = notes.length >= MAX_COUNT;
  }

  listEl.addEventListener("click", function (event) {
    var target = event.target;
    var action = target && target.dataset && target.dataset.action;
    if (!action) return;
    var editor = editorHandle();
    if (!editor) {
      status.textContent = "Open this record in the editor to change footnotes.";
      return;
    }
    var index = Number(target.dataset.index);
    if (action === "save") {
      if (editor.updateFootnote(index, fields[index].value)) {
        status.textContent = "Footnote " + (index + 1) + " saved.";
      } else {
        status.textContent = "Write the footnote text before saving.";
      }
    } else if (action === "remove") {
      editor.removeFootnote(index);
      status.textContent = "Footnote removed; the rest have renumbered.";
    }
    render();
  });

  insertBtn.addEventListener("click", function () {
    var editor = editorHandle();
    if (!editor) {
      status.textContent = "Open this record in the editor to insert a footnote.";
      return;
    }
    if (!newField.value.trim()) {
      status.textContent = "Write the footnote text first.";
      newField.focus();
      return;
    }
    if (editor.insertFootnote(newField.value)) {
      newField.value = "";
      status.textContent = "Footnote inserted at the cursor.";
      render();
    } else {
      status.textContent = "The footnote could not be inserted.";
    }
  });

  var editor = editorHandle();
  if (editor && typeof editor.addChangeListener === "function") {
    editor.addChangeListener(function () { render(); });
  }
  render();

  return {
    getFootnotes: function () {
      var current = editorHandle();
      return current
        ? current.listFootnotes().map(function (note) { return { content: note.text }; })
        : [];
    },
    rescan: render,
  };
}

/**
 * Mount the panel inside a titled sidebar card, like AdminEditorUtils.mountMlaPanel
 * does for the bibliography.
 *
 * @param {Element} sidebarEl - The editor sidebar to append the card to.
 * @param {Array<{content: string}>} [footnotes] - Saved footnotes, in list order.
 * @param {{editor?: object|function(): object}} [opts]
 * @returns {{ getFootnotes: function(): Array<{content: string}> }|null}
 */
AdminFootnotesPanel.mountCard = function (sidebarEl, footnotes, opts) {
  if (!sidebarEl || typeof sidebarEl.appendChild !== "function") {
    console.warn("AdminFootnotesPanel.mountCard: sidebarEl is required.");
    return null;
  }

  var card = document.createElement("div");
  card.className = "admin-form-card afn-card";

  var title = document.createElement("div");
  title.className = "admin-form-card__title";
  title.textContent = "Footnotes";
  card.appendChild(title);

  sidebarEl.appendChild(card);
  return AdminFootnotesPanel.mount(card, footnotes, opts);
};
