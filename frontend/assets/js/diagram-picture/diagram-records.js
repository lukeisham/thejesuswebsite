/**
 * The records layer of a data diagram: each part with a published record
 * becomes a link to it. diagram-parts.js passes the links it read from
 * GET /diagrams/:slug (api/models/diagram.model.js). A record marker with no
 * link stays hidden by diagram-data.css.
 *
 * @module diagram-picture/diagram-records
 */
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * @param {SVGSVGElement} svg - the drawing
 * @param {Array<{element_key: string, title: string, url: string}>} records
 * @returns {void}
 */
export function linkDiagramRecords(svg, records) {
  for (const record of records) {
    const marker = svg.querySelector(`[data-record="${record.element_key}"], [data-key="${record.element_key}"]`);
    if (!marker) {
      console.warn("diagram-records: the drawing has no element", record.element_key);
      continue;
    }
    const link = document.createElementNS(SVG_NS, "a");
    link.setAttribute("href", record.url);
    link.setAttribute("aria-label", `Open the record: ${record.title}`);
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = record.title;
    marker.replaceWith(link);
    link.append(title, marker);
  }
}
