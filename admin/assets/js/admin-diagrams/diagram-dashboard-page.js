/**
 * The diagram dashboard, admin/diagrams/pictures.html: the choice of diagram and
 * the preview, beside the panel for what is selected (diagram-dashboard-panel.js),
 * the finder (diagram-dashboard-list.js) and the highlight sequence. A click in
 * the preview selects what was clicked. A save is live on the public page at
 * once. The sequence is what frontend/assets/js/diagram-picture/diagram-sequence.js
 * steps through.
 *
 * It reads the classic-script globals `AdminLayout` and `AdminAuth`, and relies
 * on admin-toasts.js for `showToast`.
 *
 * @module admin-diagrams/diagram-dashboard-page
 */

import * as api from "./diagram-dashboard-data.js";
import { mountPreview } from "./diagram-dashboard-preview.js";
import { mountPanel } from "./diagram-dashboard-panel.js";
import { mountList } from "./diagram-dashboard-list.js";
import { button, element } from "./diagram-dashboard-dom.js";
import { partName } from "./diagram-dashboard-names.js";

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
 * @param {{data?: typeof api, preview?: typeof mountPreview, toast?: Function,
 *   ask?: (message: string) => boolean}} [parts] - Replaced by tests.
 * @returns {Promise<void>}
 */
export async function startDashboard(main, {
  data = api,
  preview = mountPreview,
  toast = (...args) => window.showToast?.(...args),
  ask = (message) => window.confirm(message),
} = {}) {
  let diagram = null;
  let records = [];
  let keys = [];
  // Every line of the page, with the parts that hold it.
  let pageLines = [];
  // What the panel shows: a part `{key, shape?, x?…}` or a loose line `{line}`.
  let chosen = null;

  const chooser = element("div", "admin-diagram-dash__toolbar");
  const tools = element("div", "admin-diagram-dash__toolbar");
  const frame = element("iframe", "admin-diagram-dash__frame");
  frame.title = "Diagram preview";
  const sequenceList = element("ol", "admin-diagram-dash__steps");
  const sequence = element("div", "admin-form-card");
  sequence.append(element("div", "admin-form-card__title", "Highlight sequence"), sequenceList);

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

  // Every save reloads the preview and redraws the panel, which drops typing.
  const mayLeave = () => !panel.isDirty() || ask("Discard the changes you have not saved?");

  const saveSteps = (next) => {
    if (!mayLeave()) return;
    return attempt(async () => {
      diagram = await data.saveSequence(diagram.slug, next);
      toast("Sequence saved. The public page shows it now.", "success");
      await refresh();
    }, "The sequence was not saved");
  };

  const panel = mountPanel({
    refuse: (message) => toast(message, "error"),
    save: (lines, part) => {
      if (lines.length === 0 && !part) return toast("Nothing was changed.", "info");
      return attempt(async () => {
        for (const { key, body } of lines) diagram = await data.saveText(diagram.slug, key, body);
        if (part) {
          diagram = await data.savePart(diagram.slug, chosen.key, part);
          chosen = { key: chosen.key };
        }
        toast("Saved. The public page shows it now.", "success");
        await refresh();
      }, "The change was not saved");
    },
    resetLine: (key) => {
      if (!mayLeave()) return;
      return attempt(async () => {
        diagram = await data.saveText(diagram.slug, key, "");
        toast("The page's own words are back.", "success");
        await refresh();
      }, "The line was not restored");
    },
    resetPart: (shape) =>
      attempt(async () => {
        diagram = await data.resetPart(diagram.slug, chosen.key);
        chosen = shape === "drawn" ? { key: chosen.key } : null;
        toast(shape === "drawn" ? "Label and highlight reset." : "Deleted.", "success");
        await refresh();
      }, "The part was not changed"),
    toggleStep: () => {
      const steps = stepKeys();
      return saveSteps(steps.includes(chosen.key) ? steps.filter((key) => key !== chosen.key) : [...steps, chosen.key]);
    },
  });

  const list = mountList({
    onPart: (key) => select({ key }, { reveal: true }),
    onLine: (line) => select({ line }, { reveal: true }),
  });

  const side = element("div", "admin-diagram-dash__side");
  side.append(panel.card, list.card, sequence);
  const columns = element("div", "admin-diagram-dash__columns");
  columns.append(frame, side);
  main.replaceChildren(chooser, tools, columns);

  const moved = (steps, from, to) => {
    const next = [...steps];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  };

  const drawSequence = () => {
    const steps = stepKeys();
    if (steps.length === 0) {
      sequenceList.replaceChildren(element("li", "", "No steps. Select a part, then add it."));
      return;
    }
    sequenceList.replaceChildren(
      ...steps.map((key, index) => {
        const name = partName(key, pageLines, diagram.parts);
        const up = button("admin-btn--ghost", "↑", () => saveSteps(moved(steps, index, index - 1)));
        up.setAttribute("aria-label", `Move ${name} earlier`);
        up.disabled = index === 0;
        const down = button("admin-btn--ghost", "↓", () => saveSteps(moved(steps, index, index + 1)));
        down.setAttribute("aria-label", `Move ${name} later`);
        down.disabled = index === steps.length - 1;
        const remove = button("admin-btn--ghost", "✕", () => saveSteps(steps.filter((other) => other !== key)));
        remove.setAttribute("aria-label", `Remove ${name} from the sequence`);
        const item = element("li", "admin-diagram-dash__step");
        item.append(button("admin-btn--ghost", `${index + 1}. ${name}`, () => select({ key }, { reveal: true })), up, down, remove);
        return item;
      }),
    );
  };

  const drawList = () => {
    list.show(
      {
        parts: keys.map((key) => {
          const name = partName(key, pageLines, diagram.parts);
          return {
            key,
            name: savedPart(key) ? `${name} • changed` : name,
            words: pageLines.filter((line) => line.parts.includes(key)).map((line) => line.words).join(" "),
          };
        }),
        lines: pageLines.filter((line) => line.parts.length === 0),
      },
      chosen?.key ?? chosen?.line ?? null,
    );
  };

  const drawPanel = () =>
    panel.draw({
      chosen,
      diagram,
      records,
      lines: pageLines,
      inSequence: Boolean(chosen?.key) && stepKeys().includes(chosen.key),
    });

  // `line` is the clicked line. A second click inside the selected part only
  // moves the cursor, so that nothing typed is lost.
  function select(next, { line = next?.line ?? null, reveal = false } = {}) {
    const same = next?.key !== undefined && next.key === chosen?.key;
    if (!same) {
      if (!mayLeave()) return;
      chosen = next;
      drawPanel();
    }
    view.select(chosen?.key ?? null, line, reveal);
    drawList();
    if (line) panel.focusLine(line);
  }

  const view = preview(frame, {
    onParts: (found) => {
      keys = found;
    },
    onLines: (lines) => {
      pageLines = lines;
      if (!diagram) return;
      drawList();
      drawSequence();
      if (!panel.isDirty()) drawPanel();
    },
    onSelect: (key, line) => select({ key }, { line }),
    onLine: (line) => select({ line }),
    onDraw: (part) => {
      draw(null);
      select({ key: `part-${Date.now().toString(36)}`, ...part });
    },
  });

  // Draw box and Place pin end after one shape. aria-pressed shows the mode.
  const modes = [["box", "Draw box"], ["pin", "Place pin"]].map(([mode, text]) => {
    const node = button("admin-btn--secondary", text, () => draw(node.getAttribute("aria-pressed") === "true" ? null : mode));
    node.setAttribute("data-mode", mode);
    node.setAttribute("aria-pressed", "false");
    return node;
  });
  function draw(mode) {
    view.setMode(mode);
    for (const node of modes) node.setAttribute("aria-pressed", String(node.getAttribute("data-mode") === mode));
  }
  tools.append(element("span", "admin-diagram-dash__note", "Click anything in the preview to edit it. To mark a new spot:"), ...modes);

  async function refresh() {
    view.show(await data.loadPage(diagram.slug));
    drawSequence();
    drawList();
    drawPanel();
  }

  const open = (slug) => {
    if (!mayLeave()) return;
    return attempt(async () => {
      diagram = await data.loadDiagram(slug);
      chosen = null;
      keys = [];
      pageLines = [];
      view.select(null, null);
      for (const node of chooser.children) node.setAttribute("aria-pressed", String(node.getAttribute("data-slug") === slug));
      await refresh();
    }, "The diagram did not load");
  };

  await attempt(async () => {
    const [diagrams, allRecords] = await Promise.all([data.listDiagrams(), data.listRecords()]);
    records = allRecords;
    chooser.replaceChildren(
      ...diagrams.map(({ slug, title }) => {
        const node = button("admin-btn--secondary", title, () => open(slug));
        node.setAttribute("data-slug", slug);
        return node;
      }),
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
