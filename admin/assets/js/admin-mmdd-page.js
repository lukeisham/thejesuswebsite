/**
 * The MMDD editor page, admin/diagrams/mmdd.html: the public switch, the
 * subfields with their diagram files, and the choice of the diagram to open. It
 * draws no diagram. It announces a loaded diagram with a `mmdd:loaded` event on
 * the `mmdd-diagram` element, where admin-mmdd-canvas.js draws it.
 *
 * It reads the classic-script globals `AdminLayout` and `AdminAuth`, and relies
 * on admin-toasts.js for `showToast`.
 *
 * @module admin-mmdd-page
 */

import * as data from "./admin-mmdd-data.js";
import { mountCanvas } from "./admin-mmdd-canvas.js";

const { listSubfields, loadDiagram, saveSubfield, deleteSubfield } = data;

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
  const visibility = element("div", "admin-form-card");
  main.replaceChildren(visibility, list, diagram);

  let canvas = null;
  diagram.addEventListener("mmdd:loaded", (event) => {
    canvas?.destroy();
    canvas = mountCanvas(diagram, event.detail, { scene: window.AdminMmddScene, api: data, toast: window.showToast });
  });

  const open = async (key) => {
    const data = await loadDiagram(key);
    status.textContent = `${data.subfield.title}: ${data.nodes.length} placed, ${data.unplaced.length} not placed, ${data.links.length} links.`;
    diagram.dispatchEvent(new CustomEvent("mmdd:loaded", { detail: data }));
  };

  // The browser's own picker; the server checks what the file holds.
  const pickFile = (key) => {
    const picker = element("input");
    picker.type = "file";
    picker.accept = "application/json,.json";
    picker.addEventListener("change", () =>
      attempt(async () => {
        const artwork = JSON.parse(await picker.files[0].text());
        draw(await data.uploadArtwork(key, artwork));
        await open(key);
        window.showToast?.("Diagram uploaded.", "success");
      }, "The diagram was not uploaded"),
    );
    picker.click();
  };

  const download = async (key) => {
    const link = element("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify((await loadDiagram(key)).artwork, null, 2)], { type: "application/json" }));
    link.download = `${key}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const drawVisibility = (visible) => {
    const label = element("label", "admin-mmdd-row");
    const box = element("input");
    box.type = "checkbox";
    box.checked = visible;
    box.addEventListener("change", () =>
      attempt(async () => {
        drawVisibility(await data.setVisibility(box.checked));
      }, "The setting was not saved"),
    );
    label.append(box, element("span", "", "Show Pathways to the public"));
    visibility.replaceChildren(label);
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
      form.append(button("admin-btn--secondary", "Upload diagram", () => pickFile(subfield.key)));
      if (subfield.has_artwork) {
        form.append(
          button("admin-btn--ghost", "Download", () => attempt(() => download(subfield.key), "The diagram did not download")),
          button("admin-btn--danger", "Remove diagram", () =>
            attempt(async () => {
              draw(await data.removeArtwork(subfield.key));
              await open(subfield.key);
            }, "The diagram was not removed"),
          ),
        );
      }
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

  await attempt(async () => {
    draw(await listSubfields());
    drawVisibility(await data.readVisibility());
  }, "The subfields did not load");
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
