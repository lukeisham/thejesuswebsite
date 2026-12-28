/**
 * The editor of one hand-written collection page (admin/collections/page.html):
 * its heading, the text above and below, and the words on any slides. It reads
 * and saves through routes/collection-pages.js, and a save puts the page live.
 * It builds on the classic scripts the page loads before it.
 *
 * @module admin-collection-page
 */

import { HAND_WRITTEN_PAGES } from "./admin-hand-written-pages.js";

// The slide words, in the order a slide shows them.
const SLIDE_LABELS = { title: "Title", artist: "Artist and date", medium: "Medium", label: "Record label", verses: "Verses", credit: "Credit" };

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function card(parent, title) {
  const box = element("div", "admin-form-card");
  box.append(element("div", "admin-form-card__title", title));
  parent.append(box);
  return box;
}

function textInput(parent, id, label, value) {
  const group = element("div", "admin-form-group");
  const caption = element("label", "admin-form-group__label", label);
  caption.htmlFor = id;
  const input = element("input", "admin-input");
  input.id = id;
  input.type = "text";
  input.spellcheck = true;
  input.value = value;
  group.append(caption, input);
  parent.append(group);
  return input;
}

// The public address of a slide's record, the admin editor of that kind, and the
// API list that gives its id.
const RECORD_KINDS = [
  { path: /^\/evidence\/([^/]+)$/, api: "/evidence/", editor: "../evidence/edit-[id].html" },
  { path: /^\/news-and-blog\/blog\/([^/]+)$/, api: "/blog-posts/", editor: "../blog/edit-[id].html" },
];

/** A button to the record's own editor, so that its name and verses have one home. */
function recordButton(href, status) {
  const kind = RECORD_KINDS.find(({ path }) => path.test(href));
  if (!kind) return null;
  const name = href.match(kind.path)[1];
  const button = element("button", "admin-btn admin-btn--sm admin-btn--secondary", "Edit record");
  button.type = "button";
  button.addEventListener("click", async () => {
    try {
      const record = await Admin.api.get(`${kind.api}${name}`);
      location.href = `${kind.editor}?id=${record.id}`;
    } catch (error) {
      status.textContent = `The record could not be opened: ${error.message}`;
    }
  });
  return button;
}

/** The link of a slide to its record is edited on the record, not here. */
function slideFields(parent, slides, records) {
  const readers = slides.map((slide, index) => {
    const box = card(parent, `Slide ${index + 1}`);
    const picture = element("img");
    picture.src = slide.image;
    picture.alt = "";
    picture.width = 120;
    box.append(picture);
    const href = records.get(slide.image);
    if (href) {
      const status = element("p");
      status.setAttribute("role", "status");
      const button = recordButton(href, status);
      if (button) box.append(button, status);
    }
    const inputs = Object.entries(SLIDE_LABELS).map(([field, label]) => [field, textInput(box, `slide-${index}-${field}`, label, slide[field])]);
    return () => ({ image: slide.image, ...Object.fromEntries(inputs.map(([field, input]) => [field, input.value.trim()])) });
  });
  return () => readers.map((read) => read());
}

async function init() {
  const shell = document.querySelector(".admin-shell");
  const main = document.getElementById("page-content");
  const key = new URLSearchParams(location.search).get("page");
  const entry = HAND_WRITTEN_PAGES.find(({ file }) => file === `${key}.html`);
  AdminLayout.injectSidebar(shell, "collections");
  AdminLayout.injectTopbar(shell, entry?.title ?? "Collection page");
  shell.append(main);

  if (!(await AdminAuth.requireSession())) {
    main.replaceChildren(element("div", "admin-error", "Unable to verify session. Please check your connection and try again."));
    return;
  }
  let page;
  try {
    page = await Admin.api.get(`/collection-pages/admin/${encodeURIComponent(key ?? "")}`);
  } catch (error) {
    main.replaceChildren(element("div", "admin-error", `The page could not be loaded: ${error.message}`));
    return;
  }

  let dirty = false;
  const form = element("div", "admin-form-grid");
  const mainColumn = element("div", "admin-form-grid__main");
  const sidebar = element("div", "admin-form-grid__sidebar");
  form.append(mainColumn, sidebar);
  main.replaceChildren(form);
  form.addEventListener("input", () => { dirty = true; });

  const headingCard = card(mainColumn, "Heading");
  const heading = textInput(headingCard, "page-heading", "Page heading", page.heading);

  const bodyField = (id, title, label, hint, value) =>
    AdminFormBuilder.addRichTextField(card(mainColumn, title), {
      id,
      label,
      hint,
      value: value ? JSON.parse(value) : null,
      // A page has no sources list, notes list or identifiers to point at.
      features: { cite: false, footnote: false, identifier: false },
      editorOpts: {
        onInsertPicture: (handle) => AdminInsertImage.insertIntoEditor(handle),
        uploadPicture: (file) => AdminPictureLibrary.upload(file),
      },
      onChange: () => { dirty = true; },
    })?.richTextEditor ?? null;

  const above = bodyField("page-above", "Above", "Text under the heading", "Type {count} where the number of records goes.", page.above);
  if (entry?.editor) {
    const records = card(mainColumn, "Records");
    const link = element("a", "admin-btn admin-btn--secondary", "Edit records");
    link.href = entry.editor;
    records.append(element("p", "", "The list on this page comes from the records. Change them where they are kept."), link);
  }
  const slideList = page.slides ? JSON.parse(page.slides) : null;
  const records = new Map(page.records.map(({ image, href }) => [image, href]));
  const readSlides = slideList && slideFields(mainColumn, slideList, records);
  const below = bodyField("page-below", "Below", "Text at the foot of the page", "", page.below);

  AdminInsertImage.wireButton("page-above", { editor: () => above });
  AdminInsertImage.wireButton("page-below", { editor: () => below });
  AdminShortcodeHelp.mountFormattingReference(sidebar);

  const actions = element("div", "admin-form-actions");
  const save = element("button", "admin-btn admin-btn--primary", "Save and publish");
  save.type = "button";
  const view = element("a", "admin-btn admin-btn--ghost", "View page");
  view.href = `/collections/${key}.html`;
  view.target = "_blank";
  view.rel = "noopener";
  const back = element("a", "admin-btn admin-btn--ghost", "Back to collections");
  back.href = "index.html";
  actions.append(save, view, back);
  const status = element("p");
  status.setAttribute("role", "status");
  main.append(actions, status);

  save.addEventListener("click", async () => {
    if (!above || above.error || !below || below.error) {
      status.textContent = "The editor did not load. Reload the page before saving.";
      return;
    }
    if (!heading.value.trim() || above.isEmpty()) {
      status.textContent = "The heading and the text under it cannot be empty.";
      return;
    }
    const slides = readSlides ? readSlides() : undefined;
    if (slides?.some((slide) => !slide.title)) {
      status.textContent = "Every slide needs a title.";
      return;
    }
    save.disabled = true;
    status.textContent = "Saving…";
    try {
      await Admin.api.put(`/collection-pages/${key}`, {
        heading: heading.value,
        above: above.getValue(),
        below: below.isEmpty() ? null : below.getValue(),
        slides,
      });
      dirty = false;
      status.textContent = "Saved and published.";
    } catch (error) {
      status.textContent = `Failed to save: ${error.message}`;
    } finally {
      save.disabled = false;
    }
  });

  window.addEventListener("beforeunload", (event) => {
    if (dirty) event.preventDefault();
  });
}

init();
