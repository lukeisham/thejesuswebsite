/**
 * Copy a diagram, or one panel of it, as a PNG (setup/STYLE_GUIDE/diagrams.md
 * §16.6). The drawing takes its colours from diagram-data.css, which a picture
 * of the SVG alone does not have, so the computed styles are written onto a
 * copy first. The layers that are switched off are left out. A visual diagram
 * holds its picture in an `<image>`, which an SVG drawn as an image does not
 * load, so that picture is drawn onto the canvas first.
 *
 * @module diagram-picture/diagram-copy-image
 */

const STYLES = [
  "fill", "stroke", "stroke-width", "stroke-dasharray", "opacity",
  "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor",
];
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

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The drawing did not load as an image"));
    image.src = source;
  });
}

async function toPng(copy) {
  const width = Number(copy.getAttribute("width"));
  const height = Number(copy.getAttribute("height"));
  const picture = copy.querySelector("image");
  const source = picture?.getAttribute("href");
  picture?.remove();
  // A data: address, because the page's policy allows no blob: image.
  const drawing = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  const layers = await Promise.all((source ? [source, drawing] : [drawing]).map(loadImage));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  for (const layer of layers) context.drawImage(layer, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The canvas gave no image"))), "image/png");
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
