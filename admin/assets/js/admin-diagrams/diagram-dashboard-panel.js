/**
 * The "You are editing" panel of the diagram dashboard: everything about the one
 * part or line that is selected, with one Save for all of it.
 *
 * diagram-dashboard-page.js mounts it and makes the requests. Its record list
 * comes from GET /evidence/admin.
 *
 * @module admin-diagrams/diagram-dashboard-panel
 */

import { button, element, field, option } from "./diagram-dashboard-dom.js";
import { partKind, partName } from "./diagram-dashboard-names.js";

// api/routes/diagrams.js sets the same limits.
const TITLE_LIMIT = 80;
const TEXT_LIMIT = 600;

const COORDINATES = { box: ["x", "y", "width", "height"], pin: ["x", "y"], drawn: [] };
const HIGHLIGHTS = [["", "As drawn"], ["1", "On"], ["0", "Off"]];
const RECORD_LIMIT = 50;

/**
 * @param {{save: (lines: Array<{key: string, body: string}>, part: object|null) => void,
 *   resetLine: (key: string) => void, resetPart: (shape: string) => void,
 *   toggleStep: () => void, refuse: (message: string) => void}} handlers
 * @returns {{card: HTMLElement, draw: (model: {chosen: object|null, diagram: object|null,
 *   records: object[], lines: object[], inSequence: boolean}) => void,
 *   isDirty: () => boolean, focusLine: (key: string) => void}}
 */
export function mountPanel({ save, resetLine, resetPart, toggleStep, refuse }) {
  const card = element("div", "admin-form-card admin-diagram-dash__panel");
  let dirty = false;
  let boxes = new Map();

  const heading = (name, kind) => [
    element("div", "admin-diagram-dash__eyebrow", "You are editing"),
    element("div", "admin-form-card__title", name),
    element("p", "admin-diagram-dash__note", kind),
  ];

  const section = (title, ...nodes) => {
    const node = element("div", "admin-diagram-dash__section");
    node.append(element("div", "admin-diagram-dash__section-title", title), ...nodes);
    return node;
  };

  const lineField = (line, label, onChange) => {
    // A line of the drawing is short; a line of the key is a sentence or more.
    const box = line.inKey ? element("textarea", "admin-textarea") : element("input", "admin-input");
    box.maxLength = TEXT_LIMIT;
    box.value = line.words;
    box.addEventListener("input", onChange);
    boxes.set(line.key, [line, box]);
    const reset = button("admin-btn--ghost", "Restore", () => resetLine(line.key));
    reset.setAttribute("aria-label", `Restore the page's words for: ${line.words}`);
    reset.setAttribute("title", "Bring back the original words");
    const node = element("div", "admin-diagram-dash__line");
    node.append(field(label, box), reset);
    return node;
  };

  // Null when a box is empty: only Restore may bring the page's words back.
  const changedLines = () => {
    const changed = [...boxes.values()].filter(([line, box]) => box.value.trim() !== line.words);
    if (changed.some(([, box]) => !box.value.trim())) {
      refuse("A line cannot be empty. To bring back its words, use Restore.");
      return null;
    }
    return changed.map(([line, box]) => ({ key: line.key, body: box.value }));
  };

  const saveButton = (onClick) => {
    const node = button("admin-btn--primary", "Save changes", onClick);
    node.disabled = !dirty;
    return node;
  };

  const drawLine = (line) => {
    let saveNode;
    const node = lineField(line, "Words", () => {
      dirty = true;
      saveNode.disabled = false;
    });
    saveNode = saveButton(() => {
      const lines = changedLines();
      if (lines) save(lines, null);
    });
    const name = line.words.length > 60 ? `${line.words.slice(0, 60)}…` : line.words;
    const actions = element("div", "admin-diagram-dash__actions");
    actions.append(saveNode);
    card.replaceChildren(...heading(name, line.inKey ? "A line of the key, which the page hides" : "A line of words"), node, actions);
  };

  const drawPart = ({ chosen, diagram, records, lines, inSequence }) => {
    const saved = diagram.parts.find((part) => part.element_key === chosen.key);
    const shape = chosen.shape ?? saved?.shape ?? "drawn";
    const isNew = !saved && shape !== "drawn";
    const link = diagram.records.find((record) => record.element_key === chosen.key);
    const held = lines.filter((line) => line.parts.includes(chosen.key));
    let saveNode;
    const touched = () => {
      dirty = true;
      saveNode.disabled = false;
    };
    const watch = (control, type = "input") => {
      control.addEventListener(type, touched);
      return control;
    };

    const search = element("input", "admin-input");
    search.type = "search";
    const record = watch(element("select", "admin-select"), "change");
    const fillRecords = () => {
      const wanted = search.value?.trim().toLowerCase() ?? "";
      const current = record.value || String(link?.evidence_id ?? "");
      const matches = records.filter((item) => item.title.toLowerCase().includes(wanted)).slice(0, RECORD_LIMIT);
      const linked = records.find((item) => String(item.id) === current);
      if (linked && !matches.includes(linked)) matches.unshift(linked);
      record.replaceChildren(
        option("", "No record"),
        ...matches.map((item) => option(String(item.id), item.published_draft ? item.title : `${item.title} (draft)`)),
      );
      record.value = current;
    };
    search.addEventListener("input", fillRecords);
    fillRecords();

    const title = watch(element("input", "admin-input"));
    title.maxLength = TITLE_LIMIT;
    title.value = saved?.label_title ?? "";
    const text = watch(element("textarea", "admin-textarea"));
    text.maxLength = TEXT_LIMIT;
    text.rows = 3;
    text.value = saved?.label_text ?? "";
    const highlight = watch(element("select", "admin-select"), "change");
    highlight.replaceChildren(...HIGHLIGHTS.map(([value, label]) => option(value, label)));
    highlight.value = String(saved?.highlight ?? "");
    const place = Object.fromEntries(
      COORDINATES[shape].map((name) => {
        const box = watch(element("input", "admin-input"));
        box.type = "number";
        box.value = String(chosen[name] ?? saved?.[name] ?? "");
        return [name, box];
      }),
    );

    const settings = () => ({
      shape,
      ...Object.fromEntries(Object.entries(place).map(([name, box]) => [name, Number(box.value)])),
      label_title: title.value,
      label_text: text.value,
      highlight: highlight.value === "" ? null : Number(highlight.value),
      evidence_id: record.value ? Number(record.value) : null,
    });
    const before = JSON.stringify(settings());
    dirty = isNew;

    const onDrawing = held.filter((line) => !line.inKey);
    const inKey = held.filter((line) => line.inKey);
    const words = [];
    if (onDrawing.length) {
      let count = 0;
      const label = (line) => (/^\d+$/.test(line.words) ? "Number on the disc" : `Line ${(count += 1)}`);
      words.push(section("Words on the drawing", ...onDrawing.map((line) => lineField(line, label(line), touched))));
    }
    // The pop-up of the "?" pointer reads the part's lines of the key. A saved
    // label replaces those lines, and the page then reports none, so a part has
    // one pair of boxes or the other, never both.
    const popup = section(
      "Pop-up on hover (the ? pointer)",
      ...(inKey.length
        ? [
            element("p", "admin-diagram-dash__note", "Screen readers and search engines read these words too."),
            ...inKey.map((line, index) => lineField(line, index === 0 ? "Pop-up title" : "Pop-up text", touched)),
          ]
        : [field("Pop-up title", title), field("Pop-up text", text)]),
    );

    saveNode = saveButton(() => {
      const changed = changedLines();
      if (!changed) return;
      const next = settings();
      save(changed, isNew || JSON.stringify(next) !== before ? next : null);
    });
    const actions = element("div", "admin-diagram-dash__actions");
    actions.append(saveNode);
    // A new box or pin has no place in the sequence until it is saved.
    if (!isNew) {
      actions.append(button("admin-btn--secondary", inSequence ? "Remove from sequence" : "Add to sequence", toggleStep));
    }
    if (saved) {
      actions.append(button("admin-btn--danger", shape === "drawn" ? "Reset label and highlight" : "Delete", () => resetPart(shape)));
    }

    const placeNodes = Object.entries(place).map(([name, box]) => field(name, box));
    const placeGrid = element("div", "admin-diagram-dash__place");
    placeGrid.append(...placeNodes);

    card.replaceChildren(
      ...heading(partName(chosen.key, lines, diagram.parts), `${partKind(chosen.key, shape)} · ${chosen.key}`),
      ...words,
      popup,
      section("Record it opens", field("Find a record", search), field("Record", record)),
      section("Highlight", field("Highlight", highlight), ...(placeNodes.length ? [placeGrid] : [])),
      actions,
    );
  };

  return {
    card,
    draw(model) {
      dirty = false;
      boxes = new Map();
      const { chosen, lines } = model;
      const line = chosen && !chosen.key ? lines.find((item) => item.key === chosen.line) : null;
      if (chosen?.key) drawPart(model);
      else if (line) drawLine(line);
      else {
        card.replaceChildren(
          element("div", "admin-form-card__title", "Nothing selected"),
          element("p", "admin-diagram-dash__note", "Click a word or a part in the preview, or find it below."),
        );
      }
    },
    isDirty: () => dirty,
    focusLine(key) {
      boxes.get(key)?.[1].focus?.();
    },
  };
}
