/**
 * The records layer of a data diagram: each element with `data-record` that has
 * a published record becomes a link to it. The links come from
 * GET /diagrams/:slug (api/models/diagram.model.js); a marker with no link stays
 * hidden by diagram-data.css.
 *
 * @module diagram-picture/diagram-records
 */
import { getDiagram } from "../api.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * @param {SVGSVGElement} svg - the drawing, with `data-diagram-slug`
 * @param {HTMLElement} status - where a failed load is reported
 * @returns {Promise<void>}
 */
export async function linkDiagramRecords(svg, status) {
  status.textContent = "Loading record links…";
  const { data, error } = await getDiagram(svg.getAttribute("data-diagram-slug"));
  if (error) {
    status.textContent = "Record links could not load.";
    return;
  }
  status.textContent = "";
  for (const record of data.records) {
    const marker = svg.querySelector(`[data-record="${record.element_key}"]`);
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
