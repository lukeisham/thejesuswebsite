/**
 * What differs between the record list pages. admin-record-list.js draws each
 * list from its row here, and a page names its row in data-list on <body>. A
 * key is both the API path and the publish type, so /<key>/admin, /<key>/:id
 * and /publish/<key>/:id must all exist. `nav` is the page's key in the menu.
 */

"use strict";

(function () {
  // The periods of the historiography_period CHECK in database/schema.sql.
  var HISTORIOGRAPHY_LABELS = {
    "early-church": "Early Church (1st–5th c.)",
    medieval: "Medieval (5th–15th c.)",
    "reformation-early-modern": "Reformation & Early Modern (16th–18th c.)",
    "enlightenment-old-quest": "Enlightenment & Old Quest (1778–1906)",
    "no-quest-period-of-silence": "No Quest / Period of Silence (1906–1953)",
    "second-quest-new-quest": "Second Quest / New Quest (1953–1970s)",
    "third-quest": "Third Quest (1980s–1990s)",
    contemporary: "Contemporary (21st c.)",
  };

  // Timeline eras and periods are stored as joined words: "GalileeMinistry".
  const words = (code) => code?.replace(/([a-z])([A-Z])/g, "$1 $2");

  const newest = (a, b) => (b.created_at || "").localeCompare(a.created_at || "");
  const byTitle = (a, b) => (a.title || "").localeCompare(b.title || "");
  const byRank = (a, b) => (a.challenge_rank_number || 0) - (b.challenge_rank_number || 0);

  const CREATED = { label: "Created", value: (record) => Admin.formatDate(record.created_at) };
  const CHALLENGE_PAGES = ["popular-challenges", "academic-challenges"];

  const challenges = (adjective, nav) => ({
    nav, noun: `${adjective.toLowerCase()} challenge`, plural: `${adjective} Challenges`,
    newLabel: `+ New ${adjective} Challenge`, title: "challenge_title", sort: byRank,
    columns: [{ label: "Rank", value: (record) => record.challenge_rank_number }],
  });
  const documents = (noun, plural, title) => ({
    nav: undefined, noun, plural, newLabel: `+ New ${title}`, title: "title", columns: [],
  });

  const LIST_KINDS = {
    evidence: {
      nav: "evidence", noun: "evidence record", plural: "Evidence", newLabel: "+ New Evidence",
      title: "title", sort: byTitle,
      actions: [{ label: "Bulk Ops", href: "bulk.html", variant: "ghost" }],
      columns: [
        { label: "Category", badge: true, value: (record) => record.gospel_category },
        { label: "Era", value: (record) => words(record.timeline_era) },
        { label: "Period", value: (record) => words(record.timeline_period) },
        { label: "Map Location", value: (record) => record.map_location },
      ],
      filters: [
        { label: "Category", field: "gospel_category" },
        { label: "Era", field: "timeline_era", text: words },
        { label: "Location", field: "map_location" },
      ],
    },
    essays: {
      nav: "essays", noun: "essay", plural: "Essays", newLabel: "+ New Essay",
      title: "essay_title", sort: newest, columns: [CREATED],
    },
    "blog-posts": {
      nav: "blog", noun: "blog post", plural: "Blog Posts", newLabel: "+ New Post",
      title: "blog_title", sort: newest, columns: [CREATED],
    },
    responses: {
      nav: "debate", noun: "response", plural: "Debate Responses", newLabel: "+ New Response",
      title: "response_title", sort: newest,
      // A response holds only challenge_id, and a challenge is in one of two lists.
      lookups: CHALLENGE_PAGES,
      columns: [
        {
          label: "Challenge",
          value: (record, found) => found.get(record.challenge_id),
        },
        CREATED,
      ],
    },
    historiography: {
      // The server's order: by period, then newest.
      nav: "historiography", noun: "historiography article", plural: "Historiography",
      newLabel: "+ New Article", title: "essay_title",
      columns: [
        { label: "Period", value: (record) => HISTORIOGRAPHY_LABELS[record.historiography_period] ?? record.historiography_period },
        CREATED,
      ],
    },
    "popular-challenges": challenges("Popular", "popular-challenges"),
    "academic-challenges": challenges("Academic", "academic-challenges"),
    witnesses: {
      ...documents("witness", "Witnesses", "Witness"), nav: "witnesses",
      columns: [{ label: "Type", value: (record) => words(record.witness_type)?.replace(/^./, (c) => c.toUpperCase()) }],
    },
    apologetics: { ...documents("apologetic record", "Apologetics", "Apologetic Record"), nav: "apologetics" },
    "world-events": { ...documents("world event", "World Events", "World Event"), nav: "world-events" },
    "timeline-data": {
      ...documents("timeline-data record", "Timeline Data", "Timeline-Data Record"), nav: "timeline-data",
      columns: [{ label: "Fact", value: (record) => record.fact_key }],
    },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = { LIST_KINDS };
  else window.LIST_KINDS = LIST_KINDS;
})();
