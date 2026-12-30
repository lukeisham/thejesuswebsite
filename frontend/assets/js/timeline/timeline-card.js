/**
 * The hover card of a record.
 *
 * The timeline tooltip (timeline-interactions.js) and the map tooltip
 * (maps/maps-interactions.js) both fill from here, so a record reads the same
 * on both. Each caller owns its tooltip element and places it.
 *
 * @module timeline/timeline-card
 */

import { escapeHTML } from "../utils/escape-html.js";
import { formatVerse } from "../utils/format.js";
import { renderBadge } from "../utils/templates.js";

/**
 * @param {{title?: string, location?: string, category?: string, verse?: string}} record
 *   - an empty or missing field has no line
 * @returns {string} Escaped HTML, one line for each field that is present.
 */
export function recordCardHTML({ title, location, category, verse }) {
  const lines = [];
  if (title) lines.push(`<strong>${escapeHTML(title)}</strong>`);
  if (location) lines.push(escapeHTML(location));
  if (category) lines.push(renderBadge(category));
  if (verse) lines.push(`<em>${escapeHTML(formatVerse(verse))}</em>`);
  return lines.join("<br>");
}
