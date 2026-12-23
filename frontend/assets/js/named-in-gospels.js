/**
 * Collection page "Everyone named in the Gospels": the named contemporaries of
 * Jesus from the live People list, grouped by the Gospel of their verse.
 *
 * @module named-in-gospels
 */

import { startCollectionPage } from "./collection-list-page.js";
import { bookOf, isNamed } from "./people-search.js";
import { safeHref } from "./utils/safe-url.js";
import { html, safeJoin } from "./utils/templates.js";
import { esvPassageUrl } from "./utils/verse-links.js";

const GOSPELS = ["Matthew", "Mark", "Luke", "John"];

// Named in a Gospel, but not contemporaries of Jesus. An address here must
// change with the slug of its record, or the record shows on the page.
const NOT_CONTEMPORARIES = [
  "/evidence/the-logos", // The Logos is Jesus himself.
  "/evidence/zechariah-son-of-barachiah", // From an earlier generation.
];

function isNamedContemporary(row) {
  return row.item_type !== "subheading" && isNamed(row) && !NOT_CONTEMPORARIES.includes(row.resource_url);
}

function personItem(row) {
  return html`<li class="collection-names__item">
    <a href="${safeHref(row.resource_url)}">${row.resource_title}</a>
    (<a href="${esvPassageUrl(row.primary_verse)}" target="_blank" rel="noopener noreferrer">${row.primary_verse}</a>)
  </li>`;
}

/**
 * @param {object[]} rows - Rows of the `people` list, in list order.
 * @returns {string} Escaped HTML; "" when nobody qualifies.
 */
export function namedPeople(rows) {
  const people = rows.filter(isNamedContemporary);
  const groups = GOSPELS.map((gospel) => ({
    gospel,
    members: people.filter((row) => bookOf(row.primary_verse) === gospel),
  })).filter(({ members }) => members.length > 0);

  return String(
    safeJoin(
      groups.map(
        ({ gospel, members }) => html`<section class="collection-group">
          <h3>${gospel}</h3>
          <ul class="collection-names">${safeJoin(members.map(personItem))}</ul>
        </section>`,
      ),
    ),
  );
}

if (typeof document !== "undefined") {
  startCollectionPage({ name: "named-in-gospels", listKey: "people", render: namedPeople });
}
