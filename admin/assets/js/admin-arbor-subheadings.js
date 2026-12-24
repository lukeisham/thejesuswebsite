/**
 * Draws the public diagram's column sub-headings in the arbor editor, so that
 * the admin can place a card in the right column. arbor-nodes.js calls
 * window.AdminArborSubheadings.render() each time it redraws the cards; this
 * module script must be on admin/diagrams/arbor.html, after
 * cluster-logic-bridge/edge-path-bridge.js, which publishes the column
 * positions. It stays outside admin-arbor/, whose files are all classic scripts.
 *
 * @module admin-arbor-subheadings
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const LINE_HEIGHT = 22;

// SVG text does not wrap, so a long name breaks at the space nearest its middle.
function lines(text) {
  if (text.length <= 22) return [text];
  const spaces = [...text.matchAll(/ /g)].map((match) => match.index);
  const middle = spaces.sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  return [text.slice(0, middle), text.slice(middle + 1)];
}

/**
 * Replace the sub-headings in the canvas group.
 *
 * @param {SVGGElement} group - AdminArborCanvas.getTransformGroup().
 * @param {Array<{slug: string, arbor_x: number, arbor_y: number}>} nodes - Cards on the canvas.
 * @returns {void}
 */
function render(group, nodes) {
  for (const old of group.querySelectorAll(".admin-arbor-subheading")) old.remove();
  for (const node of nodes) {
    for (const { text, x, y, width } of window.AdminArborSubheadingColumns(node.slug, node.arbor_x, node.arbor_y)) {
      const label = document.createElementNS(SVG_NS, "text");
      label.setAttribute("class", "admin-arbor-subheading");
      lines(text).forEach((line, index) => {
        const span = document.createElementNS(SVG_NS, "tspan");
        span.setAttribute("x", String(x + width / 2));
        span.setAttribute("y", String(y + LINE_HEIGHT * (index + 1)));
        span.textContent = line;
        label.appendChild(span);
      });
      group.appendChild(label);
    }
  }
}

window.AdminArborSubheadings = { render };
