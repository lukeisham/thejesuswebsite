/**
 * Draws the uploaded diagram files as SVG, one group for each layer. A redraw
 * changes only each group's transform, so panning stays cheap.
 *
 * api/lib/mmdd-artwork.js checks a file before it is stored. This module still
 * copies only the fields below, so that nothing else can reach the page.
 *
 * @module mmdd/scene/mmdd-render-artwork
 */

import { project } from "./mmdd-projection.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/** The geometry that each shape type may set: the same list as the server check. */
export const SHAPE_FIELDS = {
  path: ["d"],
  line: ["x1", "y1", "x2", "y2"],
  rect: ["x", "y", "width", "height"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  polygon: ["points"],
  text: ["x", "y"],
};

export const STYLES = ["line", "line-strong", "fill", "fill-alt", "water", "accent", "label", "label-small"];

function drawShape(shape, doc) {
  if (!Object.hasOwn(SHAPE_FIELDS, shape.type) || !STYLES.includes(shape.style)) {
    console.warn("mmdd artwork: skipped a shape with an unknown type or style", shape.type, shape.style);
    return null;
  }
  const node = doc.createElementNS(SVG_NS, shape.type);
  node.setAttribute("class", `mmdd-shape mmdd-shape--${shape.style}`);
  for (const name of SHAPE_FIELDS[shape.type]) node.setAttribute(name, String(shape[name]));
  if (shape.type === "text") node.textContent = shape.text;
  return node;
}

/**
 * @param {SVGElement} svg - The artwork layer of the stage.
 * @param {Document} [doc]
 * @returns {{draw: Function, remove: Function, update: Function}}
 */
export function createArtworkRenderer(svg, doc = document) {
  /** Subfield key to its layer groups with their world origin. */
  const drawn = new Map();

  /** Far layers go first in the document, because SVG paints in document order. */
  function restack() {
    const layers = [...drawn.values()].flat().sort((a, b) => b.origin.z - a.origin.z);
    for (const layer of layers) svg.append(layer.group);
  }

  function remove(key) {
    for (const layer of drawn.get(key) ?? []) layer.group.remove();
    drawn.delete(key);
  }

  /**
   * @param {string} key
   * @param {?{layers: {depth: number, shapes: object[]}[]}} artwork
   * @param {{x: number, y: number, z: number}} origin - The subfield's place.
   * @returns {void}
   */
  function draw(key, artwork, origin) {
    remove(key);
    const layers = (artwork?.layers ?? []).map((layer) => {
      const group = doc.createElementNS(SVG_NS, "g");
      group.append(...layer.shapes.map((shape) => drawShape(shape, doc)).filter(Boolean));
      return { group, origin: { x: origin.x, y: origin.y, z: origin.z + layer.depth } };
    });
    drawn.set(key, layers);
    restack();
  }

  /**
   * @param {{x: number, y: number, scale: number, focus: number}} camera
   * @param {{width: number, height: number}} size
   * @returns {void}
   */
  function update(camera, size) {
    for (const { group, origin } of [...drawn.values()].flat()) {
      const at = project(origin, camera, size);
      group.setAttribute("transform", `translate(${at.x} ${at.y}) scale(${at.scale})`);
      group.setAttribute("opacity", String(at.opacity));
    }
  }

  return { draw, remove, update };
}
