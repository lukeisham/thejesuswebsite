/**
 * The flowing line between records. It passes through the cards as they are
 * drawn, so mmdd-stage.js redraws it whenever a card moves. The moving dashes
 * are CSS (mmdd-flow.css).
 *
 * @module mmdd/scene/mmdd-flow
 */

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * One smooth piece of a line, a Catmull-Rom curve written as a Bezier.
 *
 * @param {{x: number, y: number}} before - The point before the start, or the start.
 * @param {{x: number, y: number}} from
 * @param {{x: number, y: number}} to
 * @param {{x: number, y: number}} after - The point after the end, or the end.
 * @returns {string} SVG path data.
 */
export function segmentPath(before, from, to, after) {
  const c1 = { x: from.x + (to.x - before.x) / 6, y: from.y + (to.y - before.y) / 6 };
  const c2 = { x: to.x - (after.x - from.x) / 6, y: to.y - (after.y - from.y) / 6 };
  return `M${from.x} ${from.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${to.x} ${to.y}`;
}

/**
 * @param {SVGElement} svg - The line layer of the stage.
 * @param {Document} [doc]
 * @returns {{update: Function}}
 */
export function createFlowRenderer(svg, doc = document) {
  /** Segment name to its path, kept so that the moving dashes do not restart. */
  const paths = new Map();

  /**
   * @param {{name: string, d: string, type: string, ahead: boolean}[]} segments -
   *   `d` runs from parent to child, which sets the direction of the dashes.
   * @returns {void}
   */
  function update(segments) {
    const names = new Set(segments.map((s) => s.name));
    for (const [name, path] of paths) {
      if (names.has(name)) continue;
      path.remove();
      paths.delete(name);
    }
    for (const { name, d, type, ahead } of segments) {
      let path = paths.get(name);
      if (!path) {
        path = doc.createElementNS(SVG_NS, "path");
        paths.set(name, path);
        svg.append(path);
      }
      path.setAttribute(
        "class",
        `mmdd-flow${ahead ? " mmdd-flow--ahead" : ""}${type === "related" ? " mmdd-flow--related" : ""}`,
      );
      path.setAttribute("d", d);
    }
  }

  return { update };
}
