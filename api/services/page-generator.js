// page-generator.js — static page generator service.
//
// Writes one real HTML file per published row, so search engines and the first
// paint read the page head without running a script. services/page-sync.js calls
// it after each record write, and scripts/regenerate-pages.js calls it at deploy.
// See setup/ARCHITECTURE/publishing.md.

const fs = require("fs");
const path = require("path");
const db = require("../config");
const { CONTENT_PAGES } = require("../config/content-pages");
const { safeReadFile, safeMkdir, safeWriteFile } = require("../lib/io-guard");
const { escapeHTML } = require("../lib/escape-html");
const { existingAvifPath } = require("../lib/image-display-copy");
const { plainText } = require("../lib/rich-text-document");

// Named columns, not SELECT * (SQL-9). A new column in
// database/schema.sql reaches a response only after it is added here.
const SETTINGS_COLUMNS = "id, title, description, og_image";

const BASE_URL = "https://thejesuswebsite.org";

/**
 * Make a site-relative picture path absolute. Social previews need a full URL.
 * Pictures are stored as `/uploads/...` (routes/uploads.js), so this is the
 * usual case. A full URL, or a protocol-relative `//host` address, is kept as it is.
 *
 * @param {string} address - A stored picture path or URL, or "".
 * @returns {string}
 */
function absoluteAddress(address) {
  return address.startsWith("/") && !address.startsWith("//")
    ? `${BASE_URL}${address}`
    : address;
}

// Must equal the `sizes` of the primary picture in
// frontend/assets/js/evidence-detail.js, or the browser can preload one file and
// then fetch another (api/tests/guide-publishing.test.js).
const PRIMARY_IMAGE_SIZES = "(max-width: 767px) calc(100vw - 32px), 720px";

// ── Site settings ────────────────────────────────────────────────────────────

/**
 * Read the singleton site_settings row. Not cached: the API process lives
 * across settings saves, and a page published after a save must use the new
 * values.
 */
function getSettings() {
  return db.prepare("SELECT " + SETTINGS_COLUMNS + " FROM site_settings WHERE id = 1").get();
}

/**
 * Truncate text to a maximum length, appending an ellipsis if needed.
 *
 * @param {string|null} text
 * @param {number} maxLen
 * @returns {string}
 */
function truncate(text, maxLen) {
  if (!text) return "";
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd() + "\u2026";
}

// ── SEO block renderer ───────────────────────────────────────────────────────

/**
 * Preload the primary picture, which the page script draws only after its API
 * read. The attributes repeat that <img> tag: with a stored size and a display
 * copy it has a srcset, otherwise only a src. An AVIF copy replaces its source,
 * as it does in frontend/assets/js/evidence-detail.js.
 *
 * @param {string} image - Address of the storage copy.
 * @param {Object} row - The database row.
 * @returns {string} One <link> line.
 */
function renderImagePreload(image, row) {
  const width = Number(row.image_width);
  const large = existingAvifPath(image) || image;
  const display = existingAvifPath(row.image_display_path) || row.image_display_path;
  const source =
    display && width && row.image_height
      ? `imagesrcset="${escapeHTML(display)} 720w, ${escapeHTML(large)} ${width}w" imagesizes="${PRIMARY_IMAGE_SIZES}"`
      : `href="${escapeHTML(large)}"`;
  return `  <link rel="preload" as="image" fetchpriority="high" ${source}>\n`;
}

/**
 * The meta description text for a row: the plain-text shadow the config
 * names, collapsed to one line. A row whose shadow is missing derives
 * it from the body document, so document JSON is never embedded in the
 * generated head.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string}
 */
function metaDescription(config, row) {
  if (!config.descriptionColumn) return "";
  let text = row[config.descriptionColumn] || "";
  if (!text) {
    const bodyField = (config.bodyFields || []).find(
      (entry) => entry.plainColumn === config.descriptionColumn,
    );
    const body = bodyField ? row[bodyField.field] : null;
    if (body) {
      try {
        text = plainText(body, bodyField.field);
      } catch {
        text = "";
      }
    }
  }
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Build the complete <head> SEO replacement block for a content item.
 * This replaces the <!-- SEO --> placeholder in the template.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string} HTML fragment for <head>
 */
function renderSeoBlock(config, row) {
  const settings = getSettings();
  const siteName = settings.title;
  const title = row[config.titleColumn] || "";
  const description = metaDescription(config, row);
  // The sharing image is the record picture the config names in
  // imageColumn, or the site default when the record has none. Only a
  // preloadImageColumn picture is preloaded: a thumbnail is a sharing and
  // list picture, not the page's primary picture.
  const ogImage = absoluteAddress(
    (config.imageColumn ? row[config.imageColumn] || "" : "") ||
      settings.og_image ||
      "",
  );
  const canonicalUrl = `${BASE_URL}${config.urlPattern}${encodeURIComponent(row.slug)}`;
  const datePublished = config.dateColumn ? row[config.dateColumn] : null;

  let html = "";

  html += `  <title>${escapeHTML(title)} — ${escapeHTML(config.sectionLabel)} — ${escapeHTML(siteName)}</title>\n`;

  if (description) {
    html += `  <meta name="description" content="${escapeHTML(truncate(description, 160))}">\n`;
  }
  html += `  <meta name="robots" content="index, follow">\n`;

  html += `  <meta property="og:title" content="${escapeHTML(title)} — ${escapeHTML(config.sectionLabel)} — ${escapeHTML(siteName)}">\n`;
  if (description) {
    html += `  <meta property="og:description" content="${escapeHTML(truncate(description, 160))}">\n`;
  }
  html += `  <meta property="og:type" content="article">\n`;
  html += `  <meta property="og:site_name" content="${escapeHTML(siteName)}">\n`;
  html += `  <meta property="og:url" content="${escapeHTML(canonicalUrl)}">\n`;
  if (ogImage) {
    html += `  <meta property="og:image" content="${escapeHTML(ogImage)}">\n`;
  }

  html += `  <meta name="twitter:card" content="summary_large_image">\n`;
  if (ogImage) {
    html += `  <meta name="twitter:image" content="${escapeHTML(ogImage)}">\n`;
  }

  html += `  <link rel="canonical" href="${escapeHTML(canonicalUrl)}">\n`;

  // The page script reads this row from the API once its imports have loaded.
  // Preloading it here starts that request when the HTML arrives. The address
  // and `crossorigin` must match the fetch in frontend/assets/js/api.js, or
  // the browser sends a second request. config.type is also the API path
  // (api/tests/guide-publishing.test.js checks it for every type).
  html += `  <link rel="preload" as="fetch" crossorigin href="${escapeHTML(`/api/${config.type}/${encodeURIComponent(row.slug)}`)}">\n`;

  if (config.preloadImageColumn && row[config.preloadImageColumn]) {
    html += renderImagePreload(row[config.preloadImageColumn], row);
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": config.jsonLdType,
    headline: title,
    url: canonicalUrl,
  };
  if (description) jsonLd.description = truncate(description, 160);
  if (datePublished) jsonLd.datePublished = datePublished;
  if (config.jsonLdType === "ScholarlyArticle") {
    jsonLd.author = { "@type": "Person", name: "Luke Isham" };
  }
  if (
    config.jsonLdType === "BlogPosting" ||
    config.jsonLdType === "NewsArticle"
  ) {
    jsonLd.author = { "@type": "Person", name: "Luke Isham" };
  }
  // escapeHTML() cannot be used inside a script, and JSON.stringify leaves `<` as
  // it is, so a title with `</script>` would end the block. \u003c is the same
  // character to a JSON reader (HTML-6).
  const jsonLdText = JSON.stringify(jsonLd).replace(/</g, "\\u003c");
  html += `  <script type="application/ld+json">\n  ${jsonLdText}\n  </script>\n`;

  return html;
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Generate a static HTML page for a single published content item.
 * Reads the template, replaces the <!-- SEO --> placeholder with per-item
 * metadata, and writes the output file.
 *
 * @param {string} type - Content type key (e.g. "evidence", "blog-posts")
 * @param {string} slug - The item's URL slug
 * @returns {{ ok: boolean, path?: string, error?: string }}
 */
function generatePage(type, slug) {
  const config = CONTENT_PAGES[type];
  if (!config) {
    return { ok: false, error: `Unknown content type: ${type}` };
  }

  if (!slug || typeof slug !== "string") {
    return { ok: false, error: "A slug is required." };
  }

  if (config.reservedSlugs.includes(slug)) {
    return { ok: false, error: `Refusing to overwrite reserved filename: ${slug}.html` };
  }

  if (!fs.existsSync(config.templatePath)) {
    return {
      ok: false,
      error: `Template not found: ${config.templatePath}`,
    };
  }
  const readResult = safeReadFile(config.templatePath);
  if (!readResult.ok) {
    return {
      ok: false,
      error: `Failed to read template: ${config.templatePath} (${readResult.code})`,
    };
  }
  const template = readResult.data;

  // A template without the placeholder would ship pages with no SEO head (JS-2).
  if (!template.includes("<!-- SEO -->")) {
    return {
      ok: false,
      error: `Template is missing the <!-- SEO --> placeholder: ${config.templatePath}`,
    };
  }

  const row = db
    .prepare(
      `SELECT * FROM ${config.table}
       WHERE ${config.slugColumn} = ?
         AND published_draft = 1
         ${config.extraWhere || ""}`,
    )
    .get(slug);

  if (!row) {
    return {
      ok: false,
      error: `No published row found for slug "${slug}" in ${config.table}`,
    };
  }

  const seoBlock = renderSeoBlock(config, row);

  // A function, because a string replacement reads `$&` in a title as a pattern.
  const output = template.replace("<!-- SEO -->", () => seoBlock);
  const outputPath = path.join(config.outputDir, `${slug}.html`);

  if (!fs.existsSync(config.outputDir)) {
    const mkdirResult = safeMkdir(config.outputDir);
    if (!mkdirResult.ok) {
      return {
        ok: false,
        error: `Failed to create output directory: ${config.outputDir} (${mkdirResult.code})`,
      };
    }
  }

  // safeWriteFile writes a temp file and renames it (api/lib/io-guard.js), so a
  // crash mid-write never leaves a half-written page.
  const writeResult = safeWriteFile(outputPath, output);
  if (!writeResult.ok) {
    return {
      ok: false,
      error: `Failed to write page: ${outputPath} (${writeResult.code})`,
    };
  }

  return { ok: true, path: outputPath };
}

/**
 * Remove a generated static page (called on unpublish).
 *
 * Refuses the reserved names of the type, so no record can unlink a tracked page
 * or a template.
 *
 * @param {string} type - Content type key
 * @param {string} slug - The item's URL slug
 * @returns {{ ok: boolean, error?: string }}
 */
function removePage(type, slug) {
  const config = CONTENT_PAGES[type];
  if (!config) {
    return { ok: false, error: `Unknown content type: ${type}` };
  }

  if (!slug || typeof slug !== "string") {
    return { ok: false, error: "A slug is required." };
  }

  if (config.reservedSlugs.includes(slug)) {
    return {
      ok: false,
      error: `Refusing to remove reserved filename: ${slug}.html`,
    };
  }

  const outputPath = path.join(config.outputDir, `${slug}.html`);

  if (!fs.existsSync(outputPath)) {
    return { ok: true }; // Already gone — not an error.
  }

  fs.unlinkSync(outputPath);
  return { ok: true };
}

/**
 * Generate pages for all published content items across all types.
 * Returns a summary of successes and failures.
 *
 * @returns {{ generated: number, errors: string[] }}
 */
function generateAll() {
  let generated = 0;
  const errors = [];

  for (const type of Object.keys(CONTENT_PAGES)) {
    const config = CONTENT_PAGES[type];

    const rows = db
      .prepare(
        `SELECT ${config.slugColumn} AS slug
         FROM ${config.table}
         WHERE published_draft = 1
           AND ${config.slugColumn} IS NOT NULL
           ${config.extraWhere || ""}`,
      )
      .all();

    for (const row of rows) {
      const result = generatePage(type, row.slug);
      if (result.ok) {
        generated++;
      } else {
        errors.push(`${type}/${row.slug}: ${result.error}`);
      }
    }
  }

  return { generated, errors };
}

module.exports = { generatePage, removePage, generateAll };
