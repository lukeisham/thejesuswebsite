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

  const RECORD_KINDS = {
    witnesses: {
      noun: "witness", title: "Witness", plural: "Witnesses", codeColumn: "witness_code",
      // The values of api/models/witness.model.js CODE_PREFIXES.
      types: [{ value: "internal", label: "Internal" }, { value: "external", label: "External" }],
      fields: [AUTHOR, ...DATE_FIELDS, LANGUAGE, REFERENCE, SOURCE_URL],
    },
    apologetics: {
      noun: "apologetic record", title: "Apologetic Record", plural: "Apologetics", codeColumn: "code",
      fields: [
        AUTHOR,
        { name: "isbn", label: "ISBN", hint: "Leave empty for a work with none. No two records can share one." },
        ...DATE_FIELDS, LANGUAGE, REFERENCE, SOURCE_URL,
      ],
    },
    "world-events": {
      noun: "world event", title: "World Event", plural: "World Events", codeColumn: "code",
      fields: [{ name: "location", label: "Location", spellcheck: true }, ...DATE_FIELDS, REFERENCE, SOURCE_URL],
    },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = { RECORD_KINDS };
  else window.RECORD_KINDS = RECORD_KINDS;
})();
