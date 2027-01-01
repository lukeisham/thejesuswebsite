/**
 * Following one marker of a data diagram. A click on an element with
 * `data-marks` keeps clear every element that shares one of its names and fades
 * the other marked elements, so a Biblical marker shows its line and evidence.
 * A click elsewhere or `Escape` shows the whole drawing again.
 *
 * diagram-picture.js calls this before the full-screen set-up, so that the first
 * Escape clears the selection and does not also leave full screen. The two
 * classes are styled by diagram-data.css.
 *
 * @module diagram-picture/diagram-select
 */
const names = (element) => element.getAttribute("data-marks").split(" ");

/**
 * @param {SVGSVGElement} svg - the drawing
 * @returns {void}
 */
export function setupSelect(svg) {
  const marked = [...svg.querySelectorAll("[data-marks]")];
  if (marked.length === 0) return;

  const pick = (chosen) => {
    svg.classList.toggle("is-picking", chosen.length > 0);
    for (const element of marked) element.classList.toggle("is-lit", names(element).some((name) => chosen.includes(name)));
  };
  const choose = (target) => {
    const element = target.closest("[data-marks]");
    pick(element ? names(element) : []);
  };

  svg.addEventListener("click", (event) => choose(event.target));
  svg.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!event.target.closest("[data-marks]")) return;
    event.preventDefault();
    choose(event.target);
  });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !svg.classList.contains("is-picking")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      pick([]);
    },
    true,
  );
}
