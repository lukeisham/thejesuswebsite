/**
 * The preview of the diagram dashboard: the public diagram page in a frame, so
 * that the admin sees what a reader sees. The page's HTML goes into `srcdoc`,
 * because the site refuses to be framed by address (deploy/nginx.conf); its own
 * scripts and styles then run as on the public page.
 *
 * It relies on the drawing's `data-key`, `data-record` and `data-band` values,
 * on the page's `data-text` values, and on `data-diagram-ready`, which diagram-picture/diagram-parts.js sets when
 * the saved parts are drawn.
 *
 * @module admin-diagrams/diagram-dashboard-preview
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const PART_SELECTOR = "[data-key], [data-record], [data-band]";
const SMALLEST_BOX = 4;

// For the frame's document only. The site's menu and cookie notice are
// in the way here. A record marker with no link is hidden from readers, and the
// admin must be able to select it.
const FRAME_CSS = `
  .sidebar, .sidebar__toggle, .cookie-consent { display: none; }
  /* navigation.css keeps room for the menu; the same specificity takes it back. */
  .sidebar:not(.sidebar--closed) ~ main, .sidebar:not(.sidebar--closed) ~ footer { margin-left: 0; }
  .diagram-data .d-record { display: inline; }
  .diagram-data .d-record__area { stroke: var(--diagram-accent); stroke-dasharray: 4 4; }
  [data-key]:hover, [data-record]:hover, [data-band]:hover, [data-text]:hover {
    outline: 2px dashed var(--diagram-accent); outline-offset: 3px; cursor: pointer; }
  [data-admin-selected], [data-admin-line] {
    outline: 3px solid var(--diagram-accent); outline-offset: 4px; filter: drop-shadow(0 0 6px var(--diagram-accent)); }
  .diagram-data [data-part-draft] { fill: var(--diagram-accent-soft); stroke: var(--diagram-accent); opacity: 0.6; }
`;

/**
 * @param {Element} element - a part of the drawing
 * @returns {string} The key that the database stores for it.
 */
export function partKey(element) {
  return element.getAttribute("data-band") ?? element.getAttribute("data-record") ?? element.getAttribute("data-key");
}

// A grouped part holds its words, and the key item with its data-key in the
// page's text is its too. A record marker is an empty box laid over words, so
// its words are those whose centre it covers.
function partsHolding(line, parts) {
  const { x, y, width, height } = line.getBoundingClientRect();
  const covers = (box) =>
    x + width / 2 >= box.left && x + width / 2 <= box.right && y + height / 2 >= box.top && y + height / 2 <= box.bottom;
  const item = line.closest("li[data-key]")?.getAttribute("data-key");
  const holds = (part) =>
    part.contains(line) ||
    (item !== undefined && part.getAttribute("data-key") === item) ||
    (part.hasAttribute("data-record") && covers(part.getBoundingClientRect()));
  return [...new Set(parts.filter(holds).map(partKey))];
}

/**
 * The box between two corners, in either order.
 *
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 * @returns {{x: number, y: number, width: number, height: number}}
 */
export function boxBetween(from, to) {
  // One decimal, so that the form does not show floating-point noise.
  const tidy = (value) => Math.round(value * 10) / 10;
  return {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    width: tidy(Math.abs(to.x - from.x)),
    height: tidy(Math.abs(to.y - from.y)),
  };
}

/**
 * @param {HTMLIFrameElement} frame
 * @param {{onParts: (keys: string[]) => void, onSelect: (key: string, line: string|null) => void,
 *   onLines: (lines: Array<{key: string, words: string, parts: string[], inKey: boolean}>) => void,
 *   onLine: (key: string) => void,
 *   onDraw: (part: {shape: 'box'|'pin', x: number, y: number, width?: number, height?: number}) => void}} handlers
 * @returns {{show: (html: string) => void, select: (part: string|null, line: string|null, reveal?: boolean) => void,
 *   setMode: (mode: 'box'|'pin'|null) => void}}
 */
export function mountPreview(frame, { onParts, onSelect, onDraw, onLines, onLine }) {
  let mode = null;
  let selected = null;
  let line = null;
  let svg = null;

  const mark = () => {
    for (const element of svg?.querySelectorAll(PART_SELECTOR) ?? []) {
      element.toggleAttribute("data-admin-selected", partKey(element) === selected);
    }
    // Lines are sought in the whole page: the heading and footnote are outside the drawing.
    for (const element of svg ? frame.contentDocument.querySelectorAll("[data-text]") : []) {
      element.toggleAttribute("data-admin-line", element.getAttribute("data-text") === line);
    }
  };
  // The window alone is scrolled: scrollIntoView would also shift the pan and zoom box.
  const reveal = () => {
    const target = frame.contentDocument?.querySelector("[data-admin-selected], [data-admin-line]");
    if (!target) return;
    const { top, height } = target.getBoundingClientRect();
    frame.contentWindow.scrollBy(0, top + height / 2 - frame.contentWindow.innerHeight / 2);
  };
  const partsNow = () => [...svg.querySelectorAll(PART_SELECTOR)];
  const list = () => {
    const parts = partsNow();
    onParts([...new Set(parts.map(partKey))]);
    onLines(
      [...frame.contentDocument.querySelectorAll("[data-text]")].map((element) => ({
        key: element.getAttribute("data-text"),
        words: element.textContent.replace(/\s+/g, " ").trim(),
        parts: partsHolding(element, parts),
        // The footnote sits in the key section but readers see it.
        inKey: element.closest(".diagram-picture-key :not(.diagram-picture-footnote)") !== null,
      })),
    );
    mark();
    // After a save the page reloads at its top.
    if (svg.hasAttribute("data-diagram-ready")) reveal();
  };

  const pointAt = (event) => {
    const point = new frame.contentWindow.DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const tidy = (value) => Math.max(0, Math.round(value * 10) / 10);
    return { x: tidy(point.x), y: tidy(point.y) };
  };

  // Capture phase and stopPropagation, so that drawing does not also pan.
  const startShape = (event) => {
    if (!mode || !svg.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    const start = pointAt(event);
    if (mode === "pin") {
      onDraw({ shape: "pin", ...start });
      return;
    }
    const doc = frame.contentDocument;
    svg.querySelector("[data-part-draft]")?.remove();
    const draft = doc.createElementNS(SVG_NS, "rect");
    draft.setAttribute("data-part-draft", "");
    svg.append(draft);
    let box = boxBetween(start, start);
    const move = (moved) => {
      box = boxBetween(start, pointAt(moved));
      for (const [name, value] of Object.entries(box)) draft.setAttribute(name, String(value));
    };
    const end = () => {
      doc.removeEventListener("pointermove", move);
      if (box.width >= SMALLEST_BOX && box.height >= SMALLEST_BOX) onDraw({ shape: "box", ...box });
      else draft.remove();
    };
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", end, { once: true });
  };

  const choose = (event) => {
    // A record link would replace the preview with the record's page.
    if (event.target.closest?.("a")) event.preventDefault();
    if (mode) return;
    const element = event.target.closest?.(PART_SELECTOR);
    const under = element && svg.contains(element) ? partKey(element) : null;
    // A record box lies over its words, so look through everything at the point.
    const text = frame.contentDocument
      .elementsFromPoint(event.clientX, event.clientY)
      .map((node) => node.closest("[data-text]"))
      .find(Boolean);
    if (!text) {
      if (under) onSelect(under, null);
      return;
    }
    const line = text.getAttribute("data-text");
    const holders = partsHolding(text, partsNow());
    if (holders.length === 0) onLine(line);
    else onSelect(holders.includes(under) ? under : holders[0], line);
  };

  frame.addEventListener("load", () => {
    const doc = frame.contentDocument;
    svg = doc?.querySelector("svg[data-diagram-slug]") ?? null;
    if (!svg) return;
    const style = doc.createElement("style");
    style.textContent = FRAME_CSS;
    doc.head.append(style);
    doc.addEventListener("pointerdown", startShape, true);
    doc.addEventListener("click", choose, true);
    new frame.contentWindow.MutationObserver(list).observe(svg, { attributeFilter: ["data-diagram-ready"] });
    list();
    svg.scrollIntoView({ block: "start" });
  });

  return {
    show(html) {
      svg = null;
      frame.srcdoc = html;
    },
    select(part, lineKey, scroll = false) {
      selected = part;
      line = lineKey;
      mark();
      if (scroll) reveal();
    },
    setMode(next) {
      mode = next;
    },
  };
}
