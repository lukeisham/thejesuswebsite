/**
 * The MMDD editor page, admin/diagrams/mmdd.html: the subfields, and the choice
 * of the diagram to open. It draws no diagram. It leaves the loaded diagram in
 * the `mmdd-diagram` element and announces it with a `mmdd:loaded` event there,
 * which is where the drawing module attaches.
 *
 * It reads the classic-script globals `AdminLayout` and `AdminAuth`, and relies
 * on admin-toasts.js for `showToast`.
 *
 * @module admin-mmdd-page
 */

import { listSubfields, loadDiagram, saveSubfield, deleteSubfield } from "./admin-mmdd-data.js";

const FIELDS = [
  ["key", "Key", "text"],
  ["title", "Title", "text"],
  ["x", "x", "number"],
  ["y", "y", "number"],
  ["z", "z", "number"],
];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, text, onClick) {
  const node = element("button", `admin-btn admin-btn--sm ${className}`, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

// A blank box must not read as 0, which is a real coordinate.
const wholeNumber = (text) => (/^-?\d+$/.test(text.trim()) ? Number(text) : null);

async function attempt(action, failure) {
  try {
    await action();
  } catch (error) {
    console.warn(`admin-mmdd-page: ${failure}`, error);
    window.showToast?.(`${failure}: ${error.message}`, "error");
  }
}

/**
 * Build the page in `main`.
 *
 * @param {HTMLElement} main
 * @returns {Promise<void>}
 */
export async function startPage(main) {
  const list = element("div", "admin-form-card");
  const diagram = element("div", "admin-form-card");
  const status = element("p", "", "Open a subfield to load its diagram.");
  diagram.id = "mmdd-diagram";
  diagram.append(status);
  main.replaceChildren(list, diagram);

  const open = async (key) => {
    const data = await loadDiagram(key);
    status.textContent = `${data.subfield.title}: ${data.nodes.length} placed, ${data.unplaced.length} not placed, ${data.links.length} links.`;
    diagram.dispatchEvent(new CustomEvent("mmdd:loaded", { detail: data }));
  };

  // A row with no subfield is the blank one that adds a subfield.
  const row = (subfield) => {
    const form = element("div", "admin-mmdd-row");
    const boxes = Object.fromEntries(
      FIELDS.map(([name, label, type]) => {
        const box = element("input", "admin-input");
        box.type = type;
        box.placeholder = label;
        box.setAttribute("aria-label", label);
        box.value = String(subfield?.[name] ?? "");
        box.readOnly = name === "key" && Boolean(subfield);
        return [name, box];
      }),
    );
    const save = () =>
      attempt(async () => {
        draw(
          await saveSubfield({
            key: boxes.key.value.trim(),
            title: boxes.title.value,
            x: wholeNumber(boxes.x.value),
            y: wholeNumber(boxes.y.value),
            z: wholeNumber(boxes.z.value),
          }),
        );
        window.showToast?.("Subfield saved.", "success");
      }, "The subfield was not saved");
    form.append(...Object.values(boxes), button("admin-btn--secondary", subfield ? "Save" : "Add", save));
    if (subfield) {
      form.append(
        button("admin-btn--ghost", "Open", () => attempt(() => open(subfield.key), "The diagram did not load")),
        button("admin-btn--danger", "Delete", () =>
          attempt(async () => {
            await deleteSubfield(subfield.key);
            draw(await listSubfields());
          }, "The subfield was not deleted"),
        ),
      );
    }
    return form;
  };

  function draw(subfields) {
    list.replaceChildren(
      element("div", "admin-form-card__title", "Subfields: key, title, then x, y, z in the whole diagram"),
      ...subfields.map(row),
      row(null),
    );
  }

  await attempt(async () => draw(await listSubfields()), "The subfields did not load");
}

const main = document.getElementById("mmdd-main");
if (main) {
  const shell = document.getElementById("admin-shell");
  AdminLayout.injectSidebar(shell, "mmdd");
  AdminLayout.injectTopbar(shell, "MMDD Editor", null, null);
  AdminAuth.requireSession().then((ok) => {
    if (ok) startPage(main);
    else main.textContent = "Session required. Please sign in.";
  });
}
