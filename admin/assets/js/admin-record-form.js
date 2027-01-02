/**
 * The record form, shared by the new.html and edit-[id].html pages of
 * admin/witnesses, admin/apologetics, admin/world-events and admin/timeline-data. The page names its
 * mode in data-mode and its kind in data-record-kind on #record-form, and
 * admin-record-kinds.js, loaded first, says what that kind holds. The
 * description is a rich-text document, so footnotes, pictures and citations are
 * written in the editor. Text reaches the DOM through textContent and values,
 * never innerHTML (JS-6).
 */

"use strict";

/**
 * The request body for the form's values. A blank field is null, which clears
 * it. A witness type is sent on create only, because the API refuses it on an
 * update.
 *
 * @param {{fields: object[], types?: object[]}} kind - An entry of RECORD_KINDS.
 * @param {Object<string, string>} values - Raw input values by field name.
 * @param {{creating: boolean}} options
 * @returns {Object} A year or position that is not a number is sent as text, so the API refuses it by name.
 */
function recordPayload(kind, values, { creating }) {
  const text = (name) => String(values[name] ?? "").trim() || null;
  const payload = { title: text("title"), slug: text("slug") };
  for (const field of kind.fields) {
    // A select falls back to its first option. An empty first option, "None",
    // is sent as null.
    const value = text(field.name) ?? (field.options?.[0].value || null);
    const asNumber = (field.year || field.number) && value !== null && Number.isFinite(Number(value));
    payload[field.name] = asNumber ? Number(value) : value;
  }
  if (creating && kind.types) payload.witness_type = values.witness_type;
  return payload;
}

const card = (title, parent) => {
  const node = document.createElement("div");
  node.className = "admin-form-card admin-form-card--stacked";
  const heading = document.createElement("div");
  heading.className = "admin-form-card__title";
  heading.textContent = title;
  node.append(heading);
  parent.append(node);
  return node;
};

const element = (tag, props, parent) => {
  const node = Object.assign(document.createElement(tag), props);
  parent.append(node);
  return node;
};

/**
 * The body's `identifier` key, sent only once the admin has used the field, so a
 * save keeps the links of a record whose field nobody touched. It is then sent
 * on every save: a value put back to what the page loaded must still be stored.
 *
 * @param {boolean} touched
 * @param {string} kind
 * @param {string} value
 * @returns {{identifier?: {kind: string, value: string}}}
 */
function identifierChange(touched, kind, value) {
  return touched ? { identifier: { kind, value: value.trim() } } : {};
}

function identifierField(parent, stored) {
  const Builder = window.AdminFormBuilder;
  const box = card("Unique identifier", parent);
  Builder.addSelectField(box, {
    id: "record-identifier-kind", label: "Kind", options: window.IDENTIFIER_KINDS, selected: stored?.kind,
  });
  Builder.addField(box, { id: "record-identifier", label: "Number", value: stored?.value });
  let touched = false;
  for (const event of ["input", "change"]) box.addEventListener(event, () => { touched = true; });
  const byId = (id) => document.getElementById(id);
  return () => identifierChange(touched, byId("record-identifier-kind").value, byId("record-identifier").value);
}

// Offers the values that other records of this kind hold. A failed read leaves
// a plain text box, which still saves.
async function suggestStored(kindKey, name, input) {
  try {
    const records = await window.Admin.api.get(`/${kindKey}/admin`);
    const values = [...new Set(records.map((record) => record[name]).filter(Boolean))].sort();
    const list = element("datalist", { id: `${input.id}-list` }, input.parentElement);
    for (const value of values) element("option", { value }, list);
    input.setAttribute("list", list.id);
  } catch (error) {
    console.warn(`record form: no suggestions for ${name}`, error);
  }
}

// POST /<kind>/:id/promote copies the saved record, not the open form, into a
// draft witness (api/routes/timeline-data.js).
function promoteCard(main, kindKey, kind, record) {
  const box = card("Witness", main);
  const showWitness = (witnessId) => {
    box.replaceChildren(box.firstChild);
    const line = element("p", { textContent: "This record is promoted. " }, box);
    element("a", { href: `../witnesses/edit-[id].html?id=${witnessId}`, textContent: "Open the witness" }, line);
  };
  if (record.witness_id) return showWitness(record.witness_id);

  window.AdminFormBuilder.addSelectField(box, {
    id: "record-promote-type", label: "Witness type", options: kind.promoteTypes,
    hint: "Makes a draft witness from the saved record. Add its picture there.",
  });
  const button = element("button", { type: "button", className: "admin-btn admin-btn--secondary", textContent: "Promote to witness" }, box);
  button.addEventListener("click", async () => {
    if (!confirm(`Promote "${record.title}" to a witness? Save your changes first.`)) return;
    button.disabled = true;
    try {
      const witness = await window.Admin.api.post(`/${kindKey}/${record.id}/promote`, {
        witness_type: document.getElementById("record-promote-type").value,
      });
      window.showToast?.("Witness created", "success");
      showWitness(witness.id);
    } catch (error) {
      button.disabled = false;
      window.showToast?.("Failed to promote the record", "error", { details: error.message });
    }
  });
}

// Builds the form into `main` and returns what the page actions read from it.
function buildForm(main, kindKey, kind, record) {
  const Builder = window.AdminFormBuilder;
  const formError = element("div", { className: "admin-error", role: "alert" }, main);
  formError.style.display = "none";
  const form = element("form", { className: "admin-form-grid", noValidate: true }, main);
  form.addEventListener("submit", (event) => event.preventDefault());
  const column = element("div", { className: "admin-form-grid__main" }, form);
  const sidebar = element("div", { className: "admin-form-grid__sidebar" }, form);

  const content = card("Content", column);
  if (kind.types) {
    Builder.addSelectField(content, {
      id: "record-type", label: "Type", options: kind.types, selected: record?.witness_type,
      hint: "Sets the list. It cannot change after the first save.",
    });
    document.getElementById("record-type").disabled = Boolean(record);
  }
  Builder.addField(content, {
    id: "record-title", label: "Title", required: true, spellcheck: true, value: record?.title, hint: kind.titleHint,
  });
  Builder.addField(content, { id: "record-slug", label: "Slug", required: true, value: record?.slug });

  let body = null;
  try {
    body = record?.description ? JSON.parse(record.description) : { version: 1, blocks: [] };
  } catch (error) {
    console.warn(`${kind.noun} ${record.id}: description is not a document`, error);
  }
  let editor = null;
  let dirty = false;
  if (body) {
    editor = Builder.addRichTextField(content, {
      id: "record-description",
      label: "Description",
      value: body,
      features: { identifier: false },
      editorOpts: {
        onInsertPicture: (handle) => window.AdminInsertImage.insertIntoEditor(handle),
        uploadPicture: (file) => window.AdminPictureLibrary.upload(file),
      },
      onChange: () => { dirty = true; },
    }).richTextEditor;
  }
  const editorReady = () => Boolean(editor) && !editor.error;
  window.addEventListener("beforeunload", (event) => {
    if (dirty) event.preventDefault();
  });

  const facts = card("Facts", sidebar);
  for (const field of kind.fields) {
    if (field.options) {
      Builder.addSelectField(facts, {
        id: `record-${field.name}`, label: field.label, options: field.options, selected: record?.[field.name],
      });
      continue;
    }
    Builder.addField(facts, {
      id: `record-${field.name}`, label: field.label, type: field.type, hint: field.hint,
      placeholder: field.placeholder, spellcheck: field.spellcheck, value: record?.[field.name],
    });
    if (field.suggest) suggestStored(kindKey, field.name, document.getElementById(`record-${field.name}`));
  }

  if (kind.texts) {
    // A text is saved against a record id, so a new witness has nowhere to put one.
    if (record) window.AdminWitnessTexts.mount(column, record.id);
    else element("p", { textContent: "Save the witness first, then add its texts." }, card("Texts", column));
  }

  const picker = kind.picture === false
    ? null
    : window.AdminImagePicker.mount(card("Picture", sidebar), {
      initialPath: record?.image ?? "",
      initialAlt: record?.image_alt ?? null,
      initialThumb: record?.image_thumb_path ?? "",
    });
  const sources = window.AdminEditorUtils.mountMlaPanel(sidebar, record?.mla_sources, {
    sourcesPanel: window.AdminMlaSources, editor: () => editor,
  });
  const identifier = identifierField(sidebar, record?.identifier ?? null);
  if (editor) window.AdminInsertImage.wireButton("record-description", { editor: () => editor });
  window.AdminEditorUtils.mountFigureCaptionsPanel(sidebar, { editor: () => editor });
  window.AdminShortcodeHelp.mountFormattingReference(sidebar);

  const byName = (name) => document.getElementById(`record-${name}`);
  window.AdminEditorUtils.wireAutoSlug(byName("title"), byName("slug"));

  return {
    formError,
    validate() {
      if (!editorReady()) {
        formError.textContent = "The editor did not load. Reload the page before you save.";
        formError.style.display = "block";
        return false;
      }
      return window.AdminEditorUtils.validate(formError, [
        { input: byName("title"), errEl: byName("title-error"), label: "Title" },
        { input: byName("slug"), errEl: byName("slug-error"), label: "Slug", slug: true },
      ]);
    },
    payload() {
      dirty = false;
      const values = Object.fromEntries(
        ["title", "slug", ...kind.fields.map((f) => f.name)].map((name) => [name, byName(name).value]),
      );
      if (kind.types) values.witness_type = byName("type").value;
      const picture = picker?.getValue();
      return {
        ...recordPayload(kind, values, { creating: !record }),
        description: editor.isEmpty?.() ? null : JSON.stringify(editor.getValue()),
        ...(picture && { image: picture.image_path || null, image_alt: picture.image_path ? picture.alt : null }),
        mla_source_ids: sources.getSelectedIds(),
        ...identifier(),
      };
    },
  };
}

function actionBar(main) {
  const actions = element("div", { className: "admin-form-actions" }, main);
  const button = (text, style) =>
    element("button", { type: "button", className: `admin-btn admin-btn--${style}`, textContent: text }, actions);
  const saveBtn = button("Save", "primary");
  const publishBtn = button("Publish", "secondary");
  element("a", { className: "admin-btn admin-btn--ghost", href: "index.html", textContent: "Cancel" }, actions);
  const submitStatus = element("div", { id: "submit-status", role: "status", className: "admin-submit-status" }, main);
  return { saveBtn, publishBtn, submitStatus };
}

function wireNew(main, kindKey, kind) {
  const form = buildForm(main, kindKey, kind, null);
  window.AdminEditorScaffold.wireCreateHandlers({
    ...actionBar(main),
    formError: form.formError,
    validateForm: form.validate,
    buildPayload: (publish) => ({ ...form.payload(), published_draft: publish ? 1 : 0 }),
    postPath: `/${kindKey}`,
    entityLabel: kind.noun,
  });
}

function wireEdit(main, kindKey, kind, record, id) {
  const form = buildForm(main, kindKey, kind, record);
  const bar = actionBar(main);
  if (kind.promoteTypes) promoteCard(main, kindKey, kind, record);
  const section = element("div", { className: "admin-delete-section" }, main);
  const deleteBtn = element("button", { type: "button", className: "admin-btn admin-btn--danger", textContent: `Delete ${kind.title}` }, section);
  window.AdminEditorScaffold.wireFormHandlers({
    ...bar,
    formError: form.formError,
    validateForm: form.validate,
    buildPayload: form.payload,
    putPath: `/${kindKey}/${id}`,
    publishType: kindKey,
    recordId: id,
    data: record,
    delete: {
      btn: deleteBtn,
      path: `/${kindKey}/${id}`,
      confirmMessage: `Delete "${record.title}"? This cannot be undone.`,
      idleLabel: `Delete ${kind.title}`,
    },
  });
}

async function init() {
  const main = document.getElementById("record-form");
  const editing = main.dataset.mode === "edit";
  const kindKey = main.dataset.recordKind;
  const kind = window.RECORD_KINDS[kindKey];
  const shell = document.querySelector(".admin-shell");
  window.AdminLayout.injectSidebar(shell, kindKey);
  window.AdminLayout.injectTopbar(shell, `${editing ? "Edit" : "New"} ${kind.title}`, "index.html", kind.plural);

  const fail = (message) => {
    main.replaceChildren();
    element("div", { className: "admin-error", role: "alert", textContent: message }, main);
  };
  try {
    if (!editing) {
      if (!(await window.AdminAuth.requireSession())) return fail("Unable to verify session.");
      main.replaceChildren();
      return wireNew(main, kindKey, kind);
    }
    await window.AdminEditorScaffold.initializeEditor({
      main,
      apiPath: `/${kindKey}/admin/`,
      entityLabel: kind.noun,
      onDataLoaded: (record, { id }) => wireEdit(main, kindKey, kind, record, id),
    });
  } catch (error) {
    fail(`Failed to load the form: ${error.message}`);
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { recordPayload, identifierChange };
} else {
  document.addEventListener("DOMContentLoaded", init);
}
