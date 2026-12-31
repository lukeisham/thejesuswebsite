/**
 * Copy one panel of a data diagram as a PNG (setup/STYLE_GUIDE/diagrams.md
 * §16.6). The drawing takes its colours from diagram-data.css, which a picture
 * of the SVG alone does not have, so the computed styles are written onto a
 * copy first. The layers that are switched off are left out.
 *
 * @module diagram-picture/diagram-copy-image
 */

const STYLES = ["fill", "stroke", "opacity", "font-family"];
const SCALE = 2;

/**
 * A copy of the drawing that looks the same outside the page.
 *
 * @param {SVGSVGElement} svg
 * @param {string} viewBox - "x y width height" of the panel
 * @returns {SVGSVGElement}
 */
export function standaloneCopy(svg, viewBox) {
  const copy = svg.cloneNode(true);
  const originals = [svg, ...svg.querySelectorAll("*")];
  const copies = [copy, ...copy.querySelectorAll("*")];
  originals.forEach((original, index) => {
    const style = window.getComputedStyle(original);
    if (original !== svg && style.display === "none" && !original.closest("defs")) {
      copies[index].remove();
      return;
    }
    for (const name of STYLES) copies[index].style.setProperty(name, style.getPropertyValue(name));
  });
  const [, , width, height] = viewBox.split(" ").map(Number);
  copy.setAttribute("viewBox", viewBox);
  copy.setAttribute("width", String(width * SCALE));
  copy.setAttribute("height", String(height * SCALE));
  return copy;
}

function toPng(copy) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Number(copy.getAttribute("width"));
      canvas.height = Number(copy.getAttribute("height"));
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The canvas gave no image"))), "image/png");
    };
    image.onerror = () => reject(new Error("The drawing did not load as an image"));
    // A data: address, because the page's policy allows no blob: image.
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  });
}

/**
 * @param {HTMLElement} tools - holds the buttons with `data-copy="x y w h"`
 * @param {SVGSVGElement} svg - the drawing
 * @param {HTMLElement} status - where the result is reported
 * @returns {void}
 */
export function setupDiagramCopy(tools, svg, status) {
  tools.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    try {
      // The promise goes into ClipboardItem at once: Safari refuses a write
      // that waits for the image first.
      const png = toPng(standaloneCopy(svg, button.getAttribute("data-copy")));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      status.textContent = "Image copied.";
    } catch (error) {
      console.warn("diagram-copy-image: copy failed", error);
      status.textContent = "This browser did not allow the copy.";
    }
  });
}
