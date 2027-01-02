// The rich-text body fields of every record type, read by the rich-text
// checker and by the shared footnote propagation (services and models that
// rewrite stored bodies). A new body field goes here and nowhere else.
// Junction names come from database/schema.sql.

// A citation node resolves only against rows linked to the same item, so the
// audit checks the same junctions the renderer resolves against.
const SOURCES = [
  {
    type: "essay",
    table: "context_essays",
    fields: ["essay_content"],
    mlaJunction: "context_essay_mla_sources",
    mlaColumn: "context_essay_id",
    idJunction: "context_essay_identifiers",
    idColumn: "context_essay_id",
  },
  {
    type: "response",
    table: "responses",
    fields: ["response_content"],
    mlaJunction: "response_mla_sources",
    mlaColumn: "response_id",
    idJunction: "response_identifiers",
    idColumn: "response_id",
  },
  {
    type: "historiography",
    table: "historiography",
    fields: ["essay_content"],
    mlaJunction: "historiography_mla_sources",
    mlaColumn: "historiography_id",
    idJunction: "historiography_identifiers",
    idColumn: "historiography_id",
  },
  {
    type: "blog",
    table: "blog_posts",
    fields: ["blog_content"],
    mlaJunction: "blog_post_mla_sources",
    mlaColumn: "blog_post_id",
    idJunction: "blog_post_identifiers",
    idColumn: "blog_post_id",
  },
  {
    type: "challenge",
    table: "challenges",
    fields: ["challenge_body", "challenge_summary"],
    mlaJunction: "challenge_mla_sources",
    mlaColumn: "challenge_id",
    idJunction: "challenge_identifiers",
    idColumn: "challenge_id",
  },
  {
    type: "witness",
    table: "witnesses",
    fields: ["description"],
    mlaJunction: "witness_mla_sources",
    mlaColumn: "witness_id",
    idJunction: "witness_identifiers",
    idColumn: "witness_id",
  },
  {
    type: "apologetic",
    table: "apologetics",
    fields: ["description"],
    mlaJunction: "apologetic_mla_sources",
    mlaColumn: "apologetic_id",
    idJunction: "apologetic_identifiers",
    idColumn: "apologetic_id",
  },
  {
    type: "world event",
    table: "world_events",
    fields: ["description"],
    mlaJunction: "world_event_mla_sources",
    mlaColumn: "world_event_id",
    idJunction: "world_event_identifiers",
    idColumn: "world_event_id",
  },
  {
    type: "timeline data",
    table: "timeline_data",
    fields: ["description"],
    mlaJunction: "timeline_data_mla_sources",
    mlaColumn: "timeline_data_id",
    idJunction: "timeline_data_identifiers",
    idColumn: "timeline_data_id",
  },
  {
    type: "evidence",
    table: "evidence",
    fields: ["description"],
    mlaJunction: "evidence_mla_sources",
    mlaColumn: "evidence_id",
    idJunction: "evidence_identifiers",
    idColumn: "evidence_id",
  },
];

module.exports = { SOURCES };
