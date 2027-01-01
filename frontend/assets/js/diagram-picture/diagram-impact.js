/**
 * Two ways to ask a data diagram about its years. A click on a year
 * (`data-column`) lights that year's column, and several can be lit at once. A right-click on an element with
 * `data-impact` lights the years that it bears on, in the area that the
 * drawing's `data-impact-area` names, and says why.
 *
 * diagram-picture.js calls this before the full-screen set-up, so that the first
 * Escape clears the light and does not also leave full screen. The words come
 * from the `data-text` line that `data-impact-note` names, so a saved edit
 * (diagram-text.js) shows here too.
 *
 * @module diagram-picture/diagram-impact
 */
import { boxOf } from "./diagram-sequence.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const HINT = "Right-click a ruler or a marker to see the years it affects. Click a year to light its column.";

// `data-bare` on a drawing asks for no words above it until a part is asked about.
const numbers = (text) => text.trim().split(/\s+/).map(Number);

function rect(name, box) {
  const node = document.createElementNS(SVG_NS, "rect");
  for (const [attribute, value] of Object.entries({ class: name, ...box })) node.setAttribute(attribute, String(value));
  return node;
}

// A record link can lie over the part, so the parts under the pointer are searched too.
function partAt(svg, event) {
  const under = [event.target, ...document.elementsFromPoint(event.clientX, event.clientY)];
  return under.map((element) => element.closest?.("[data-impact]")).find((part) => part && svg.contains(part));
}

/**
 * @param {SVGSVGElement} svg - the drawing, inside its `.diagram-viewport`
 * @returns {void}
 */
export function setupImpact(svg) {
  const viewport = svg.closest(".diagram-viewport");
  if (!viewport || !svg.querySelector("[data-impact], [data-column]")) return;

  const caption = document.createElement("p");
  caption.className = "diagram-impact__caption";
  caption.setAttribute("aria-live", "polite");
  const hint = svg.getAttribute("data-bare") === null ? HINT : "";
  caption.textContent = hint;
  viewport.before(caption);

  const column = document.createElementNS(SVG_NS, "g");
  const impact = document.createElementNS(SVG_NS, "g");
  for (const group of [column, impact]) {
    group.setAttribute("pointer-events", "none");
    svg.append(group);
  }
  // Keyed by `data-column`, which the several targets of one year share.
  const years = new Map();

  const clearImpact = () => {
    impact.replaceChildren();
    caption.textContent = hint;
  };
  const toggleColumn = (target) => {
    const year = target.getAttribute("data-column");
    if (!years.delete(year)) {
      const [x, width, top, height] = numbers(year);
      years.set(year, rect("d-column", { x, y: top, width, height }));
    }
    column.replaceChildren(...years.values());
  };
  const showImpact = (part) => {
    const [top, height] = numbers(svg.getAttribute("data-impact-area"));
    const glows = part.getAttribute("data-impact").split(";").map((range) => {
      const [from, to] = numbers(range);
      return rect("d-glow", { x: from, y: top, width: to - from, height, rx: 6 });
    });
    const box = boxOf(svg, part);
    impact.replaceChildren(...glows, ...(box ? [rect("d-impact-outline", box)] : []));
    const note = part.getAttribute("data-impact-note");
    const words = document.querySelector(`[data-text="${note}"]`)?.textContent;
    if (!words) console.warn("diagram-impact: the page has no line", note);
    caption.textContent = words ?? hint;
  };

  svg.addEventListener("contextmenu", (event) => {
    const part = partAt(svg, event);
    // Anywhere else keeps the browser's own menu.
    if (!part) return;
    event.preventDefault();
    showImpact(part);
  });
  svg.addEventListener("click", (event) => {
    const target = event.target.closest("[data-column]");
    if (target) toggleColumn(target);
    else clearImpact();
  });
  svg.addEventListener("keydown", (event) => {
    const target = event.target.closest("[data-column]");
    if (!target || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    toggleColumn(target);
  });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || (years.size === 0 && impact.childNodes.length === 0)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      clearImpact();
      years.clear();
      column.replaceChildren();
    },
    true,
  );
}
