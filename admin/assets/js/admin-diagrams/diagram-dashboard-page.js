/**
 * The diagram dashboard, admin/diagrams/pictures.html: the choice of diagram,
 * the preview, the highlight sequence, the list of its parts, the form for one
 * part and the words card (diagram-dashboard-words.js). The part form also holds
 * the drawn and key lines of its part, as the preview reports them. A save is live on the public page at once. The sequence is what
 * frontend/assets/js/diagram-picture/diagram-sequence.js steps through.
 *
 * It reads the classic-script globals `AdminLayout` and `AdminAuth`, and relies
 * on admin-toasts.js for `showToast`.
 *
 * @module admin-diagrams/diagram-dashboard-page
 */

import * as api from "./diagram-dashboard-data.js";
import { mountPreview } from "./diagram-dashboard-preview.js";
import { mountWordsCard } from "./diagram-dashboard-words.js";

const COORDINATES = { box: ["x", "y", "width", "height"], pin: ["x", "y"], drawn: [] };
const HIGHLIGHTS = [["", "As drawn"], ["1", "On"], ["0", "Off"]];
const RECORD_LIMIT = 50;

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

function option(value, text) {
  const node = element("option", "", text);
  node.value = value;
  return node;
}

function field(text, control) {
  const node = element("label", "admin-form-group");
  node.append(element("span", "admin-form-group__label", text), control);
  return node;
}

// The two diagrams this page cannot edit. The site answers the Jerusalem page
// with a 404 while it is a draft (deploy/nginx.conf), so there is nothing to
// preview. The thematic diagram is the Arbor tree, which has its own editor.
function otherDiagrams() {
  const jerusalem = button("admin-btn--secondary", "Jerusalem, AD 30 (draft, not editable yet)", () => {});
  jerusalem.disabled = true;
  const thematic = element("a", "admin-btn admin-btn--sm admin-btn--secondary", "Thematic (opens Arbor)");
  thematic.href = "arbor.html";
  return [jerusalem, thematic];
}

/**
 * Build the dashboard in `main`.
 *
 * @param {HTMLElement} main
 * @param {{data?: typeof api, preview?: typeof mountPreview, toast?: Function}} [parts] - Replaced by tests.
 * @returns {Promise<void>}
 */
export async function startDashboard(main, { data = api, preview = mountPreview, toast = (...args) => window.showToast?.(...args) } = {}) {
  let diagram = null;
  let records = [];
  let keys = [];
  // Every line of the page, with the parts that hold it.
  let pageLines = [];
  // The part in the form: its key, and the shape and place when it is new.
  let chosen = null;

  const chooser = element("div", "admin-diagram-dash__toolbar");
  const tools = element("div", "admin-diagram-dash__toolbar");
  const frame = element("iframe", "admin-diagram-dash__frame");
  frame.title = "Diagram preview";
  const sequenceList = element("ol", "admin-diagram-dash__steps");
  const sequence = element("div", "admin-form-card");
  sequence.append(element("div", "admin-form-card__title", "Highlight sequence"), sequenceList);
  const partList = element("div", "admin-diagram-dash__parts");
  const form = element("div", "admin-form-card");
  // Filled apart from the form, because the lines arrive after the frame loads.
  const lineFields = element("div");
  const side = element("div", "admin-diagram-dash__side");
  const words = mountWordsCard({
    toast,
    onChoose: (key) => view.selectLine(key),
    save: async (key, body) => {
      diagram = await data.saveText(diagram.slug, key, body);
      await refresh();
    },
  });
  side.append(words.card, sequence, partList, form);
  const columns = element("div", "admin-diagram-dash__columns");
  columns.append(frame, side);
  main.replaceChildren(chooser, tools, columns);

  const attempt = async (action, failure) => {
    try {
      await action();
    } catch (error) {
      console.warn(`diagram-dashboard: ${failure}`, error);
      toast(`${failure}: ${error.message}`, "error", { details: error.message });
    }
  };

  const savedPart = (key) => diagram.parts.find((part) => part.element_key === key);

  const stepKeys = () =>
    diagram.parts
      .filter((part) => part.step_number !== null && part.step_number !== undefined)
      .sort((a, b) => a.step_number - b.step_number)
      .map((part) => part.element_key);

  const saveSteps = (keys) =>
    attempt(async () => {
      diagram = await data.saveSequence(diagram.slug, keys);
      toast("Sequence saved. The public page shows it now.", "success");
      await refresh();
    }, "The sequence was not saved");

  const moved = (keys, from, to) => {
    const next = [...keys];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  };

  const drawSequence = () => {
    const keys = stepKeys();
    if (keys.length === 0) {
      sequenceList.replaceChildren(element("li", "", "No steps. Select a part, then add it."));
      return;
    }
    sequenceList.replaceChildren(
      ...keys.map((key, index) => {
        const name = savedPart(key)?.label_title;
        const up = button("admin-btn--ghost", "↑", () => saveSteps(moved(keys, index, index - 1)));
        up.setAttribute("aria-label", `Move ${key} earlier`);
        up.disabled = index === 0;
        const down = button("admin-btn--ghost", "↓", () => saveSteps(moved(keys, index, index + 1)));
        down.setAttribute("aria-label", `Move ${key} later`);
        down.disabled = index === keys.length - 1;
        const remove = button("admin-btn--ghost", "✕", () => saveSteps(keys.filter((other) => other !== key)));
        remove.setAttribute("aria-label", `Remove ${key} from the sequence`);
        const item = element("li", "admin-diagram-dash__step");
        item.append(
          button("admin-btn--ghost", `${index + 1}. ${name ? `${name} (${key})` : key}`, () => select({ key })),
          up,
          down,
          remove,
        );
        return item;
      }),
    );
  };

  const drawLines = () => {
    const boxes = pageLines
      .filter((line) => line.parts.includes(chosen?.key))
      .map((line) => {
        // A key line is a sentence or more.
        const box = line.inKey ? element("textarea", "admin-textarea") : element("input", "admin-input");
        // api/routes/diagrams.js sets the same limit.
        box.maxLength = 600;
        box.value = line.words;
        return [line, box];
      });
    if (boxes.length === 0) {
      lineFields.replaceChildren(element("p", "", "No words in this part. Use Words for other lines."));
      return;
    }
    const saveWords = () =>
      attempt(async () => {
        const changed = boxes.filter(([line, box]) => box.value.trim() !== line.words);
        if (changed.length === 0) return toast("No line was changed.", "info");
        // An empty body restores the page's words, which only Reset may ask for.
        if (changed.some(([, box]) => !box.value.trim())) {
          return toast("A line cannot be empty. To restore it, use Reset in the Words card.", "error");
        }
        for (const [line, box] of changed) diagram = await data.saveText(diagram.slug, line.key, box.value);
        toast("Saved. The public page shows it now.", "success");
        await refresh();
      }, "The words were not saved");
    lineFields.replaceChildren(
      element("div", "admin-form-group__label", "Words on the drawing and in the key"),
      ...boxes.map(([line, box], index) => field(line.inKey ? "Key line" : `Line ${index + 1}`, box)),
      button("admin-btn--primary", "Save words", saveWords),
    );
  };

  const drawForm = () => {
    if (!chosen) {
      form.replaceChildren(element("p", "", "Select a part, or draw a box or place a pin."));
      return;
    }
    const saved = savedPart(chosen.key);
    const shape = chosen.shape ?? saved?.shape ?? "drawn";
    const link = diagram.records.find((record) => record.element_key === chosen.key);

    const search = element("input", "admin-input");
    search.type = "search";
    const record = element("select", "admin-select");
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

    const title = element("input", "admin-input");
    title.maxLength = 80;
    title.value = saved?.label_title ?? "";
    const text = element("textarea", "admin-textarea");
    text.maxLength = 600;
    text.rows = 4;
    text.value = saved?.label_text ?? "";
    const highlight = element("select", "admin-select");
    highlight.replaceChildren(...HIGHLIGHTS.map(([value, label]) => option(value, label)));
    highlight.value = String(saved?.highlight ?? "");

    const boxes = Object.fromEntries(
      COORDINATES[shape].map((name) => {
        const box = element("input", "admin-input");
        box.type = "number";
        box.value = String(chosen[name] ?? saved?.[name] ?? "");
        return [name, box];
      }),
    );
    const place = element("div", "admin-diagram-dash__place");
    place.append(...Object.entries(boxes).map(([name, box]) => field(name, box)));

    const save = () =>
      attempt(async () => {
        diagram = await data.savePart(diagram.slug, chosen.key, {
          shape,
          ...Object.fromEntries(Object.entries(boxes).map(([name, box]) => [name, Number(box.value)])),
          label_title: title.value,
          label_text: text.value,
          highlight: highlight.value === "" ? null : Number(highlight.value),
          evidence_id: record.value ? Number(record.value) : null,
        });
        chosen = { key: chosen.key };
        toast("Saved. The public page shows it now.", "success");
        await refresh();
      }, "The part was not saved");

    const reset = () =>
      attempt(async () => {
        diagram = await data.resetPart(diagram.slug, chosen.key);
        chosen = shape === "drawn" ? { key: chosen.key } : null;
        toast(shape === "drawn" ? "Back to the page's own words." : "Deleted.", "success");
        await refresh();
      }, "The part was not changed");

    const actions = element("div", "admin-diagram-dash__toolbar");
    actions.append(button("admin-btn--primary", "Save", save));
    // A new box or pin has no place in the sequence until it is saved.
    if (saved || !chosen.shape) {
      const steps = stepKeys();
      const inSequence = steps.includes(chosen.key);
      const next = inSequence ? steps.filter((key) => key !== chosen.key) : [...steps, chosen.key];
      actions.append(button("admin-btn--secondary", inSequence ? "Remove from sequence" : "Add to sequence", () => saveSteps(next)));
    }
    if (saved) actions.append(button("admin-btn--danger", shape === "drawn" ? "Reset words and highlight" : "Delete", reset));
    form.replaceChildren(
      element("div", "admin-form-card__title", chosen.key),
      lineFields,
      field("Find a record", search),
      field("Record", record),
      field("Label title (empty keeps the page's words)", title),
      field("Label text", text),
      field("Highlight", highlight),
      place,
      actions,
    );
    drawLines();
  };

  const drawParts = () => {
    partList.replaceChildren(
      ...keys.map((key) => {
        const item = button("admin-btn--ghost", savedPart(key) ? `${key} • changed` : key, () => select({ key }));
        item.setAttribute("aria-pressed", String(chosen?.key === key));
        return item;
      }),
    );
  };

  function select(part) {
    chosen = part;
    view.select(part?.key ?? null);
    drawParts();
    drawForm();
  }

  const view = preview(frame, {
    onParts: (found) => {
      keys = found;
      if (diagram) drawParts();
    },
    onSelect: (key) => select({ key }),
    onLines: (lines) => {
      pageLines = lines;
      words.show(lines);
      if (chosen) drawLines();
    },
    onLine: (key) => words.choose(key),
    onDraw: (part) => {
      draw(null);
      select({ key: `part-${Date.now().toString(36)}`, ...part });
    },
  });

  // A mode is shown by aria-pressed. Draw box and Place pin end after one shape;
  // Words stays on, and a click then selects a line, not a part.
  const modes = [["box", "Draw box"], ["pin", "Place pin"], ["words", "Words"]].map(([mode, text]) => {
    const node = button("admin-btn--secondary", text, () => draw(node.getAttribute("aria-pressed") === "true" ? null : mode));
    node.setAttribute("data-mode", mode);
    node.setAttribute("aria-pressed", "false");
    return node;
  });
  function draw(mode) {
    view.setMode(mode);
    for (const node of modes) node.setAttribute("aria-pressed", String(node.getAttribute("data-mode") === mode));
  }
  tools.append(...modes);

  async function refresh() {
    view.show(await data.loadPage(diagram.slug));
    drawSequence();
    drawParts();
    drawForm();
  }

  const open = (slug) =>
    attempt(async () => {
      diagram = await data.loadDiagram(slug);
      chosen = null;
      keys = [];
      pageLines = [];
      view.select(null);
      words.choose(null);
      await refresh();
    }, "The diagram did not load");

  await attempt(async () => {
    const [diagrams, allRecords] = await Promise.all([data.listDiagrams(), data.listRecords()]);
    records = allRecords;
    chooser.replaceChildren(
      ...diagrams.map(({ slug, title }) => button("admin-btn--secondary", title, () => open(slug))),
      ...otherDiagrams(),
    );
    if (diagrams.length > 0) await open(diagrams[0].slug);
  }, "The diagrams did not load");
}

const main = document.getElementById("diagram-dashboard");
if (main) {
  const shell = document.getElementById("admin-shell");
  AdminLayout.injectSidebar(shell, "diagrams");
  AdminLayout.injectTopbar(shell, "Diagrams", null, null);
  AdminAuth.requireSession().then((ok) => {
    if (ok) startDashboard(main);
    else main.textContent = "Session required. Please sign in.";
  });
}
