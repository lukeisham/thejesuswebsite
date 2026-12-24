/**
 * Collection page "Old Testament prophecies fulfilled by Jesus": the live
 * OT Predictions list as a table. The list's descriptions hold what each
 * prophecy says about Jesus; the admin edits them on the OT Predictions page.
 *
 * @module ot-prophecies
 */

import { prophecies } from "./collection-items.js";
import { startCollectionPage } from "./collection-list-page.js";
import { safeHref } from "./utils/safe-url.js";
import { html, safeJoin } from "./utils/templates.js";
import { esvPassageUrl } from "./utils/verse-links.js";

function verseLink(verse) {
  if (!verse) return "";
  return html`<a href="${esvPassageUrl(verse)}" target="_blank" rel="noopener noreferrer">${verse}</a>`;
}

function prophecyRow(row) {
  if (!row.resource_description) {
    console.warn(`ot-prophecies: list row ${row.id} has no description, so its title is shown`);
  }
  const information = row.resource_description || row.resource_title;
  return html`<tr>
    <td><a href="${safeHref(row.resource_url)}">${information}</a></td>
    <td>${verseLink(row.primary_verse)}</td>
    <td>${verseLink(row.secondary_verse)}</td>
  </tr>`;
}

/**
 * @param {object[]} rows - Rows of the `ot-predictions` list, in list order.
 * @returns {string} Escaped HTML; "" when the list has no record.
 */
export function prophecyTable(rows) {
  const items = prophecies(rows);
  if (items.length === 0) return "";
  return String(html`<table class="content-table">
    <thead>
      <tr>
        <th scope="col">Information about Jesus</th>
        <th scope="col">OT verse</th>
        <th scope="col">NT verse</th>
      </tr>
    </thead>
    <tbody>${safeJoin(items.map(prophecyRow))}</tbody>
  </table>`);
}

if (typeof document !== "undefined") {
  startCollectionPage({ name: "ot-prophecies", listKey: "ot-predictions", select: prophecies, render: prophecyTable });
}
