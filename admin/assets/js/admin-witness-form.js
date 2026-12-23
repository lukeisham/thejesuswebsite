/**
 * The witness form, shared by admin/witnesses/new.html and edit-[id].html over
 * the /witnesses routes. The page names its mode in data-mode on #witness-form.
 * The description is a rich-text document, so footnotes, pictures and citations
 * are written in the editor. Text reaches the DOM through textContent and
 * values, never innerHTML (JS-6).
 */

"use strict";

// The values of api/models/witness.model.js CODE_PREFIXES.
const WITNESS_TYPES = [
  { value: "internal", label: "Internal" },
  { value: "external", label: "External" },
];

// name is the column the API reads; a year field is sent as a number.
const WITNESS_FIELDS = [
  { name: "author", label: "Author", spellcheck: true },
  { name: "date_from", label: "Earliest year", year: true, hint: "A year before AD 1 is negative." },
  { name: "date_to", label: "Latest year", year: true },
  { name: "date_label", label: "Date as shown", placeholder: "e.g. c. AD 96" },
  { name: "original_language", label: "Original language" },
  { name: "reference", label: "Reference", placeholder: "e.g. Antiquities 18.3.3" },
  { name: "source_url", label: "Text online", type: "url" },
];

/**
 * The request body for the form's values. A blank field is null, which clears
 * it. The type is sent on create only, because the API refuses it on an update.
 *
 * @param {Object<string, string>} values - Raw input values by field name.
 * @param {{creating: boolean}} options
 * @returns {Object} A year that is not a number is sent as text, so the API refuses it by name.
 */
function witnessPayload(values, { creating }) {
  const text = (name) => String(values[name] ?? "").trim() || null;
  const payload = { title: text("title"), slug: text("slug") };
  for (const field of WITNESS_FIELDS) {
    const value = text(field.name);
    const asNumber = field.year && value !== null && Number.isFinite(Number(value));
    payload[field.name] = asNumber ? Number(value) : value;
  }
  if (creating) payload.witness_type = values.witness_type;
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
function buildForm(main, witness, identifiers) {
  const Builder = window.AdminFormBuilder;
  const formError = element("div", { className: "admin-error", role: "alert" }, main);
  formError.style.display = "none";
  const form = element("form", { className: "admin-form-grid", noValidate: true }, main);
  form.addEventListener("submit", (event) => event.preventDefault());
  const column = element("div", { className: "admin-form-grid__main" }, form);
  const sidebar = element("div", { className: "admin-form-grid__sidebar" }, form);

  const content = card("Content", column);
  if (witness) {
    Builder.addField(content, { id: "witness-code", label: "Code", value: witness.witness_code });
    document.getElementById("witness-code").readOnly = true;
  }
  Builder.addSelectField(content, {
    id: "witness-type", label: "Type", options: WITNESS_TYPES, selected: witness?.witness_type,
    hint: "Sets the code and the list. It cannot change after the first save.",
  });
  document.getElementById("witness-type").disabled = Boolean(witness);
  Builder.addField(content, { id: "witness-title", label: "Title", required: true, spellcheck: true, value: witness?.title });
  Builder.addField(content, { id: "witness-slug", label: "Slug", required: true, value: witness?.slug });

  let body = null;
  try {
    body = witness?.description ? JSON.parse(witness.description) : { version: 1, blocks: [] };
  } catch (error) {
    console.warn(`witness ${witness.id}: description is not a document`, error);
  }
  let editor = null;
  let dirty = false;
  if (body) {
    editor = Builder.addRichTextField(content, {
      id: "witness-description",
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
  for (const field of WITNESS_FIELDS) {
    Builder.addField(facts, {
      id: `witness-${field.name}`, label: field.label, type: field.type, hint: field.hint,
      placeholder: field.placeholder, spellcheck: field.spellcheck, value: witness?.[field.name],
    });
  }

  const picker = window.AdminImagePicker.mount(card("Picture", sidebar), {
    initialPath: witness?.image ?? "",
    initialAlt: witness?.image_alt ?? null,
    initialThumb: witness?.image_thumb_path ?? "",
  });
  const sources = window.AdminEditorUtils.mountMlaPanel(sidebar, witness?.mla_sources, {
    sourcesPanel: window.AdminMlaSources, editor: () => editor,
  });
  const identifierIds = identifierChecklist(sidebar, identifiers, witness?.identifiers ?? []);
  if (editor) window.AdminInsertImage.wireButton("witness-description", { editor: () => editor });
  window.AdminEditorUtils.mountFigureCaptionsPanel(sidebar, { editor: () => editor });
  window.AdminShortcodeHelp.mountFormattingReference(sidebar);

  const byName = (name) => document.getElementById(`witness-${name}`);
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
        ["title", "slug", ...WITNESS_FIELDS.map((f) => f.name)].map((name) => [name, byName(name).value]),
      );
      values.witness_type = byName("type").value;
      const picture = picker.getValue();
      return {
        ...witnessPayload(values, { creating: !witness }),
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

function wireNew(main, identifiers) {
  const form = buildForm(main, null, identifiers);
  window.AdminEditorScaffold.wireCreateHandlers({
    ...actionBar(main),
    formError: form.formError,
    validateForm: form.validate,
    buildPayload: (publish) => ({ ...form.payload(), published_draft: publish ? 1 : 0 }),
    postPath: "/witnesses",
    entityLabel: "witness",
  });
}

function wireEdit(main, witness, identifiers, id) {
  const form = buildForm(main, witness, identifiers);
  const bar = actionBar(main);
  const section = element("div", { className: "admin-delete-section" }, main);
  const deleteBtn = element("button", { type: "button", className: "admin-btn admin-btn--danger", textContent: "Delete Witness" }, section);
  window.AdminEditorScaffold.wireFormHandlers({
    ...bar,
    formError: form.formError,
    validateForm: form.validate,
    buildPayload: form.payload,
    putPath: `/witnesses/${id}`,
    publishType: "witnesses",
    recordId: id,
    data: witness,
    delete: {
      btn: deleteBtn,
      path: `/witnesses/${id}`,
      confirmMessage: `Delete ${witness.witness_code}? Its code is not used again. This cannot be undone.`,
      idleLabel: "Delete Witness",
    },
  });
}

async function init() {
  const main = document.getElementById("witness-form");
  const editing = main.dataset.mode === "edit";
  const shell = document.querySelector(".admin-shell");
  window.AdminLayout.injectSidebar(shell, "witnesses");
  window.AdminLayout.injectTopbar(shell, editing ? "Edit Witness" : "New Witness", "index.html", "Witnesses");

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
      return wireNew(main, identifiers);
    }
    await window.AdminEditorScaffold.initializeEditor({
      main,
      apiPath: "/witnesses/admin/",
      entityLabel: "witness",
      onDataLoaded: async (witness, { id }) => {
        try {
          wireEdit(main, witness, await identifierList(), id);
        } catch (error) {
          fail(`Failed to load the witness: ${error.message}`);
        }
      },
    });
  } catch (error) {
    fail(`Failed to load the form: ${error.message}`);
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { witnessPayload };
} else {
  document.addEventListener("DOMContentLoaded", init);
}
