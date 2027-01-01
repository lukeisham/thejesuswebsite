/**
 * What the admin saved about a data diagram: words, highlight, drawn boxes and
 * pins, and the highlight sequence. It reads GET /diagrams/:slug once, changes the drawing and its key,
 * hands the edited lines to diagram-text.js, the record links to diagram-records.js and the sequence, ordered by
 * `step_number`, to diagram-sequence.js. With no saved sequence, and when the
 * read fails, the steps are the drawing's own `data-step` parts, in page order.
 * When the read fails, the page keeps its own drawing and words.
 *
 * diagram-picture.js calls it. admin/assets/js/admin-diagrams/ shows this page
 * in a frame and waits for `data-diagram-ready` on the drawing.
 *
 * @module diagram-picture/diagram-parts
 */
import { getDiagram } from "../api.js";
import { linkDiagramRecords } from "./diagram-records.js";
import { setupSequence } from "./diagram-sequence.js";
import { showSavedTexts } from "./diagram-text.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const PIN_RADIUS = 12;
const HIGHLIGHT_PAD = 6;

// The keys are limited to a-z, 0-9 and "-" by api/routes/diagrams.js, so they
// need no escaping in a selector.
const partElement = (svg, key) => svg.querySelector(`[data-key="${key}"], [data-record="${key}"], [data-band="${key}"]`);

// A node made after the reader switched Explain off must start hidden.
function onExplainLayer(svg, node) {
  node.setAttribute("data-layer", "explain");
  if (svg.querySelector('[data-layer="explain"][display="none"]')) node.setAttribute("display", "none");
  return node;
}

function shapeNode(name, attributes) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, String(value));
  return node;
}

function drawPart(svg, part) {
  const group = shapeNode("g", { class: "d-part", "data-record": part.element_key });
  group.append(
    part.shape === "pin"
      ? shapeNode("circle", { class: "f-accent s-paper", cx: part.x, cy: part.y, r: PIN_RADIUS, "stroke-width": 3 })
      : shapeNode("rect", { class: "d-part__area", x: part.x, y: part.y, width: part.width, height: part.height, rx: PIN_RADIUS }),
  );
  const layer = onExplainLayer(svg, shapeNode("g", {}));
  layer.append(group);
  svg.append(layer);
  return group;
}

function keyItem(key, name) {
  const found = [...key.querySelectorAll("[data-key]")].find((item) => item.getAttribute("data-key") === name);
  if (found) return found;
  let list = key.querySelector(".diagram-parts-key");
  if (!list) {
    list = document.createElement("ul");
    list.className = "diagram-parts-key";
    key.append(list);
  }
  const item = document.createElement("li");
  item.setAttribute("data-key", name);
  list.append(item);
  return item;
}

// A saved field replaces the page's words; an empty one keeps them.
function writeWords(item, part) {
  const strong = item.querySelector("strong");
  const title = part.label_title ?? strong?.textContent ?? "";
  const body = part.label_text ?? item.textContent.replace(strong?.textContent ?? "", "").trim();
  const heading = document.createElement("strong");
  heading.textContent = title;
  item.replaceChildren(...(title ? [heading, " "] : []), body);
}

function label(element, key, part, linked) {
  const name = element.getAttribute("data-key") ?? part.element_key;
  const item = keyItem(key, name);
  writeWords(item, part);
  element.setAttribute("data-key", name);
  element.setAttribute("aria-label", item.textContent.replace(/\s+/g, " ").trim());
  // A linked part is already a tab stop through its link.
  if (!linked) element.setAttribute("tabindex", "0");
}

// A band is a highlight the page draws itself, so only "off" changes it.
function highlight(svg, element, part) {
  if (element.hasAttribute("data-band")) {
    if (part.highlight === 0) element.setAttribute("display", "none");
    return;
  }
  if (part.highlight !== 1) return;
  element.classList.add("is-highlighted");
  if (element.classList.contains("d-part")) return;
  const box = element.getBBox();
  element.prepend(onExplainLayer(svg, shapeNode("rect", {
    class: "d-highlight f-accent-soft",
    x: box.x - HIGHLIGHT_PAD,
    y: box.y - HIGHLIGHT_PAD,
    width: box.width + 2 * HIGHLIGHT_PAD,
    height: box.height + 2 * HIGHLIGHT_PAD,
    rx: HIGHLIGHT_PAD,
    opacity: 0.45,
  })));
}

const pageSteps = (svg) => [...svg.querySelectorAll("[data-step]")];

/**
 * @param {SVGSVGElement} svg - the drawing, with `data-diagram-slug`
 * @param {HTMLElement} key - the key section
 * @param {HTMLElement} status - where a failed load is reported
 * @returns {Promise<void>}
 */
export async function showSavedDiagram(svg, key, status) {
  status.textContent = "Loading record links…";
  const { data, error } = await getDiagram(svg.getAttribute("data-diagram-slug"));
  if (error) {
    status.textContent = "Record links could not load.";
    setupSequence(svg, pageSteps(svg));
    return;
  }
  status.textContent = "";
  // Before highlight() measures its boxes, which must fit the saved words.
  showSavedTexts(document, data.texts);
  // diagram-tooltip.js named each part from the page's words, before these.
  for (const element of svg.querySelectorAll("[data-key]")) {
    const words = [...key.querySelectorAll("[data-key]")]
      .find((item) => item.getAttribute("data-key") === element.getAttribute("data-key"))
      ?.textContent.replace(/\s+/g, " ").trim();
    if (words) element.setAttribute("aria-label", words);
  }
  const linked = new Set(data.records.map((record) => record.element_key));
  const found = [];
  for (const part of data.parts) {
    const element = partElement(svg, part.element_key) ?? (part.shape === "drawn" ? null : drawPart(svg, part));
    if (!element) {
      console.warn("diagram-parts: the drawing has no element", part.element_key);
      continue;
    }
    if (part.label_title !== null || part.label_text !== null) label(element, key, part, linked.has(part.element_key));
    found.push([element, part]);
  }
  linkDiagramRecords(svg, data.records);
  // After the links, because an unlinked record marker is not displayed and has no box.
  for (const [element, part] of found) highlight(svg, element, part);
  const steps = found.filter(([, part]) => part.step_number != null).sort(([, a], [, b]) => a.step_number - b.step_number);
  setupSequence(svg, steps.length ? steps.map(([element]) => element) : pageSteps(svg));
  svg.setAttribute("data-diagram-ready", "");
}
