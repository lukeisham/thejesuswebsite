/**
 * The highlight sequence of a data diagram (setup/STYLE_GUIDE/diagrams.md
 * §16.7): one part at a time stays clear and the rest of the drawing is shaded,
 * with an `x / y` count. diagram-parts.js passes the parts in the order that the
 * admin saved, or else the page's own steps. Position 0 is the whole drawing,
 * before the start and after the last step.
 *
 * A step of the page's own (`data-step`) is drawn only while it is current, and
 * stays clear together with the parts whose `data-key` its `data-lights` names.
 * `data-step-rest` is what the whole drawing shows in place of the steps. The
 * `display` attribute is used because diagram-copy-image.js leaves those out.
 *
 * The bar sits before the `.diagram-viewport`, not in `#diagram-tools`, which
 * full screen puts away. Its arrow keys are heard on the bar alone, because the
 * picture uses the arrow keys to pan (diagram-gestures/pan-zoom.js).
 *
 * @module diagram-picture/diagram-sequence
 */
const SVG_NS = "http://www.w3.org/2000/svg";
const PAD = 6;
const MASK_ID = "diagram-sequence-hole";
const ICON =
  '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="3" cy="13" r="2"/><circle cx="13" cy="3" r="2"/><path d="M5 13h4a2.5 2.5 0 000-5H7a2.5 2.5 0 010-5h4"/></svg>';

function shapeNode(name, attributes) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, String(value));
  return node;
}

/**
 * The part's box in the units of the drawing, whatever transforms it sits under.
 * diagram-impact.js draws its outline from this too.
 *
 * @param {SVGSVGElement} svg
 * @param {SVGGraphicsElement} element
 * @returns {{x: number, y: number, width: number, height: number, rx: number} | null}
 */
export function boxOf(svg, element) {
  const box = element.getBBox();
  // A part on a layer that is switched off has no box.
  if (!box.width && !box.height) return null;
  const matrix = svg.getScreenCTM().inverse().multiply(element.getScreenCTM());
  const from = new DOMPoint(box.x, box.y).matrixTransform(matrix);
  const to = new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(matrix);
  return { x: from.x - PAD, y: from.y - PAD, width: to.x - from.x + 2 * PAD, height: to.y - from.y + 2 * PAD, rx: PAD };
}

function show(element, shown) {
  if (shown) element.removeAttribute("display");
  else element.setAttribute("display", "none");
}

function shade(svg, boxes) {
  const { x, y, width, height } = svg.viewBox.baseVal;
  const whole = { x, y, width, height };
  const mask = shapeNode("mask", { id: MASK_ID, maskUnits: "userSpaceOnUse", ...whole });
  mask.append(shapeNode("rect", { ...whole, fill: "white" }), ...boxes.map((box) => shapeNode("rect", { ...box, fill: "black" })));
  return [
    mask,
    shapeNode("rect", { ...whole, class: "f-paper d-sequence__shade", mask: `url(#${MASK_ID})` }),
    ...boxes.map((box) => shapeNode("rect", { ...box, class: "s-accent", fill: "none", "stroke-width": 4 })),
  ];
}

// A linked record names itself by its link's title; a labelled part by its words.
const wordsFor = (element) =>
  element.getAttribute("aria-label") ?? element.closest("a")?.querySelector("title")?.textContent ?? "";

function barNode(total) {
  const bar = document.createElement("div");
  bar.className = "diagram-sequence";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Highlight sequence");
  const [back, next] = ["diagram-sequence__back", "diagram-sequence__next"].map((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `btn btn--secondary ${name}`;
    return button;
  });
  back.textContent = "← Back";
  const badge = document.createElement("span");
  badge.className = "diagram-sequence__count";
  badge.innerHTML = ICON;
  const count = document.createElement("span");
  badge.append(count);
  const track = document.createElement("div");
  track.className = "diagram-sequence__track";
  track.setAttribute("aria-hidden", "true");
  for (let step = 0; step < total; step += 1) track.append(document.createElement("span"));
  const caption = document.createElement("p");
  caption.className = "diagram-sequence__caption";
  caption.setAttribute("aria-live", "polite");
  bar.append(back, badge, next, track, caption);
  return { bar, back, next, count, track, caption };
}

/**
 * @param {SVGSVGElement} svg - the drawing, inside its `.diagram-viewport`
 * @param {Element[]} steps - the parts of the drawing, in order
 * @returns {void}
 */
export function setupSequence(svg, steps) {
  if (steps.length === 0) return;
  const viewport = svg.closest(".diagram-viewport");
  if (!viewport) {
    console.warn("diagram-sequence: the drawing is not in a .diagram-viewport");
    return;
  }
  const { bar, back, next, count, track, caption } = barNode(steps.length);
  const overlay = shapeNode("g", { class: "d-sequence", "pointer-events": "none" });
  svg.append(overlay);
  let at = 0;

  const drawn = steps.filter((step) => step.getAttribute("data-step") !== null);
  const rest = [...svg.querySelectorAll("[data-step-rest]")];
  const litBy = (step) =>
    (step.getAttribute("data-lights")?.split(" ") ?? []).map((key) => svg.querySelector(`[data-key="${key}"]`)).filter(Boolean);

  const go = (position) => {
    steps[at - 1]?.classList.remove("is-current");
    at = (position + steps.length + 1) % (steps.length + 1);
    const current = steps[at - 1];
    // Shows a record marker that has no link, which has no box until it is shown.
    current?.classList.add("is-current");
    // Before the boxes are measured: a part that is not displayed has none.
    for (const step of drawn) show(step, step === current);
    for (const element of rest) show(element, !drawn.includes(current));
    const boxes = current ? [current, ...litBy(current)].map((part) => boxOf(svg, part)).filter(Boolean) : [];
    overlay.replaceChildren(...(boxes.length ? shade(svg, boxes) : []));
    count.textContent = `${at} / ${steps.length}`;
    caption.textContent = current ? wordsFor(current) : "";
    back.disabled = at === 0;
    next.textContent = at === 0 ? "Start →" : at === steps.length ? "Finish" : "Next →";
    [...track.children].forEach((mark, index) => mark.classList.toggle("is-reached", index < at));
  };

  back.addEventListener("click", () => go(at - 1));
  next.addEventListener("click", () => go(at + 1));
  bar.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") go(at + 1);
    else if (event.key === "ArrowLeft" && at > 0) go(at - 1);
    else return;
    event.preventDefault();
  });
  // Only once started, so that a reader can tap a label on the whole drawing.
  // A record link keeps its own click, a year lights its column (diagram-impact.js)
  // and a marker is followed (diagram-select.js).
  svg.addEventListener("click", (event) => {
    if (at > 0 && !event.target.closest("a, [data-column], [data-marks]")) go(at + 1);
  });
  viewport.before(bar);
  go(0);
}
