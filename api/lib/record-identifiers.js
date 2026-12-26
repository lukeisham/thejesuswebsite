// The kinds of number that the "Unique identifier" field of a witness,
// apologetic record or world event takes. Each kind is a column of the shared
// `identifiers` table. models/document-record.model.js and
// models/resource.model.js turn linked rows into the text that record pages
// and lists show (models/record-number.model.js reads them),
// routes/record-router.js validates a body with it, and
// admin/assets/js/admin-record-kinds.js offers the same columns.

// Every name is a literal, so a kind can be used as an SQL column (SQL-4).
const IDENTIFIER_KINDS = [
  { column: "isbn", label: "ISBN" },
  { column: "iaa_number", label: "IAA" },
  { column: "pleiades_number", label: "Pleiades" },
  { column: "mega_jordan_number", label: "MEGA-Jordan" },
  { column: "eamena_number", label: "EAMENA" },
  { column: "viaf_number", label: "VIAF" },
  { column: "chinese_historical_number", label: "Chinese historical" },
  { column: "trismegistos_number", label: "Trismegistos" },
  { column: "orcid_id", label: "ORCID" },
  { column: "wikidata_id", label: "Wikidata" },
  { column: "trismegistos_person_number", label: "Trismegistos People" },
  { column: "lgpn_id", label: "LGPN" },
  { column: "pir_reference", label: "PIR" },
];

const kindsIn = (row) => IDENTIFIER_KINDS.filter(({ column }) => String(row[column] ?? "").trim() !== "");

/**
 * The record's number for the admin field: the first kind of its first linked
 * row, else the ISBN that an apologetic record holds in its own column.
 *
 * @param {object[]} rows - Linked `identifiers` rows, in order.
 * @param {string|null} [isbn]
 * @returns {{kind: string, value: string}|null}
 */
function firstIdentifier(rows, isbn) {
  for (const row of rows) {
    const [kind] = kindsIn(row);
    if (kind) return { kind: kind.column, value: String(row[kind.column]).trim() };
  }
  return isbn ? { kind: "isbn", value: isbn } : null;
}

// Only Pleiades has one address per number; any other row links where it says.
// The pages pass each href through safeHref().
function addressOf(row, column) {
  const value = String(row[column]).trim();
  if (column === "pleiades_number" && /^\d+$/.test(value)) return `https://pleiades.stoa.org/places/${value}`;
  return row.external_url || null;
}

/**
 * @param {object[]} rows - Published linked `identifiers` rows.
 * @param {string|null} [isbn] - Shown when no row holds an ISBN.
 * @returns {Array<{text: string, href: string|null}>} For example "Pleiades 123".
 */
function identifierNumbers(rows, isbn) {
  const numbers = rows.flatMap((row) =>
    kindsIn(row).map(({ column, label }) => ({ text: `${label} ${String(row[column]).trim()}`, href: addressOf(row, column) })));
  if (isbn && !rows.some((row) => row.isbn)) numbers.unshift({ text: `ISBN ${isbn}`, href: null });
  return numbers;
}

module.exports = { IDENTIFIER_KINDS, firstIdentifier, identifierNumbers };
