/**
 * Archaeological sites admin page (admin/sites/index.html): one table and one
 * form for create and edit, over the /sites routes. An existing site changes
 * state only through /publish/sites/:id. The DOM is built with element
 * factories, never innerHTML with API data (JS-6). Loaded as a classic script,
 * like the admin shell globals it uses.
 */

"use strict";

// name is the column the API reads; number fields are sent as numbers.
const SITE_FIELDS = [
  { name: "title", label: "Title", spellcheck: true },
  { name: "slug", label: "Slug" },
  { name: "modern_name", label: "Modern name", spellcheck: true },
  { name: "description", label: "Description", multiline: true, spellcheck: true },
  { name: "location", label: "Location", spellcheck: true },
  // The values of the three lists below are the ones api/models/site.model.js accepts.
  { name: "country", label: "Country", select: true, options: ["Israel", "Jordan", "Lebanon", "Egypt"] },
  { name: "periods", label: "Time periods", checks: ["bronze-age", "iron-age", "persian", "hellenistic", "early-roman", "late-roman", "byzantine"] },
  { name: "find_types", label: "Finds", checks: ["manuscripts", "inscriptions", "artefacts", "buildings"] },
  { name: "latitude", label: "Latitude", number: true },
  { name: "longitude", label: "Longitude", number: true },
  { name: "excavation_dates", label: "Excavation dates" },
  { name: "excavators", label: "Excavators", spellcheck: true },
  { name: "main_finds", label: "Main finds", multiline: true, spellcheck: true },
  { name: "pleiades_number", label: "Pleiades number" },
  { name: "website_url", label: "Website" },
  { name: "evidence_id", label: "Place record", select: true, number: true },
];

let sites = [];
let editing = null; // null = the form creates a site
let picker = null;

const byId = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/**
 * The request body for the form's values. A blank field is null, which clears it.
 *
 * @param {Object<string, string>} values - Raw input values by field name.
 * @returns {Object} A number field that is not a number is sent as text, so the API refuses it by name.
 */
function sitePayload(values) {
  const payload = {};
  for (const field of SITE_FIELDS) {
    const text = (values[field.name] ?? "").trim();
    if (!text) payload[field.name] = null;
    else payload[field.name] = field.number && Number.isFinite(Number(text)) ? Number(text) : text;
  }
  return payload;
}

/**
 * @param {object} identifier
 * @returns {string} The text that names an identifier in the checklist.
 */
function identifierName(identifier) {
  const found = [
    "title", "iaa_number", "pleiades_name", "pleiades_number", "mega_jordan_number",
    "eamena_number", "source_title", "event_name", "individual", "isbn_book_title",
  ].find((key) => identifier[key]);
  return found ? String(identifier[found]) : `Identifier ${identifier.id}`;
}

function showError(message) {
  const box = byId("sites-error");
  box.textContent = message;
  box.hidden = false;
  window.showToast?.(message, "error");
}

function clearError() {
  byId("sites-error").hidden = true;
}

// A checkbox group's value is its ticked values, comma-joined, as stored.
function checkGroup(field) {
  return el("fieldset", { className: "admin-form-group", id: `site-${field.name}` },
    el("legend", { className: "admin-form-group__label", textContent: field.label }),
    ...field.checks.map((value) => el("label", {},
      el("input", { type: "checkbox", value }), ` ${value.replaceAll("-", " ")}`, el("br"))));
}

const groupBoxes = (field) => [...byId(`site-${field.name}`).querySelectorAll("input")];

function readField(field) {
  if (!field.checks) return byId(`site-${field.name}`).value;
  return groupBoxes(field).filter((box) => box.checked).map((box) => box.value).join(",");
}

function writeField(field, value) {
  if (!field.checks) {
    byId(`site-${field.name}`).value = value;
    return;
  }
  const ticked = String(value).split(",");
  for (const box of groupBoxes(field)) box.checked = ticked.includes(box.value);
}

function buildFields(places) {
  const container = byId("site-fields");
  for (const field of SITE_FIELDS) {
    if (field.checks) {
      container.append(checkGroup(field));
      continue;
    }
    const id = `site-${field.name}`;
    const choices = field.options?.map((value) => ({ id: value, title: value })) ?? places;
    const input = field.select
      ? el("select", { className: "admin-input", id }, el("option", { value: "", textContent: "None" }),
          ...choices.map((p) => el("option", { value: String(p.id), textContent: p.title })))
      : el(field.multiline ? "textarea" : "input", {
          className: field.multiline ? "admin-textarea" : "admin-input",
          id,
          spellcheck: field.spellcheck === true,
        });
    if (field.multiline) input.rows = 5;
    container.append(el("div", { className: "admin-form-group" },
      el("label", { className: "admin-form-group__label", htmlFor: id, textContent: field.label }), input));
  }
  window.AdminEditorUtils.wireAutoSlug(byId("site-title"), byId("site-slug"));
}

// Manuscripts are left out: they belong to the manuscripts registry.
function buildIdentifierList(identifiers) {
  byId("site-identifiers").replaceChildren(...identifiers
    .filter((i) => !i.manuscript_number && !i.manuscript_title)
    .map((i) => el("label", {},
      el("input", { type: "checkbox", value: String(i.id) }), ` ${identifierName(i)}`, el("br"))));
}

function identifierBoxes() {
  return [...byId("site-identifiers").querySelectorAll("input")];
}

function showState() {
  byId("btn-publish-site").textContent = editing?.published_draft ? "Unpublish" : "Publish";
  byId("site-state").replaceChildren(...(editing ? [Admin.statusBadge(editing.published_draft)] : []));
}

function openForm(site) {
  clearError();
  editing = site;
  byId("site-form-title").textContent = site ? "Edit Site" : "New Site";
  for (const field of SITE_FIELDS) writeField(field, site?.[field.name] ?? "");
  const linked = new Set((site?.identifiers ?? []).map((i) => i.id));
  for (const box of identifierBoxes()) box.checked = linked.has(Number(box.value));
  byId("site-picture").replaceChildren();
  picker = window.AdminImagePicker.mount(byId("site-picture"), {
    initialPath: site?.image ?? "",
    initialAlt: site?.image_alt ?? null,
    initialThumb: site?.image_thumb_path ?? "",
  });
  showState();
  byId("site-form").hidden = false;
  byId("site-title").focus();
}

async function load() {
  sites = await Admin.api.get("/sites/admin");
  byId("sites-empty").hidden = sites.length > 0;
  byId("sites-table-wrapper").hidden = sites.length === 0;
  byId("sites-tbody").replaceChildren(...sites.map((site) => el("tr", {},
    el("td", {}, el("strong", { textContent: site.title })),
    el("td", { textContent: site.modern_name || "—" }),
    el("td", {}, Admin.statusBadge(site.published_draft)),
    el("td", {},
      el("button", { type: "button", className: "admin-btn admin-btn--sm admin-btn--secondary", textContent: "Edit", onclick: () => edit(site.id) }),
      el("button", { type: "button", className: "admin-btn admin-btn--sm admin-btn--danger", textContent: "Delete", onclick: () => removeSite(site) })))));
}

async function edit(id) {
  try {
    openForm(await Admin.api.get(`/sites/admin/${id}`));
  } catch (err) {
    showError(`Failed to load the site: ${err.message}`);
  }
}

async function removeSite(site) {
  if (!confirm(`Delete site "${site.title}"? This cannot be undone.`)) return;
  try {
    await Admin.api.del(`/sites/${site.id}`);
    if (editing?.id === site.id) byId("site-form").hidden = true;
    await load();
  } catch (err) {
    showError(`Failed to delete the site: ${err.message}`);
  }
}

async function save(publish) {
  clearError();
  const values = Object.fromEntries(SITE_FIELDS.map((f) => [f.name, readField(f)]));
  const picture = picker.getValue();
  const payload = {
    ...sitePayload(values),
    image: picture.image_path || null,
    image_alt: picture.image_path ? picture.alt : null,
    identifier_ids: identifierBoxes().filter((b) => b.checked).map((b) => Number(b.value)),
  };
  if (!payload.title || !payload.slug) return showError("Title and slug are required.");
  const buttons = [byId("btn-save-site"), byId("btn-publish-site")];
  buttons.forEach((b) => { b.disabled = true; });
  try {
    if (editing) {
      await Admin.api.put(`/sites/${editing.id}`, payload);
      if (publish) await Admin.publishItem("sites", editing.id);
    } else {
      await Admin.api.post("/sites", { ...payload, published_draft: publish ? 1 : 0 });
    }
    byId("site-form").hidden = true;
    await load();
    window.showToast?.("Site saved.", "success");
  } catch (err) {
    showError(`Failed to save the site: ${err.message}`);
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

// Unpublish saves nothing: the edits stay in the open form.
async function togglePublished() {
  if (!editing?.published_draft) return save(true);
  clearError();
  try {
    await Admin.unpublishItem("sites", editing.id);
    editing.published_draft = 0;
    showState();
    await load();
  } catch (err) {
    showError(`Failed to unpublish the site: ${err.message}`);
  }
}

async function init() {
  const shell = document.querySelector(".admin-shell");
  AdminLayout.injectSidebar(shell, "sites");
  AdminLayout.injectTopbar(shell, "Sites", null, null, [
    { label: "+ New Site", id: "btn-new-site", variant: "primary" },
  ]);
  if (!(await AdminAuth.requireSession())) {
    byId("sites-loading").remove();
    return showError("Unable to verify session.");
  }
  try {
    const [evidence, identifiers] = await Promise.all([
      Admin.api.get("/evidence/admin"),
      Admin.api.get("/identifiers/admin"),
    ]);
    buildFields(evidence.filter((e) => e.gospel_category === "places"));
    buildIdentifierList(identifiers);
    await load();
    byId("btn-new-site").addEventListener("click", () => openForm(null));
    byId("btn-save-site").addEventListener("click", () => save(false));
    byId("btn-publish-site").addEventListener("click", togglePublished);
    byId("btn-cancel-site").addEventListener("click", () => { byId("site-form").hidden = true; });
  } catch (err) {
    showError(`Failed to load sites: ${err.message}`);
  } finally {
    byId("sites-loading").remove();
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { sitePayload, identifierName };
} else {
  document.addEventListener("DOMContentLoaded", init);
}
