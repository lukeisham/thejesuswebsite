/**
 * The record form, shared by the new.html and edit-[id].html pages of
 * admin/witnesses, admin/apologetics and admin/world-events. The page names its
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
 * @returns {Object} A year that is not a number is sent as text, so the API refuses it by name.
 */
function recordPayload(kind, values, { creating }) {
  const text = (name) => String(values[name] ?? "").trim() || null;
  const payload = { title: text("title"), slug: text("slug") };
  for (const field of kind.fields) {
    const value = text(field.name);
    const asNumber = field.year && value !== null && Number.isFinite(Number(value));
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

function identifierChecklist(parent, identifiers, linked) {
  const box = card("Identifiers", parent);
  const ticked = new Set(linked.map((identifier) => identifier.id));
  const boxes = identifiers.map((identifier) => {
    const label = element("label", {}, box);
    const input = element("input", { type: "checkbox", value: String(identifier.id), checked: ticked.has(identifier.id) }, label);
    label.append(` ${window.AdminEditorUtils.identifierName(identifier)}`);
    return input;
  });
  return () => boxes.filter((input) => input.checked).map((input) => Number(input.value));
}

// Builds the form into `main` and returns what the page actions read from it.
function buildForm(main, kind, record, identifiers) {
  const Builder = window.AdminFormBuilder;
  const formError = element("div", { className: "admin-error", role: "alert" }, main);
  formError.style.display = "none";
  const form = element("form", { className: "admin-form-grid", noValidate: true }, main);
  form.addEventListener("submit", (event) => event.preventDefault());
  const column = element("div", { className: "admin-form-grid__main" }, form);
  const sidebar = element("div", { className: "admin-form-grid__sidebar" }, form);

  const content = card("Content", column);
  if (record) {
    Builder.addField(content, { id: "record-code", label: "Code", value: record[kind.codeColumn] });
    document.getElementById("record-code").readOnly = true;
  }
  if (kind.types) {
    Builder.addSelectField(content, {
      id: "record-type", label: "Type", options: kind.types, selected: record?.witness_type,
      hint: "Sets the code and the list. It cannot change after the first save.",
    });
    document.getElementById("record-type").disabled = Boolean(record);
  }
  Builder.addField(content, { id: "record-title", label: "Title", required: true, spellcheck: true, value: record?.title });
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
    Builder.addField(facts, {
      id: `record-${field.name}`, label: field.label, type: field.type, hint: field.hint,
      placeholder: field.placeholder, spellcheck: field.spellcheck, value: record?.[field.name],
    });
  }

  const picker = window.AdminImagePicker.mount(card("Picture", sidebar), {
    initialPath: record?.image ?? "",
    initialAlt: record?.image_alt ?? null,
    initialThumb: record?.image_thumb_path ?? "",
  });
  const sources = window.AdminEditorUtils.mountMlaPanel(sidebar, record?.mla_sources, {
    sourcesPanel: window.AdminMlaSources, editor: () => editor,
  });
  const identifierIds = identifierChecklist(sidebar, identifiers, record?.identifiers ?? []);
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
      const picture = picker.getValue();
      return {
        ...recordPayload(kind, values, { creating: !record }),
        description: editor.isEmpty?.() ? null : JSON.stringify(editor.getValue()),
        image: picture.image_path || null,
        image_alt: picture.image_path ? picture.alt : null,
        mla_source_ids: sources.getSelectedIds(),
        identifier_ids: identifierIds(),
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

function wireNew(main, kindKey, kind, identifiers) {
  const form = buildForm(main, kind, null, identifiers);
  window.AdminEditorScaffold.wireCreateHandlers({
    ...actionBar(main),
    formError: form.formError,
    validateForm: form.validate,
    buildPayload: (publish) => ({ ...form.payload(), published_draft: publish ? 1 : 0 }),
    postPath: `/${kindKey}`,
    entityLabel: kind.noun,
  });
}

function wireEdit(main, kindKey, kind, record, identifiers, id) {
  const form = buildForm(main, kind, record, identifiers);
  const bar = actionBar(main);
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
      confirmMessage: `Delete ${record[kind.codeColumn]}? Its code is not used again. This cannot be undone.`,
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
  const identifierList = () => window.Admin.api.get("/identifiers/admin");
  try {
    if (!editing) {
      if (!(await window.AdminAuth.requireSession())) return fail("Unable to verify session.");
      const identifiers = await identifierList();
      main.replaceChildren();
      return wireNew(main, kindKey, kind, identifiers);
    }
    await window.AdminEditorScaffold.initializeEditor({
      main,
      apiPath: `/${kindKey}/admin/`,
      entityLabel: kind.noun,
      onDataLoaded: async (record, { id }) => {
        try {
          wireEdit(main, kindKey, kind, record, await identifierList(), id);
        } catch (error) {
          fail(`Failed to load the ${kind.noun}: ${error.message}`);
        }
      },
    });
  } catch (error) {
    fail(`Failed to load the form: ${error.message}`);
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { recordPayload };
} else {
  document.addEventListener("DOMContentLoaded", init);
}
