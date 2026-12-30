// Footnotes panel for the body editors: essay, response, historiography, blog
// and evidence pages.
// Shaped like admin-mla-sources.js (SR-8): a window.Admin* namespace, DOM built
// with element factories (JS-6), one delegated click listener on the list.
//
// Footnotes are atomic nodes in the rich-text document, so this panel is only a
// view of them: it lists them in document order (that order is the public
// numbering, so it updates itself when notes move), inserts at the cursor,
// and edits or removes through the editor handle.
// A footnote can also be a shared note (api/routes/footnote-notes.js): the panel
// shares an ordinary footnote, inserts a saved note, and edits a shared note
// everywhere it is used. Calls to the API go through AdminHttp (JS-5).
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
var NOTES_URL = "/api/footnote-notes";
var PUBLIC_PAGE_HEADER = "X-Public-Page";
var PICKER_LABEL_LENGTH = 80;

var FOOTNOTE_HINT_TEXT =
  "Plain text. Put the cursor where the footnote belongs, write it below " +
  "and choose Insert footnote. Numbering follows the order of the notes " +
  "in the text and updates itself; edit or remove a note here or by " +
  "clicking its marker in the text.";

var SHARED_EDIT_CONFIRM =
  "This changes every record that uses this shared note, including records " +
  "that are not open here. Continue?";

/**
 * Mount the footnotes panel.
 *
 * @param {Element} container - Element to append the panel into.
 * @param {{editor: object|function(): object}} opts - rich-text editor
 *   handle, or a function returning it.
 * @returns {{ getFootnotes: function(): Array<{content: string}>,
 *   rescan: function }|null}
 *   `getFootnotes()` returns the document's footnotes in order. Returns null
 *   when the container or the editor is missing.
 */
AdminFootnotesPanel.mount = function (container, opts) {
  if (!container || typeof container.appendChild !== "function") {
    console.warn("AdminFootnotesPanel.mount: container is required.");
    return null;
  }
  if (!opts || !opts.editor) {
    console.warn("AdminFootnotesPanel.mount: opts.editor is required.");
    return null;
  }

  // Looked up on each use: a page can fill bodyEditor after it mounts the panel.
  function editorHandle() {
    var editor = typeof opts.editor === "function" ? opts.editor() : opts.editor;
    return editor && !editor.error ? editor : null;
  }

  var root = document.createElement("div");
  root.className = "afn-panel";

  var hint = document.createElement("span");
  hint.className = "admin-form-hint afn-panel__hint";
  hint.textContent = FOOTNOTE_HINT_TEXT;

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

  var sharedRow = document.createElement("div");
  sharedRow.className = "afn-panel__shared";

  var sharedSelect = document.createElement("select");
  sharedSelect.className = "admin-select afn-panel__shared-select";
  sharedSelect.setAttribute("aria-label", "Shared note to insert");

  var insertSharedBtn = document.createElement("button");
  insertSharedBtn.type = "button";
  insertSharedBtn.className = "admin-btn admin-btn--ghost admin-btn--sm afn-panel__add";
  insertSharedBtn.textContent = "Insert shared note at cursor";

  sharedRow.appendChild(sharedSelect);
  sharedRow.appendChild(insertSharedBtn);

  var status = document.createElement("span");
  status.className = "admin-form-hint afn-panel__status";
  status.setAttribute("role", "alert");

  root.appendChild(hint);
  root.appendChild(listEl);
  root.appendChild(newField);
  root.appendChild(insertBtn);
  root.appendChild(sharedRow);
  root.appendChild(status);
  container.appendChild(root);

  var fields = [];
  var sharedNotes = [];

  function setStatus(message) {
    status.textContent = message;
  }

  function sharedNoteById(noteId) {
    return sharedNotes.find(function (note) { return note.id === noteId; }) || null;
  }

  function pickerLabel(note) {
    var text = note.text.length > PICKER_LABEL_LENGTH
      ? note.text.slice(0, PICKER_LABEL_LENGTH) + "…"
      : note.text;
    return "#" + note.id + " " + text;
  }

  function renderPicker() {
    sharedSelect.textContent = "";
    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = sharedNotes.length ? "Choose a shared note" : "No shared notes";
    sharedSelect.appendChild(placeholder);
    sharedNotes.forEach(function (note) {
      var option = document.createElement("option");
      option.value = String(note.id);
      option.textContent = pickerLabel(note);
      sharedSelect.appendChild(option);
    });
    sharedSelect.disabled = !sharedNotes.length;
    insertSharedBtn.disabled = !sharedNotes.length;
  }

  // The shared notes list is optional: a failure here leaves ordinary footnotes working.
  async function loadSharedNotes() {
    try {
      const res = await window.AdminHttp.request(NOTES_URL);
      if (!res.ok) throw new Error("Shared notes request failed with status " + res.status);
      const notes = await res.json();
      sharedNotes = Array.isArray(notes) ? notes : [];
    } catch (err) {
      console.warn("AdminFootnotesPanel: shared notes could not be loaded.", err);
      sharedNotes = [];
      setStatus("Shared notes could not be loaded. Ordinary footnotes still work.");
    }
    renderPicker();
    render();
  }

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
      marker.textContent = "Footnote " + (i + 1) + (note.noteId ? " · Shared note" : "");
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
      actions.appendChild(actionButton("Save", "save", i));
      if (note.noteId) {
        actions.appendChild(actionButton("Edit everywhere", "edit-shared", i));
      } else {
        actions.appendChild(actionButton("Share", "share", i));
      }
      actions.appendChild(actionButton("Remove", "remove", i));
      li.appendChild(actions);

      listEl.appendChild(li);
    });
    insertBtn.disabled = notes.length >= MAX_COUNT;
  }

  function actionButton(label, action, index) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "admin-btn admin-btn--ghost admin-btn--sm";
    btn.textContent = label;
    btn.dataset.action = action;
    btn.dataset.index = String(index);
    return btn;
  }

  function saveFootnote(editor, index) {
    var before = editor.listFootnotes()[index];
    var newText = fields[index].value.trim();
    if (!editor.updateFootnote(index, fields[index].value)) {
      setStatus("Write the footnote text before saving.");
      return;
    }
    if (before && before.noteId && newText !== before.text) {
      setStatus("Footnote " + (index + 1) + " now has its own text and is no longer shared.");
    } else {
      setStatus("Footnote " + (index + 1) + " saved.");
    }
  }

  async function shareFootnote(editor, index) {
    var note = editor.listFootnotes()[index];
    if (!note) return;
    try {
      const res = await window.AdminHttp.postJson(NOTES_URL, { text: note.text });
      if (!res.ok) throw new Error("Share request failed with status " + res.status);
      const body = await res.json();
      if (!sharedNoteById(body.note.id)) sharedNotes.push(body.note);
      if (!editor.linkFootnote(index, body.note.id, note.text)) {
        setStatus("The footnote changed while it was being shared. Share it again.");
        renderPicker();
        render();
        return;
      }
      setStatus("Footnote " + (index + 1) + " is now a shared note. " +
        body.recordsChanged + " record(s) changed.");
    } catch (err) {
      console.warn("AdminFootnotesPanel: share failed.", err);
      setStatus("The footnote could not be shared. It is still an ordinary footnote.");
    }
    renderPicker();
    render();
  }

  async function editEverywhere(editor, index) {
    var note = editor.listFootnotes()[index];
    var text = fields[index].value.trim();
    if (!note || !note.noteId) return;
    if (!text) {
      setStatus("Write the footnote text before saving.");
      return;
    }
    if (!window.confirm(SHARED_EDIT_CONFIRM)) return;
    try {
      const res = await window.AdminHttp.request(NOTES_URL + "/" + note.noteId, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text }),
      });
      if (!res.ok) throw new Error("Shared note update failed with status " + res.status);
      const body = await res.json();
      const shared = sharedNoteById(note.noteId);
      if (shared) shared.text = body.note.text;
      const here = editor.setSharedFootnoteText(note.noteId, body.note.text);
      const pageFailed = res.headers?.get(PUBLIC_PAGE_HEADER) === "failed";
      setStatus("Shared note updated in " + body.recordsChanged + " record(s); " +
        here + " footnote(s) here changed." +
        (pageFailed ? " Some public pages could not be rebuilt; they update at the next deploy." : ""));
    } catch (err) {
      console.warn("AdminFootnotesPanel: shared note update failed.", err);
      setStatus("The shared note could not be updated. Nothing changed.");
    }
    renderPicker();
    render();
  }

  listEl.addEventListener("click", function (event) {
    var target = event.target;
    var action = target && target.dataset && target.dataset.action;
    if (!action) return;
    var editor = editorHandle();
    if (!editor) {
      setStatus("Open this record in the editor to change footnotes.");
      return;
    }
    var index = Number(target.dataset.index);
    if (action === "save") {
      saveFootnote(editor, index);
    } else if (action === "share") {
      shareFootnote(editor, index);
      return;
    } else if (action === "edit-shared") {
      editEverywhere(editor, index);
      return;
    } else if (action === "remove") {
      editor.removeFootnote(index);
      setStatus("Footnote removed; the rest have renumbered.");
    }
    render();
  });

  insertBtn.addEventListener("click", function () {
    var editor = editorHandle();
    if (!editor) {
      setStatus("Open this record in the editor to insert a footnote.");
      return;
    }
    if (!newField.value.trim()) {
      setStatus("Write the footnote text first.");
      newField.focus();
      return;
    }
    if (editor.insertFootnote(newField.value)) {
      newField.value = "";
      setStatus("Footnote inserted at the cursor.");
      render();
    } else {
      setStatus("The footnote could not be inserted.");
    }
  });

  insertSharedBtn.addEventListener("click", function () {
    var editor = editorHandle();
    if (!editor) {
      setStatus("Open this record in the editor to insert a footnote.");
      return;
    }
    var note = sharedNoteById(Number(sharedSelect.value));
    if (!note) {
      setStatus("Choose a shared note first.");
      return;
    }
    if (editor.insertFootnote(note.text, note.id)) {
      setStatus("Shared note inserted at the cursor.");
      render();
    } else {
      setStatus("The footnote could not be inserted.");
    }
  });

  var editor = editorHandle();
  if (editor && typeof editor.addChangeListener === "function") {
    editor.addChangeListener(function () { render(); });
  }
  render();
  renderPicker();
  loadSharedNotes();

  return {
    getFootnotes: function () {
      var current = editorHandle();
      return current
        ? current.listFootnotes().map(function (note) { return { content: note.text }; })
        : [];
    },
    rescan: render,
  };
};

/**
 * Mount the panel inside a titled sidebar card, like AdminEditorUtils.mountMlaPanel
 * does for the bibliography.
 *
 * @param {Element} sidebarEl - The editor sidebar to append the card to.
 * @param {{editor: object|function(): object}} opts
 * @returns {{ getFootnotes: function(): Array<{content: string}> }|null}
 */
AdminFootnotesPanel.mountCard = function (sidebarEl, opts) {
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
  return AdminFootnotesPanel.mount(card, opts);
};
