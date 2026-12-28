/**
 * The editor of the Home and About pages (admin/pages/index.html). It reads and
 * saves through routes/site-pages.js, and a save puts the page live. It builds on
 * the classic scripts the page loads before it, as the blog editor does.
 *
 * @module admin-site-pages
 */

import { mountAiUses } from "./admin-ai-uses.js";
import { mountAiHighlight } from "./admin-ai-highlight.js";

const PAGES = {
  home: {
    label: "Home",
    hint: "The first picture is the large one at the top. The first heading is the title, and the line under it is the tagline.",
  },
  about: {
    label: "About",
    hint: "The first heading is the page title. Each later Heading starts a section and joins the contents list. A quote block shows as a boxed notice.",
  },
};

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

function switcher(current) {
  const nav = element("nav", "admin-form-actions");
  nav.setAttribute("aria-label", "Page to edit");
  for (const [key, { label }] of Object.entries(PAGES)) {
    const link = element("a", `admin-btn admin-btn--sm admin-btn--${key === current ? "primary" : "ghost"}`, label);
    link.href = `index.html?page=${key}`;
    if (key === current) link.setAttribute("aria-current", "page");
    nav.append(link);
  }
  return nav;
}

async function init() {
  const shell = document.querySelector(".admin-shell");
  const main = document.getElementById("page-content");
  AdminLayout.injectSidebar(shell, "pages");
  AdminLayout.injectTopbar(shell, "Home & About");
  shell.append(main);

  if (!(await AdminAuth.requireSession())) {
    main.replaceChildren(element("div", "admin-error", "Unable to verify session. Please check your connection and try again."));
    return;
  }
  const key = new URLSearchParams(location.search).get("page") === "about" ? "about" : "home";
  let page;
  try {
    page = await Admin.api.get(`/site-pages/admin/${key}`);
  } catch (error) {
    main.replaceChildren(element("div", "admin-error", `The page could not be loaded: ${error.message}`));
    return;
  }

  const form = element("div", "admin-form-grid");
  const mainColumn = element("div", "admin-form-grid__main");
  const sidebar = element("div", "admin-form-grid__sidebar");
  form.append(mainColumn, sidebar);
  main.replaceChildren(switcher(key), form);

  let editor = null;
  let dirty = false;
  const getEditor = () => editor;
  const field = AdminFormBuilder.addRichTextField(card(mainColumn, `${PAGES[key].label} page`), {
    id: "page-body",
    label: "Page text",
    hint: PAGES[key].hint,
    value: JSON.parse(page.page_content),
    // A page has no sources list, notes list or identifiers to point at.
    features: { cite: false, footnote: false, identifier: false },
    editorOpts: {
      onInsertPicture: (handle) => AdminInsertImage.insertIntoEditor(handle),
      uploadPicture: (file) => AdminPictureLibrary.upload(file),
    },
    onChange: () => { dirty = true; },
  });
  editor = field?.richTextEditor ?? null;

  const aiCard = card(sidebar, "AI");
  const aiUses = mountAiUses(aiCard, page.ai_uses);
  const aiHighlight = mountAiHighlight(aiCard, { editor: getEditor });
  // A page has no list of sources, so the highlighter's source ticks do not apply.
  aiCard.querySelectorAll("[id^='ai-sources-']").forEach((box) => box.closest(".admin-checkbox-group").remove());
  aiCard.addEventListener("change", () => { dirty = true; });
  aiCard.addEventListener("click", () => { dirty = true; });

  AdminInsertImage.wireButton("page-body", { editor: getEditor });
  AdminEditorUtils.mountFigureCaptionsPanel(sidebar, { editor: getEditor });
  AdminShortcodeHelp.mountFormattingReference(sidebar);

  const actions = element("div", "admin-form-actions");
  const save = element("button", "admin-btn admin-btn--primary", "Save and publish");
  save.type = "button";
  const view = element("a", "admin-btn admin-btn--ghost", "View page");
  view.href = key === "home" ? "/" : "/about.html";
  view.target = "_blank";
  view.rel = "noopener";
  actions.append(save, view);
  const status = element("p");
  status.setAttribute("role", "status");
  main.append(actions, status);

  save.addEventListener("click", async () => {
    if (!editor || editor.error) {
      status.textContent = "The editor did not load. Reload the page before saving.";
      return;
    }
    if (editor.isEmpty()) {
      status.textContent = "The page is empty, so it was not saved.";
      return;
    }
    save.disabled = true;
    status.textContent = "Saving…";
    try {
      await Admin.api.put(`/site-pages/${key}`, {
        page_content: editor.getValue(),
        ai_uses: aiUses.getValue(),
        ai_parts: aiHighlight.getParts(),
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
