// The separate caption and credit fields of a registered picture
// (pictures.details), and the two text lines that are built from them. The
// lines go in pictures.caption and pictures.credit, so figures, records and
// pages keep reading those two columns. models/picture.model.js calls this on
// every write of details.
//
// The lines carry two marks that frontend/assets/js/utils/figures.js,
// utils/picture-credit.js and services/page-generator.js read: *title* is
// drawn in italics, and a credit part that ends in an https address is a link.

const DETAIL_FIELDS = [
  "description",
  "maker",
  "title",
  "date",
  "medium",
  "holder",
  "photographer",
  "licence",
  "source_url",
];

const CC_LICENCE = /^CC[ -](BY(?:-NC)?(?:-SA|-ND)?)[ -](\d\.\d)$/i;

/**
 * @param {object|null|undefined} details
 * @returns {object|null} The known, non-empty fields, trimmed, or null when none is left.
 */
function cleanDetails(details) {
  const entries = DETAIL_FIELDS.map((field) => [field, String(details?.[field] ?? "").trim()])
    .filter(([, value]) => value);
  return entries.length ? Object.fromEntries(entries) : null;
}

/**
 * @param {string|null|undefined} stored - pictures.details as stored.
 * @returns {object|null}
 */
function parseDetails(stored) {
  if (!stored) return null;
  try {
    return cleanDetails(JSON.parse(stored));
  } catch (error) {
    console.warn("Unreadable picture details:", error.message);
    return null;
  }
}

/**
 * "Maker, *Title*, date. Medium. Description"
 *
 * @param {object|null} details - Cleaned details.
 * @returns {string|null}
 */
function composeCaption(details) {
  const { maker, title, date, medium, description } = details ?? {};
  const work = [maker, title && `*${title.replaceAll("*", "")}*`, date].filter(Boolean).join(", ");
  const line = [work, medium, description]
    .filter(Boolean)
    .reduce((text, part) => (text ? `${text}${/[.!?]$/.test(text) ? "" : "."} ${part}` : part), "");
  return line || null;
}

function licencePart(licence) {
  const [, kind, version] = licence.match(CC_LICENCE) ?? [];
  if (kind) return `${licence} https://creativecommons.org/licenses/${kind.toLowerCase()}/${version}/`;
  if (/^CC0/i.test(licence)) return `${licence} https://creativecommons.org/publicdomain/zero/1.0/`;
  return licence;
}

/**
 * "Collection · Photo: Name · Licence · Source", parts divided by " · ".
 *
 * @param {object|null} details - Cleaned details.
 * @returns {string|null}
 */
function composeCredit(details) {
  const { holder, photographer, licence, source_url: source } = details ?? {};
  const line = [
    holder,
    photographer && `Photo: ${photographer}`,
    licence && licencePart(licence),
    source && `Source ${source}`,
  ]
    .filter(Boolean)
    .join(" \u00b7 ");
  return line || null;
}

module.exports = { DETAIL_FIELDS, cleanDetails, parseDetails, composeCaption, composeCredit };
