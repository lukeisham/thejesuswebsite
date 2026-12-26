// The two record types that live in their own tables beside `witnesses`. Models,
// search, sitemap, pages, collections and the derived lists build their entries
// from this list, so a third type is added here and in database/schema.sql.
//
// type: the API path, publish type, search type and resource list key.
// link: the prefix of its junction tables and their id column.
// byline: the column that lists, search and collections show beside a title.

const RECORD_TYPES = [
  {
    type: "apologetics", table: "apologetics", link: "apologetic", byline: "author",
    codePrefix: "AP", label: "Apologetics",
  },
  {
    type: "world-events", table: "world_events", link: "world_event", byline: "location",
    codePrefix: "WE", label: "World Events",
  },
];

module.exports = { RECORD_TYPES };
