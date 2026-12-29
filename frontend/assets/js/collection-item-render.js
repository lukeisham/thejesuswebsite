/**
 * The HTML of each item of a collection: a text block, record links, a live
 * resource list and a picture slide. collection-detail.js calls it with the
 * items of GET /collections/:slug. The slide classes are styled by
 * css/pages/slides.css, and services/slide-deck.js prints the same words.
 *
 * @module collection-item-render
 */

import { html, raw, safeJoin } from "./utils/templates.js";
import { safeHref } from "./utils/safe-url.js";
import { renderExcerpt } from "./utils/excerpt.js";
import { renderRichText } from "./utils/rich-text.js";
import { esvPassageUrl, linkVerseReferences } from "./utils/verse-links.js";

const EXCERPT_LENGTH = 200;

/**
 * @param {object[]} blocks - Blocks of a rich-text document.
 * @returns {string} Escaped HTML with its verse references linked.
 */
export function documentHtml(blocks) {
  return linkVerseReferences(renderRichText({ version: 1, blocks }));
}

/**
 * @param {object[]} rows - Rows of a resource list.
 * @returns {object[]} The rows that a count includes.
 */
export function listRecords(rows) {
  return rows.filter((row) => row.item_type !== "subheading");
}

function recordLine({ record }) {
  const facts = [record.author ?? record.location, record.date_label].filter(Boolean).join(" · ");
  const excerpt = record.description_plain
    ? renderExcerpt(record.description_plain, EXCERPT_LENGTH, { plain: true })
    : "";
  return html`<li class="collection-records__item">
    <a href="${safeHref(record.url)}">${record.title}</a>
    ${facts ? html`<p>${facts}</p>` : ""}
    ${excerpt ? html`<p>${raw(excerpt)}</p>` : ""}
  </li>`;
}

/**
 * @param {object[]} items - Record items that follow each other.
 * @returns {string} One list.
 */
export function recordListHtml(items) {
  return String(html`<ol class="collection-records__list">${safeJoin(items.map(recordLine))}</ol>`);
}

function verseLink(verse) {
  if (!verse) return "";
  return html`<a href="${esvPassageUrl(verse)}" target="_blank" rel="noopener noreferrer">${verse}</a>`;
}

// The description of an OT prediction holds what it says about Jesus; the admin
// edits it on the OT Predictions page.
function prophecyRow(row) {
  if (!row.resource_description) {
    console.warn(`collection-item-render: list row ${row.id} has no description, so its title is shown`);
  }
  const information = row.resource_description || row.resource_title;
  return html`<tr>
    <td><a href="${safeHref(row.resource_url)}">${information}</a></td>
    <td>${verseLink(row.primary_verse)}</td>
    <td>${verseLink(row.secondary_verse)}</td>
  </tr>`;
}

function prophecyTable(rows) {
  return html`<table class="content-table">
    <thead>
      <tr>
        <th scope="col">Information about Jesus</th>
        <th scope="col">OT verse</th>
        <th scope="col">NT verse</th>
      </tr>
    </thead>
    <tbody>${safeJoin(rows.map(prophecyRow))}</tbody>
  </table>`;
}

function listRow(row) {
  if (row.item_type === "subheading") return html`</ul><h3>${row.resource_title}</h3><ul>`;
  const title = row.resource_url
    ? html`<a href="${safeHref(row.resource_url)}">${row.resource_title}</a>`
    : html`${row.resource_title}`;
  return html`<li>${title}</li>`;
}

/**
 * @param {string} listKey
 * @param {object[]} rows - The published rows of the list, in list order.
 * @returns {string} Escaped HTML; "" when the list has no record.
 */
export function liveListHtml(listKey, rows) {
  const records = listRecords(rows);
  if (records.length === 0) return "";
  if (listKey === "ot-predictions") return String(prophecyTable(records));
  return String(html`<ul>${safeJoin(rows.map(listRow))}</ul>`);
}

/**
 * @param {object} item - A slide item; `record` is there while its record is published.
 * @returns {string} The inside of an <article class="slide">.
 */
export function pictureSlideHtml(item) {
  return String(html`<div class="slide__picture">
      <img src="${safeHref(item.image)}" alt="${item.alt}" width="${item.width}" height="${item.height}" loading="lazy" />
    </div>
    <div class="slide__text">
      <h3 class="slide__title">${item.title}</h3>
      <p class="slide__artist">${item.artist}</p>
      <p class="slide__medium">${item.medium}</p>
      <div class="slide__record">
        <p class="slide__label">${item.label}</p>
        ${item.record ? html`<a class="slide__link" href="${safeHref(item.record.url)}">${item.record.title}</a>` : ""}
        <p class="slide__verses">${item.verses}</p>
      </div>
      <p class="slide__credit">${item.credit}</p>
    </div>`);
}
