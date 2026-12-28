#!/usr/bin/env node
// generate-sitemap.js — database-driven sitemap.xml generator.
//
// Queries every published content table for its slug + modification date,
// builds absolute https://thejesuswebsite.org/… URLs for all list and
// detail pages, and writes frontend/sitemap.xml. Uses only Node built-ins
// plus the existing better-sqlite3 config.
//
// A <lastmod> says when the page's content last changed, so a search engine
// can skip pages that did not (setup/ARCHITECTURE/publishing.md, row 15). A
// page with no known date has no <lastmod>: a guessed "today" on every run
// teaches search engines to ignore the field for the whole site.
//
// Run:  npm run sitemap   or   node scripts/generate-sitemap.js. deploy.sh runs
// it, and services/page-sync.js calls writeSitemap() after each page change.
//
// This script is the source of truth for the sitemap: it overwrites the file,
// so a hand edit is lost. robots.txt points crawlers at /sitemap.xml.

const path = require("path");
const { execFileSync } = require("child_process");
const db = require("../config");
const mmddModel = require("../models/mmdd.model");
const { safeWriteFile } = require("../lib/io-guard");

const BASE_URL = "https://thejesuswebsite.org";
const REPO_DIR = path.resolve(__dirname, "..", "..");
const OUTPUT_PATH = path.join(REPO_DIR, "frontend", "sitemap.xml");

/**
 * Escape XML special characters in text content.
 */
function xmlEscape(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// SQLite writes CURRENT_TIMESTAMP in UTC and without a zone. JavaScript reads that
// form as local time, which moves the date by a day on a computer outside UTC.
const SQLITE_TIMESTAMP = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/;

/**
 * Format a Date or date-like value as YYYY-MM-DD for sitemap <lastmod>.
 * Returns null if the value is not a valid date.
 */
function formatDate(value) {
  if (!value) return null;
  const d = new Date(typeof value === "string" ? value.replace(SQLITE_TIMESTAMP, "$1T$2Z") : value);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

// ── Section / index pages ────────────────────────────────────────────────────
//
// Each is a hand-written file in frontend/. `lists` names the content tables
// whose published records the page shows, so a new or edited record also
// dates the page that lists it.

const SECTION_PAGES = [
  { loc: "/", priority: "1.0", changefreq: "weekly" },
  { loc: "/evidence/", priority: "0.9", changefreq: "weekly", lists: ["evidence"] },
  { loc: "/evidence/search.html", priority: "0.8", changefreq: "weekly", lists: ["evidence"] },
  { loc: "/evidence/arbor.html", priority: "0.7", changefreq: "monthly" },
  // Pathways stays out until the admin switches it on in the MMDD Editor.
  { loc: "/evidence/mmdd.html", priority: "0.7", changefreq: "monthly", listedWhen: () => mmddModel.isPublic(db) },
  { loc: "/evidence/timeline/", priority: "0.7", changefreq: "monthly", lists: ["evidence"] },
  { loc: "/evidence/maps/", priority: "0.7", changefreq: "monthly" },
  {
    loc: "/evidence/maps/roman-empire.html",
    priority: "0.7",
    changefreq: "monthly",
  },
  { loc: "/evidence/maps/levant.html", priority: "0.7", changefreq: "monthly" },
  { loc: "/evidence/maps/judea.html", priority: "0.7", changefreq: "monthly" },
  {
    loc: "/evidence/maps/galilee.html",
    priority: "0.7",
    changefreq: "monthly",
  },
  {
    loc: "/evidence/maps/jerusalem.html",
    priority: "0.7",
    changefreq: "monthly",
  },
  {
    loc: "/evidence/maps/roman-empire/zoom-roman-empire.html",
    priority: "0.6",
    changefreq: "monthly",
  },
  {
    loc: "/evidence/maps/levant/zoom-levant.html",
    priority: "0.6",
    changefreq: "monthly",
  },
  {
    loc: "/evidence/maps/judea/zoom-judea.html",
    priority: "0.6",
    changefreq: "monthly",
  },
  {
    loc: "/evidence/maps/galilee/zoom-galilee.html",
    priority: "0.6",
    changefreq: "monthly",
  },
  {
    loc: "/evidence/maps/jerusalem/zoom-jerusalem.html",
    priority: "0.6",
    changefreq: "monthly",
  },
  { loc: "/contextual-essays/", priority: "0.7", changefreq: "monthly", lists: ["context_essays"] },
  { loc: "/debate/", priority: "0.8", changefreq: "monthly" },
  { loc: "/debate/wikipedia.html", priority: "0.7", changefreq: "weekly" },
  {
    loc: "/debate/historiography/",
    priority: "0.7",
    changefreq: "monthly",
    lists: ["historiography"],
  },
  {
    loc: "/debate/responses/",
    priority: "0.7",
    changefreq: "monthly",
    lists: ["responses"],
  },
  {
    loc: "/debate/popular-challenges.html",
    priority: "0.7",
    changefreq: "weekly",
  },
  {
    loc: "/debate/academic-challenges.html",
    priority: "0.7",
    changefreq: "weekly",
  },
  { loc: "/news-and-blog/", priority: "0.8", changefreq: "weekly", lists: ["blog_posts"] },
  { loc: "/news-and-blog/blog/", priority: "0.7", changefreq: "weekly", lists: ["blog_posts"] },
  { loc: "/news-and-blog/news/", priority: "0.7", changefreq: "weekly" },
  { loc: "/resources/", priority: "0.6", changefreq: "monthly" },
  {
    loc: "/resources/sermons-and-sayings.html",
    priority: "0.5",
    changefreq: "monthly",
  },
  { loc: "/resources/parables.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/resources/objects.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/resources/people.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/resources/spiritual-entities.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/resources/sites.html", priority: "0.5", changefreq: "monthly", lists: ["archaeological_sites"] },
  { loc: "/resources/ot-verses.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/resources/ot-predictions.html", priority: "0.5", changefreq: "monthly" },
  {
    loc: "/resources/internal-witnesses.html",
    priority: "0.5",
    changefreq: "monthly",
  },
  {
    loc: "/resources/external-witnesses.html",
    priority: "0.5",
    changefreq: "monthly",
  },
  { loc: "/resources/places.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/resources/map-labels.html", priority: "0.5", changefreq: "monthly" },
  {
    loc: "/resources/world-events.html",
    priority: "0.5",
    changefreq: "monthly",
  },
  { loc: "/resources/miracles.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/resources/events.html", priority: "0.5", changefreq: "monthly" },
  {
    loc: "/resources/apologetics.html",
    priority: "0.5",
    changefreq: "monthly",
  },
  {
    loc: "/resources/manuscripts.html",
    priority: "0.5",
    changefreq: "monthly",
  },
  { loc: "/resources/sources.html", priority: "0.5", changefreq: "monthly" },
  { loc: "/collections/", priority: "0.7", changefreq: "monthly", lists: ["collections"] },
  {
    loc: "/collections/old-testament-prophecies.html",
    priority: "0.7",
    changefreq: "monthly",
    lists: ["evidence"],
  },
  {
    loc: "/collections/named-in-the-gospels.html",
    priority: "0.7",
    changefreq: "monthly",
    lists: ["evidence"],
  },
  { loc: "/collections/rembrandt.html", priority: "0.7", changefreq: "monthly" },
  { loc: "/about.html", priority: "0.6", changefreq: "monthly" },
];

// ── Content type → URL mapping ───────────────────────────────────────────────
//
// URL patterns MUST match the frontend router (getResultUrl in search.js,
// getSegment-based URL parsing in each detail module).

const CONTENT_TYPES = [
  {
    table: "evidence",
    urlPrefix: "/evidence/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.8",
  },
  {
    table: "archaeological_sites",
    urlPrefix: "/evidence/sites/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "witnesses",
    urlPrefix: "/resources/witnesses/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "apologetics",
    urlPrefix: "/resources/apologetics/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "world_events",
    urlPrefix: "/resources/world-events/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "context_essays",
    urlPrefix: "/contextual-essays/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "responses",
    urlPrefix: "/debate/responses/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "blog_posts",
    urlPrefix: "/news-and-blog/blog/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "collections",
    urlPrefix: "/collections/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "historiography",
    urlPrefix: "/debate/historiography/",
    slugColumn: "slug",
    dateColumn: "updated_at",
    priority: "0.7",
  },
  {
    table: "challenges",
    urlPrefix: "/debate/popular-challenges/",
    slugColumn: "slug",
    dateColumn: null,
    priority: "0.7",
    extraWhere: "AND academic_popular = 'popular'",
  },
  {
    table: "challenges",
    urlPrefix: "/debate/academic-challenges/",
    slugColumn: "slug",
    dateColumn: null,
    priority: "0.7",
    extraWhere: "AND academic_popular = 'academic'",
  },
  {
    table: "news_articles",
    urlPrefix: "/news-and-blog/news/",
    slugColumn: "slug",
    dateColumn: null,
    priority: "0.7",
  },
];

// ── Dates ────────────────────────────────────────────────────────────────────

/** frontend/ file that serves a section address: "/a/" is a/index.html. */
function sectionFile(loc) {
  const relative = loc.endsWith("/") ? `${loc}index.html` : loc;
  return `frontend${relative}`;
}

/**
 * Date of the last commit that changed each file, from one `git log` run.
 * Commit date, not author date: a page changes for visitors when its commit
 * reaches main. Files git cannot date are left out, so their pages get no
 * <lastmod> rather than a guess.
 *
 * @param {string[]} files  Paths relative to the repository root.
 * @returns {Map<string, string>} File → YYYY-MM-DD.
 */
function lastCommitDates(files) {
  const dates = new Map();
  let log;
  try {
    log = execFileSync("git", ["log", "--format=%x00%cI", "--name-only", "--", ...files], {
      cwd: REPO_DIR,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 10000,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    console.error("[sitemap] git log failed; section pages get no <lastmod>:", error.message);
    return dates;
  }
  let commitDate = null;
  for (const line of log.split("\n")) {
    if (line.startsWith("\0")) commitDate = formatDate(line.slice(1));
    else if (line && commitDate && !dates.has(line)) dates.set(line, commitDate);
  }
  return dates;
}

/** Newest published date in a table, through its CONTENT_TYPES date column. */
function newestRecordDate(table) {
  const type = CONTENT_TYPES.find((t) => t.table === table && t.dateColumn);
  if (!type) throw new Error(`No dated content type for table ${table}`);
  // Names come from CONTENT_TYPES, never from input (SQL-4).
  const row = db.prepare(`SELECT MAX(${type.dateColumn}) AS newest FROM ${type.table} WHERE published_draft = 1`).get();
  return formatDate(row.newest);
}

/** The later of two YYYY-MM-DD dates; null when both are missing. */
function laterDate(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return a > b ? a : b;
}

// ── Build the sitemap ────────────────────────────────────────────────────────

function buildSitemap() {
  const urls = [];

  // 1. Section / index pages: the later of the file's last commit and the
  //    newest record the page lists.
  const fileDates = lastCommitDates(SECTION_PAGES.map((page) => sectionFile(page.loc)));
  for (const page of SECTION_PAGES) {
    if (page.listedWhen && !page.listedWhen()) continue;
    const listed = (page.lists || []).map(newestRecordDate).reduce(laterDate, null);
    urls.push({
      loc: `${BASE_URL}${page.loc}`,
      lastmod: laterDate(fileDates.get(sectionFile(page.loc)), listed),
      changefreq: page.changefreq,
      priority: page.priority,
    });
  }

  // 2. Detail pages from each content type. A type without a date column, or
  //    a row without a date, gets no <lastmod>.
  for (const type of CONTENT_TYPES) {
    const dateSelect = type.dateColumn
      ? `${type.dateColumn} AS mod_date`
      : "NULL AS mod_date";

    const rows = db
      .prepare(
        `SELECT ${type.slugColumn} AS slug, ${dateSelect}
         FROM ${type.table}
         WHERE published_draft = 1
           AND ${type.slugColumn} IS NOT NULL
           ${type.extraWhere || ""}`,
      )
      .all();

    for (const row of rows) {
      urls.push({
        loc: `${BASE_URL}${type.urlPrefix}${encodeURIComponent(row.slug)}`,
        lastmod: formatDate(row.mod_date),
        priority: type.priority,
      });
    }
  }

  return urls;
}

function renderXml(urls) {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  for (const url of urls) {
    xml += "  <url>\n";
    xml += `    <loc>${xmlEscape(url.loc)}</loc>\n`;
    if (url.lastmod) {
      xml += `    <lastmod>${url.lastmod}</lastmod>\n`;
    }
    if (url.changefreq) {
      xml += `    <changefreq>${url.changefreq}</changefreq>\n`;
    }
    if (url.priority) {
      xml += `    <priority>${url.priority}</priority>\n`;
    }
    xml += "  </url>\n";
  }

  xml += "</urlset>\n";
  return xml;
}

// ── Main ─────────────────────────────────────────────────────────────────────

/**
 * Build the sitemap and write it. services/page-sync.js calls this after a page
 * changes, so it must not end the process.
 *
 * @param {string} [outputPath]
 * @returns {{ ok: boolean, count?: number, error?: string }}
 */
function writeSitemap(outputPath = OUTPUT_PATH) {
  const urls = buildSitemap();
  const result = safeWriteFile(outputPath, renderXml(urls));
  if (!result.ok) return { ok: false, error: `Failed to write ${outputPath} (${result.code})` };
  return { ok: true, count: urls.length };
}

function main() {
  const result = writeSitemap();
  if (!result.ok) {
    console.error(`[sitemap] ${result.error}`);
    process.exit(1);
  }
  console.log(
    `[sitemap] Wrote ${result.count} URLs to ${path.relative(process.cwd(), OUTPUT_PATH)}`,
  );
}

if (require.main === module) {
  main();
}

module.exports = { buildSitemap, renderXml, writeSitemap, sectionFile, CONTENT_TYPES, SECTION_PAGES };
