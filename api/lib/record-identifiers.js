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
  { column: "doi", label: "DOI" },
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
  { column: "edh_id", label: "EDH" },
  { column: "edcs_id", label: "EDCS" },
  { column: "phi_number", label: "PHI" },
  { column: "edr_id", label: "EDR" },
  { column: "edb_number", label: "EDB" },
  { column: "cil_reference", label: "CIL" },
  { column: "ig_reference", label: "IG" },
  { column: "seg_reference", label: "SEG" },
  { column: "ae_reference", label: "AE" },
  { column: "ldab_number", label: "LDAB" },
  { column: "hgv_number", label: "HGV" },
  { column: "ddbdp_id", label: "DDbDP" },
  { column: "rpc_number", label: "RPC" },
  { column: "ric_reference", label: "RIC" },
  { column: "diktyon_id", label: "Diktyon" },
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

// The address typed on the row wins. A Pleiades number also gets its registry
// page here, for readers of the API. The pages build every other registry
// address from field and value with registryHref(), and pass href through safeHref().
function addressOf(row, column) {
  const value = String(row[column]).trim();
  if (row.external_url) return row.external_url;
  return column === "pleiades_number" && /^\d+$/.test(value) ? `https://pleiades.stoa.org/places/${value}` : null;
}

/**
 * @param {object[]} rows - Published linked `identifiers` rows.
 * @param {string|null} [isbn] - Shown when no row holds an ISBN.
 * @returns {Array<{text: string, href: string|null, field: string, value: string}>} text is for example "Pleiades 123".
 */
function identifierNumbers(rows, isbn) {
  const numbers = rows.flatMap((row) =>
    kindsIn(row).map(({ column, label }) => {
      const value = String(row[column]).trim();
      return { text: `${label} ${value}`, href: addressOf(row, column), field: column, value };
    }));
  if (isbn && !rows.some((row) => row.isbn)) numbers.unshift({ text: `ISBN ${isbn}`, href: null, field: "isbn", value: isbn });
  return numbers;
}

module.exports = { IDENTIFIER_KINDS, firstIdentifier, identifierNumbers };
