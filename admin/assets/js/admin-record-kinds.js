/**
 * What differs between the record types that admin-record-form.js edits.
 * A page names its kind in data-record-kind. The keys are the API paths and
 * publish types; each field name is a column the API reads. A name or value
 * that differs from the API's is dropped or refused on save
 * (setup/ARCHITECTURE/document-records.md section 4).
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
  // The three buttons of a witness page (frontend/assets/js/witness-links.js).
  const WITNESS_SOURCE_FIELDS = [
    { ...SOURCE_URL, label: "Full work online", hint: "Used when no full work is saved below." },
    { name: "original_url", label: "Original or earliest copy: web address", type: "url" },
    { name: "original_holder", label: "Held by", placeholder: "e.g. the library or museum" },
    // The values of api/models/witness.model.js ORIGINAL_KINDS, the first the default.
    {
      name: "original_kind", label: "Button wording",
      options: [{ value: "earliest-copy", label: "See the earliest copy" }, { value: "original", label: "See the original" }],
    },
  ];

  // The subject choice of the public World Events list.
  const CATEGORY = {
    name: "category", label: "Category",
    options: [
      { value: "", label: "None" },
      { value: "war", label: "War" },
      { value: "empire", label: "Empire" },
      { value: "religion", label: "Religion" },
      { value: "thought", label: "Thought and literature" },
      { value: "society", label: "Society and culture" },
    ],
  };

  // The globe and "Read more" link of a world event page.
  const PLACE_FIELDS = [
    { name: "encyclopedia_url", label: "Read more link", type: "url", hint: "The Britannica article. If there is none, Encyclopedia.com, then Wikipedia." },
    { name: "map_lat", label: "Latitude", number: true },
    { name: "map_lng", label: "Longitude", number: true },
    { name: "map_radius_km", label: "Area radius (km)", number: true, hint: "Leave blank for a single place." },
  ];

  // The columns of api/lib/record-identifiers.js, for the "Unique identifier"
  // field that every kind has.
  const IDENTIFIER_KINDS = [
    ["isbn", "ISBN"], ["doi", "DOI"], ["iaa_number", "IAA"], ["pleiades_number", "Pleiades"],
    ["mega_jordan_number", "MEGA-Jordan"], ["eamena_number", "EAMENA"], ["viaf_number", "VIAF"],
    ["chinese_historical_number", "Chinese historical"], ["trismegistos_number", "Trismegistos"],
    ["orcid_id", "ORCID"], ["wikidata_id", "Wikidata"],
    ["trismegistos_person_number", "Trismegistos People"], ["lgpn_id", "LGPN"], ["pir_reference", "PIR"],
    ["edh_id", "EDH"],
    ["edcs_id", "EDCS"],
    ["phi_number", "PHI"],
    ["edr_id", "EDR"],
    ["edb_number", "EDB"],
    ["cil_reference", "CIL"],
    ["ig_reference", "IG"],
    ["seg_reference", "SEG"],
    ["ae_reference", "AE"],
    ["ldab_number", "LDAB"],
    ["hgv_number", "HGV"],
    ["ddbdp_id", "DDbDP"],
    ["rpc_number", "RPC"],
    ["ric_reference", "RIC"],
    ["diktyon_id", "Diktyon"],
  ].map(([value, label]) => ({ value, label }));

  // The year range that a timeline-data record supports, and the fact that it
  // belongs to. A title follows one rule, which the hint states.
  const TIMELINE_FIELDS = [
    { name: "year_from", label: "Supports years from", year: true, hint: "A year before AD 1 is negative." },
    { name: "year_to", label: "Supports years to", year: true },
    {
      name: "fact_key", label: "Fact", suggest: true,
      hint: "Records of one fact share this name. Choose one from the list, or type a new one.",
    },
    { name: "note", label: "Note", spellcheck: true, hint: "Explains what the data point is, if the title is unclear." },
  ];

  const RECORD_KINDS = {
    witnesses: {
      noun: "witness", title: "Witness", plural: "Witnesses",
      // The values of api/models/witness.model.js CODE_PREFIXES.
      types: [{ value: "internal", label: "Internal" }, { value: "external", label: "External" }],
      // Draws admin-witness-texts.js on the edit page.
      texts: true,
      fields: [AUTHOR, ...DATE_FIELDS, LANGUAGE, REFERENCE, ...WITNESS_SOURCE_FIELDS],
    },
    "timeline-data": {
      noun: "timeline-data record", title: "Timeline-Data Record", plural: "Timeline Data",
      // Timeline data stores no picture; a picture goes on the promoted witness.
      picture: false,
      // The types of the witness that a promotion makes.
      promoteTypes: [{ value: "external", label: "External witness" }, { value: "internal", label: "Internal witness" }],
      titleHint: "The most popular name, else the common technical name, else the most common identifier. Use the consensus one.",
      fields: [AUTHOR, ...TIMELINE_FIELDS, ...DATE_FIELDS, LANGUAGE, REFERENCE, ...WITNESS_SOURCE_FIELDS],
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
      fields: [CATEGORY, { name: "location", label: "Location", spellcheck: true }, ...DATE_FIELDS, REFERENCE, SOURCE_URL, ...PLACE_FIELDS],
    },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = { RECORD_KINDS, IDENTIFIER_KINDS };
  else Object.assign(window, { RECORD_KINDS, IDENTIFIER_KINDS });
})();
