/**
 * What differs between the three record types that admin-records.js lists and
 * admin-record-form.js edits. A page names its kind in data-record-kind. The
 * keys are the API paths and publish types; each field name is a column the
 * API reads.
 */

"use strict";

(function () {
  const DATE_FIELDS = [
    { name: "date_from", label: "Earliest year", year: true, hint: "A year before AD 1 is negative." },
    { name: "date_to", label: "Latest year", year: true },
    { name: "date_label", label: "Date as shown", placeholder: "e.g. c. AD 96" },
  ];
  const AUTHOR = { name: "author", label: "Author", spellcheck: true };
  const LANGUAGE = { name: "original_language", label: "Original language" };
  const REFERENCE = { name: "reference", label: "Reference", placeholder: "e.g. Antiquities 18.3.3" };
  const SOURCE_URL = { name: "source_url", label: "Text online", type: "url" };

  // The columns of api/lib/record-identifiers.js, for the "Unique identifier"
  // field that every kind has.
  const IDENTIFIER_KINDS = [
    ["isbn", "ISBN"], ["doi", "DOI"], ["iaa_number", "IAA"], ["pleiades_number", "Pleiades"],
    ["mega_jordan_number", "MEGA-Jordan"], ["eamena_number", "EAMENA"], ["viaf_number", "VIAF"],
    ["chinese_historical_number", "Chinese historical"], ["trismegistos_number", "Trismegistos"],
    ["orcid_id", "ORCID"], ["wikidata_id", "Wikidata"],
    ["trismegistos_person_number", "Trismegistos People"], ["lgpn_id", "LGPN"], ["pir_reference", "PIR"],
  ].map(([value, label]) => ({ value, label }));

  const RECORD_KINDS = {
    witnesses: {
      noun: "witness", title: "Witness", plural: "Witnesses",
      // The values of api/models/witness.model.js CODE_PREFIXES.
      types: [{ value: "internal", label: "Internal" }, { value: "external", label: "External" }],
      fields: [AUTHOR, ...DATE_FIELDS, LANGUAGE, REFERENCE, SOURCE_URL],
    },
    apologetics: {
      noun: "apologetic record", title: "Apologetic Record", plural: "Apologetics",
      fields: [
        AUTHOR,
        ...DATE_FIELDS, LANGUAGE, REFERENCE, SOURCE_URL,
      ],
    },
    "world-events": {
      noun: "world event", title: "World Event", plural: "World Events",
      fields: [{ name: "location", label: "Location", spellcheck: true }, ...DATE_FIELDS, REFERENCE, SOURCE_URL],
    },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = { RECORD_KINDS, IDENTIFIER_KINDS };
  else Object.assign(window, { RECORD_KINDS, IDENTIFIER_KINDS });
})();
