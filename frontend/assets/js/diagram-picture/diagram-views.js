/**
 * The views and labels of a visual diagram (setup/STYLE_GUIDE/diagrams.md
 * §16.3). A button chooses the direction or the state, and the picture of that
 * view loads. api/scripts/diagrams/build-jerusalem.js draws the pictures and
 * writes jerusalem-labels.js; the words of each label come from the key in the
 * page's text, so each is written once.
 *
 * @module diagram-picture/diagram-views
 */
import { PICTURE_VERSION, VIEW_POINTS } from "./jerusalem-labels.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const PICTURES = "/assets/images/diagrams/jerusalem/";
// The edges of the two label columns, and the room each label takes. They match
// FRAME in build-jerusalem.js, which keeps the city between the columns.
const COLUMN = { left: 400, right: 1600, top: 60, bottom: 1240, gap: 78 };

/**
 * Where each label goes: half in each column, in the order of their points, with
 * room between them.
 *
 * @param {Array<[number, number]>} points - one for each place, in key order
 * @returns {Array<{number: number, x: number, y: number, side: "left"|"right", labelY: number}>}
 */
export function layoutLabels(points) {
  const placed = points.map(([x, y], index) => ({ number: index + 1, x, y }));
  const byX = [...placed].sort((a, b) => a.x - b.x);
  const half = Math.ceil(byX.length / 2);
  for (const [side, column] of [["left", byX.slice(0, half)], ["right", byX.slice(half)]]) {
    column.sort((a, b) => a.y - b.y);
    let floor = COLUMN.top;
    for (const label of column) {
      label.side = side;
      label.labelY = Math.max(label.y, floor);
      floor = label.labelY + COLUMN.gap;
    }
    // Push back up whatever ran past the bottom.
    let ceiling = COLUMN.bottom;
    for (const label of [...column].reverse()) {
      label.labelY = Math.min(label.labelY, ceiling);
      ceiling = label.labelY - COLUMN.gap;
    }
  }
  return placed;
}

function element(name, attributes, text) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
}

function drawLabels(layer, points, words) {
  layer.replaceChildren();
  for (const label of layoutLabels(points)) {
    const left = label.side === "left";
    const edge = left ? COLUMN.left : COLUMN.right;
    const elbow = left ? edge + 30 : edge - 30;
    const textX = left ? edge - 8 : edge + 8;
    const anchor = left ? "end" : "start";
    const { name, note } = words[label.number - 1];
    layer.append(
      element("path", { class: "diagram-leader", d: `M${edge} ${label.labelY}H${elbow}L${label.x} ${label.y}` }),
      element("circle", { class: "diagram-pin", cx: label.x, cy: label.y, r: 13 }),
      element("text", { class: "diagram-pin__number", x: label.x, y: label.y + 5 }, String(label.number)),
      element("text", { class: "diagram-callout", x: textX, y: label.labelY, "text-anchor": anchor }, `${label.number}. ${name}`),
      element("text", { class: "diagram-callout__note", x: textX, y: label.labelY + 27, "text-anchor": anchor }, note),
    );
  }
}

/**
 * @param {HTMLElement} tools - holds the `data-view-direction` and `data-view-state` buttons
 * @param {SVGSVGElement} svg - holds the `<image>` and the `data-layer="labels"` group
 * @param {HTMLElement} key - the key section, one `li` with `data-note` for each place
 * @returns {void}
 */
export function setupDiagramViews(tools, svg, key) {
  const image = svg.querySelector("image");
  const layer = svg.querySelector('[data-layer="labels"]');
  const words = [...key.querySelectorAll("li[data-note]")].map((item) => ({
    name: item.querySelector("strong").textContent,
    note: item.getAttribute("data-note"),
  }));
  const chosen = { direction: "south", state: "enclosed" };

  const show = () => {
    const view = `${chosen.direction}-${chosen.state}`;
    const points = VIEW_POINTS[view];
    if (!points || points.length !== words.length) {
      console.warn("diagram-views: the labels do not match the key for", view);
      return;
    }
    image.setAttribute("href", `${PICTURES}${view}.svg?v=${PICTURE_VERSION}`);
    drawLabels(layer, points, words);
  };

  tools.addEventListener("click", (event) => {
    const button = event.target.closest("[data-view-direction], [data-view-state]");
    if (!button) return;
    const part = button.hasAttribute("data-view-direction") ? "direction" : "state";
    chosen[part] = button.getAttribute(`data-view-${part}`);
    for (const other of tools.querySelectorAll(`[data-view-${part}]`)) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    show();
  });
  image.addEventListener("error", () => {
    tools.querySelector('[role="status"]').textContent = "This view could not load.";
  });
  show();
}
