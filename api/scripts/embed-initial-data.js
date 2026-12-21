#!/usr/bin/env node
// embed-initial-data.js — embed deploy-time data snapshots into list/visual pages
// so first paint shows content immediately with no API round-trip (SR-3).
//
// deploy.sh runs this after `npm run pages`, against the server's database. Each
// page script reads its block by the scriptId below, so a renamed id leaves that
// page with no first-paint data.
//
// Run:  npm run embed-data   or   node scripts/embed-initial-data.js

const fs = require("fs");
const path = require("path");
const db = require("../config");
const { getTimelineNodes } = require("../models/timeline.model");
const { escapeHTML } = require("../lib/escape-html");

const FRONTEND_DIR = path.resolve(__dirname, "..", "..", "frontend");

// ── Page definitions ──────────────────────────────────────────────────────────

/**
 * Each entry describes a page that needs embedded data:
 *   file      — path relative to FRONTEND_DIR
 *   scriptId  — id attribute for the <script> block
 *   query     — function that returns the data object/array to embed
 */
const PAGES = [
  // ── Evidence list ───────────────────────────────────────────────────────────
  {
    file: "evidence/index.html",
    scriptId: "evidence-list-data",
    // frontend/assets/js/evidence-list.js paints these rows first. A field that it
    // shows but this SELECT omits is blank until its live fetch ends. The order
    // must equal that of getAllPublished in api/models/evidence.model.js, or the
    // first paint shows different rows from the live list.
    query: () => {
      return db
        .prepare(
          `SELECT id, slug, title, primary_verse, timeline_era,
                  gospel_category, map_location, thumbnail_path
           FROM evidence
           WHERE published_draft = 1
           ORDER BY created_at DESC`,
        )
        .all();
    },
  },

  // ── Search (empty payload — form is already above the fold) ─────────────────
  {
    file: "evidence/search.html",
    scriptId: "search-data",
    query: () => [],
  },

  // ── Arbor ───────────────────────────────────────────────────────────────────
  {
    file: "evidence/arbor.html",
    scriptId: "arbor-data",
    query: () => {
      // A node with no arbor_nodes row keeps x and y as NULL. The renderer skips
      // such nodes, so the LEFT JOIN is correct.
      const nodes = db
        .prepare(
          `SELECT e.id, e.slug, e.title, e.timeline_era, e.gospel_category,
                  e.map_location, e.primary_verse, e.description,
                  an.x AS x, an.y AS y
           FROM evidence e
           LEFT JOIN arbor_nodes an ON an.evidence_id = e.id
           WHERE e.published_draft = 1
           ORDER BY e.id ASC`,
        )
        .all();

      // waypoints is stored as JSON text; the renderer needs an array (or null).
      const edges = db
        .prepare(
          `SELECT source_id, target_id, relationship_type, sort_order, waypoints
           FROM arbor_edges
           ORDER BY sort_order ASC, id ASC`,
        )
        .all()
        .map((edge) => ({ ...edge, waypoints: edge.waypoints ? JSON.parse(edge.waypoints) : null }));

      return { nodes, edges };
    },
  },

  // ── Timeline era pages ──────────────────────────────────────────────────────
  // One page per era. <body data-initial-era="EraKey"> picks the era that the
  // page opens at, so every page embeds the same events.
  {
    file: "evidence/timeline/early-life.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },
  {
    file: "evidence/timeline/galilee-ministry.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },
  {
    file: "evidence/timeline/judean-ministry.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },
  {
    file: "evidence/timeline/life.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },
  {
    file: "evidence/timeline/old-testament.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },
  {
    file: "evidence/timeline/passion-week.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },
  {
    file: "evidence/timeline/post-passion.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },
  {
    file: "evidence/timeline/pre-incarnation.html",
    scriptId: "timeline-data",
    query: queryTimelineSnapshot,
  },

  // ── Map region pages ────────────────────────────────────────────────────────
  // Each map page has <body data-map-key="..."> — embed map + pins for that key.
  {
    file: "evidence/maps/roman-empire.html",
    scriptId: "map-data",
    query: () => queryMapForKey("roman-empire"),
  },
  {
    file: "evidence/maps/levant.html",
    scriptId: "map-data",
    query: () => queryMapForKey("levant"),
  },
  {
    file: "evidence/maps/judea.html",
    scriptId: "map-data",
    query: () => queryMapForKey("judea"),
  },
  {
    file: "evidence/maps/galilee.html",
    scriptId: "map-data",
    query: () => queryMapForKey("galilee"),
  },
  {
    file: "evidence/maps/jerusalem.html",
    scriptId: "map-data",
    query: () => queryMapForKey("jerusalem"),
  },
];

// ── Query helpers ─────────────────────────────────────────────────────────────

// The era pages paint this snapshot first and re-render only if the live
// fetch differs (frontend/assets/js/timeline/timeline-interactions.js). The
// comparison is JSON text, so this is the same query as the live /timeline/nodes
// route with no era: an era page draws every era and fades the others.
function queryTimelineSnapshot() {
  return getTimelineNodes();
}

function queryMapForKey(mapKey) {
  const mapRow = db
    .prepare(
      `SELECT id, map_key, map_name, description, image_path FROM maps WHERE map_key = ?`,
    )
    .get(mapKey);

  if (!mapRow) return null;

  const pins = db
    .prepare(
      `SELECT mp.id, mp.label, mp.x, mp.y, mp.evidence_id,
              e.slug AS evidence_slug, e.title AS evidence_title,
              e.timeline_era AS timeline_era, e.gospel_category AS gospel_category
       FROM map_pins mp
       LEFT JOIN evidence e ON e.id = mp.evidence_id
       WHERE mp.map_id = ?
       ORDER BY mp.id ASC`,
    )
    .all(mapRow.id);

  return {
    map_key: mapRow.map_key,
    map_name: mapRow.map_name,
    description: mapRow.description,
    image_path: mapRow.image_path,
    pins,
  };
}

// ── HTML injection ────────────────────────────────────────────────────────────

/**
 * Remove the blocks and preload links of an earlier run, so that a second run
 * does not add a copy. The match ends at the first </script>, so the data in a
 * block must hold none (safeJsonStringify).
 */
function removeExistingBlocks(html) {
  return html
    .replace(
      /<script\s+type="application\/json"\s+id="[^"]*">[\s\S]*?<\/script>\s*/g,
      "",
    )
    .replace(/<link\s+rel="preload"\s+as="image"[^>]*\sdata-embedded-preload[^>]*>\s*/g, "");
}

/**
 * Add a preload for the map picture to <head>, so the browser starts it with the
 * HTML rather than after the module chain sets #map-image src. The href is the
 * same image_path that maps-render.js assigns (guide: maps.md row 9).
 *
 * @param {string} html
 * @param {string} imagePath - The stored image_path, with its ?v= query.
 * @returns {string}
 */
function injectImagePreload(html, imagePath) {
  const link = `<link rel="preload" as="image" href="${escapeHTML(imagePath)}" fetchpriority="high" data-embedded-preload />\n`;
  // A function, so that a `$` in the path is not read as a replacement pattern.
  return html.replace("</head>", () => link + "</head>");
}

/**
 * Escaping only </ is not enough: text that holds <!--<script stops the closing
 * tag from ending the block. JSON.parse turns \u003c back into <.
 */
function safeJsonStringify(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * Inject an embedded-data block before the first <script type="module"> tag,
 * or at the end of the file if no module script is found.
 */
function injectBlock(html, scriptId, data) {
  const block = `<script type="application/json" id="${scriptId}">\n${safeJsonStringify(data)}\n</script>\n`;

  const match = html.match(/<script\s+type="module"/);
  if (match) {
    return html.slice(0, match.index) + block + html.slice(match.index);
  }

  // Fallback: inject before </body>
  // A function, because a string replacement reads `$&` in the data as a pattern.
  return html.replace("</body>", () => block + "</body>");
}

// ── Main ──────────────────────────────────────────────────────────────────────

function main() {
  let updated = 0;
  let skipped = 0;

  for (const page of PAGES) {
    const filePath = path.join(FRONTEND_DIR, page.file);

    if (!fs.existsSync(filePath)) {
      console.log(`[embed-data] SKIP (file not found): ${page.file}`);
      skipped++;
      continue;
    }

    const data = page.query();
    if (data === null) {
      console.log(`[embed-data] SKIP (no data): ${page.file}`);
      skipped++;
      continue;
    }

    let html = fs.readFileSync(filePath, "utf8");
    html = removeExistingBlocks(html);
    html = injectBlock(html, page.scriptId, data);
    if (data.image_path) html = injectImagePreload(html, data.image_path);
    fs.writeFileSync(filePath, html, "utf8");

    const itemCount = Array.isArray(data)
      ? data.length
      : Object.keys(data).length;
    console.log(`[embed-data] OK  ${page.file} (${itemCount} items)`);
    updated++;
  }

  console.log(`[embed-data] Done: ${updated} updated, ${skipped} skipped`);
}

if (require.main === module) {
  main();
}

module.exports = {
  PAGES,
  removeExistingBlocks,
  injectBlock,
  injectImagePreload,
  safeJsonStringify,
};
