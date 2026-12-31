// page-generator.js — static page generator service.
//
// Writes one real HTML file per published row, so search engines and the first
// paint read the page head, and on a template with PRERENDER placeholders the
// record's text, without running a script. services/page-sync.js calls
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
const { normalizePassageReference } = require("../lib/passage-reference");
const { evidencePurl } = require("../lib/evidence-purl");
const evidenceModel = require("../models/evidence.model");
const siteModel = require("../models/site.model");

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

// The person who publishes the site, as the About page presents him. The
// homepage's WebSite block in frontend/index.html names the same @id, so search
// engines and AI tools join each record to one publisher
// (setup/ARCHITECTURE/publishing.md row 17).
const PUBLISHER = {
  "@type": "Person",
  "@id": `${BASE_URL}/about.html#luke-isham`,
  name: "Luke Isham",
  url: `${BASE_URL}/about.html`,
  jobTitle: "Pastor",
  worksFor: {
    "@type": "Organization",
    name: "Balaclava Presbyterian Church",
    url: "https://www.balaclavapc.org",
  },
  sameAs: ["https://github.com/lukeisham", "https://twitter.com/lukeisham"],
};

// Must equal the `sizes` of the primary picture in
// frontend/assets/js/evidence-detail.js, or the browser can preload one file and
// then fetch another (api/tests/guide-publishing.test.js).
const PRIMARY_IMAGE_SIZES = "(max-width: 767px) calc(100vw - 32px), 720px";

// The `sizes` of the evidence primary picture, as renderPictures() in
// frontend/assets/js/evidence-detail.js computes it; if they differ, the
// preload fetches a second file. A site picture has no height cap and keeps
// PRIMARY_IMAGE_SIZES.
function evidenceImageSizes(width, height) {
  if (!width || !height) return PRIMARY_IMAGE_SIZES;
  const shownWidth = Math.min(720, width, Math.round((480 * width) / height));
  return PRIMARY_IMAGE_SIZES.replace(/720px$/, `${shownWidth}px`);
}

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
      ? `imagesrcset="${escapeHTML(display)} 720w, ${escapeHTML(large)} ${width}w" imagesizes="${evidenceImageSizes(width, Number(row.image_height))}"`
      : `href="${escapeHTML(large)}"`;
  return `  <link rel="preload" as="image" fetchpriority="high" ${source}>\n`;
}

/**
 * The meta description text for a row, collapsed to one line. When the
 * description column is the shadow of a body document, the teaser is
 * derived from that document without footnote text, since a meta
 * description cannot show a note. Otherwise the column is used as it
 * stands. Document JSON is never embedded in the generated head.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string}
 */
function metaDescription(config, row) {
  if (!config.descriptionColumn) return "";
  let text = row[config.descriptionColumn] || "";
  const bodyField = (config.bodyFields || []).find(
    (entry) => entry.plainColumn === config.descriptionColumn,
  );
  const body = bodyField ? row[bodyField.field] : null;
  if (body) {
    try {
      text = plainText(body, bodyField.field, { footnotes: false });
    } catch {
      text = "";
    }
  }
  return text.replace(/\s+/g, " ").trim();
}

/**
 * JSON for a <script> block. escapeHTML() cannot be used inside a script, and
 * JSON.stringify leaves `<` as it is, so a title with `</script>` would end the
 * block. \u003c is the same character to a JSON reader (HTML-6).
 *
 * @param {Object} data
 * @returns {string}
 */
function scriptJson(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * The page's BreadcrumbList: Home, the crumbs the config names, then the
 * record. Null when the page shows no trail, because the list must match
 * the trail a reader sees.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @param {string} title
 * @param {string} canonicalUrl
 * @returns {Object|null}
 */
function breadcrumbList(config, row, title, canonicalUrl) {
  const trail = config.breadcrumbTrail;
  if (!trail) return null;
  const middle = typeof trail === "function" ? trail(row) : trail;
  const crumbs = [
    { name: "Home", item: `${BASE_URL}/` },
    ...middle.map((crumb) => ({ name: crumb.name, item: `${BASE_URL}${crumb.path}` })),
    { name: title, item: canonicalUrl },
  ];
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, ...crumb })),
  };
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
  jsonLd.publisher = { "@id": PUBLISHER["@id"] };
  // applySEO() in frontend/assets/js/evidence-detail.js replaces this block, so
  // it names the same identifier.
  if (config.type === "evidence") jsonLd.identifier = evidencePurl(row.id);
  html += `  <script type="application/ld+json">\n  ${scriptJson(jsonLd)}\n  </script>\n`;

  // A second block, which setSEO() in frontend/assets/js/seo.js leaves in
  // place when the page script replaces the record block above: the record
  // block's publisher @id points into it.
  const graph = [PUBLISHER, breadcrumbList(config, row, title, canonicalUrl)].filter(Boolean);
  html += `  <script type="application/ld+json" data-seo-keep>\n  ${scriptJson({ "@context": "https://schema.org", "@graph": graph })}\n  </script>\n`;

  return html;
}

// ── Body pre-render ──────────────────────────────────────────────────────────
//
// A template that holds a PRERENDER placeholder gets the record's title,
// breadcrumbs, verses and plain text in its <main>, so a crawler that runs no
// script still reads the record, and a <noscript> notice that names what is
// still missing. The page script draws over the same elements
// once its API read returns, and keeps this text when the read fails
// (frontend/assets/js/evidence-detail.js, site-detail.js). Nothing here enters
// the head (Publishing guide rows 13 and 14).

const PRERENDER_MARK = "<!-- PRERENDER:";

// The page script moves figures to the Pictures section and draws videos as
// players, so their caption text would leave the description when it draws.
const BLOCKS_LEFT_TO_THE_SCRIPT = new Set(["figure", "video"]);

/**
 * The plain text of a body document without the blocks the script draws
 * elsewhere and without footnote text, which the script lists under the body
 * instead of inline. Null when the row has no readable document.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string|null}
 */
function documentText(config, row) {
  const bodyField = (config.bodyFields || [])[0];
  const body = bodyField ? row[bodyField.field] : null;
  if (!body) return null;
  try {
    // plainText() validates the filtered copy, so a malformed body still
    // falls back to the plain column.
    const document = typeof body === "string" ? JSON.parse(body) : body;
    const blocks = (document.blocks || []).filter((block) => !BLOCKS_LEFT_TO_THE_SCRIPT.has(block.type));
    return plainText({ ...document, blocks }, bodyField.field, { footnotes: false });
  } catch {
    return null;
  }
}

/**
 * The record's plain text as paragraphs: its body document's text, or the
 * plain column that the config names. Blocks are separated by a blank line
 * (api/lib/rich-text-document.js).
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string[]}
 */
function bodyParagraphs(config, row) {
  const text =
    documentText(config, row) ??
    (config.descriptionColumn ? row[config.descriptionColumn] || "" : "");
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * The verse lines of an evidence row. Like renderHero() in
 * frontend/assets/js/evidence-detail.js, a secondary verse shows only beside a
 * primary one. The links to esv.org are left to the page script.
 *
 * @param {Object} row - The database row
 * @returns {string[]}
 */
function verseLines(row) {
  const primary = normalizePassageReference(row.primary_verse);
  if (!primary) return [];
  return [primary, normalizePassageReference(row.secondary_verse)].filter(Boolean);
}

/**
 * The breadcrumb trail, in the markup of renderBreadcrumbs() in
 * frontend/assets/js/evidence-detail.js, so the script's redraw matches it.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {string} title
 * @returns {string}
 */
function breadcrumbHtml(config, title) {
  return [
    `<span class="breadcrumb-item"><a href="/">Home</a></span>`,
    `<span class="breadcrumb-separator">/</span>`,
    `<span class="breadcrumb-item"><a href="${escapeHTML(config.urlPattern)}">${escapeHTML(config.sectionLabel)}</a></span>`,
    `<span class="breadcrumb-separator">/</span>`,
    `<span class="breadcrumb-item current">${escapeHTML(title)}</span>`,
  ].join("\n");
}

// *title* in italics, as captionHTML() in frontend/assets/js/utils/figures.js
// draws it.
function captionHtml(caption) {
  return escapeHTML(caption).replace(/\*([^*]+)\*/g, "<cite>$1</cite>");
}

/**
 * The primary picture of a row as renderPictures() in
 * frontend/assets/js/evidence-detail.js draws it: the same files, srcset,
 * sizes and box size as renderImagePreload() above, and the effective alt,
 * caption and credit that the evidence read joins from the picture registry.
 * Drawing it here keeps the picture's box from pushing the text down when the
 * script draws the record. Only the evidence primary picture
 * (preloadImageColumn) is drawn; figures inside the body stay with the script.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string} A <figure>, or "" when the row has no picture.
 */
function primaryFigureHtml(config, row) {
  const image = config.preloadImageColumn ? row[config.preloadImageColumn] : null;
  if (!image) return "";
  const registry =
    db.prepare("SELECT alt, caption, credit FROM pictures WHERE image_path = ?").get(image) || {};
  const alt = row.image_alt ?? registry.alt ?? "";
  const caption = row.image_caption ?? registry.caption ?? "";
  const credit = registry.credit || "";
  const width = Number(row.image_width);
  const height = Number(row.image_height);
  const hasSize = Boolean(width && height);
  const large = existingAvifPath(image) || image;
  const display = existingAvifPath(row.image_display_path) || row.image_display_path;
  const srcset =
    display && hasSize
      ? ` srcset="${escapeHTML(display)} 720w, ${escapeHTML(large)} ${width}w" sizes="${evidenceImageSizes(width, height)}"`
      : "";
  const captionHead = [`<span class="fig-number">Fig. 1</span>`];
  if (caption) captionHead.push(`<span class="figure-caption">${captionHtml(caption)}</span>`);
  const creditLine = credit ? `<span class="figure-credit">${creditHtml(credit)}</span>` : "";
  return (
    `<figure class="figure-standard">` +
    `<a class="figure-full" href="${escapeHTML(image)}" title="Open the full-size picture">` +
    `<img src="${escapeHTML(large)}"${srcset} alt="${escapeHTML(alt)}" fetchpriority="high"` +
    `${hasSize ? " data-stored-size" : ""} width="${hasSize ? width : 720}" height="${hasSize ? height : 480}" />` +
    `</a>` +
    `<figcaption>${captionHead.join(" \u2014 ")}${creditLine}</figcaption>` +
    `</figure>`
  );
}

/**
 * The registry credit of a picture as renderCredit() in
 * frontend/assets/js/utils/picture-credit.js draws it: parts joined by " · ",
 * and a part that ends in an https address as a link.
 *
 * @param {string} credit
 * @returns {string}
 */
function creditHtml(credit) {
  return credit
    .split(" \u00b7 ")
    .filter(Boolean)
    .map((part) => {
      const [, text, href] = part.match(/^(.+) (https:\/\/\S+)$/) ?? [];
      return href ? `<a href="${escapeHTML(href)}">${escapeHTML(text)}</a>` : escapeHTML(part);
    })
    .join(" \u00b7 ");
}

/**
 * The site page's picture attributes, modern name and credit, as render() in
 * frontend/assets/js/site-detail.js sets them. Shown in the HTML, they keep the
 * picture from arriving late and pushing the description down.
 *
 * @param {Object} row - An archaeological_sites row
 * @returns {{picture: string, size: string, modern: string, credit: string}} HTML pieces, "" when absent.
 */
function siteParts(row) {
  const registry = row.image
    ? db.prepare("SELECT alt, credit, display_path, width, height FROM pictures WHERE image_path = ?").get(row.image) || {}
    : {};
  // The same files as the evidence picture: the AVIF copy where it exists, and
  // the 720px display copy for the page column, so a phone does not fetch the original.
  const large = row.image ? existingAvifPath(row.image) || row.image : "";
  const display = existingAvifPath(registry.display_path) || registry.display_path;
  const hasSize = Boolean(registry.width && registry.height);
  const srcset =
    display && hasSize
      ? ` srcset="${escapeHTML(display)} 720w, ${escapeHTML(large)} ${registry.width}w" sizes="${PRIMARY_IMAGE_SIZES}"`
      : "";
  return {
    picture: row.image ? ` src="${escapeHTML(large)}"${srcset} alt="${escapeHTML(row.image_alt ?? registry.alt ?? "")}"` : "",
    size: hasSize ? `width="${registry.width}" height="${registry.height}"` : "",
    modern: row.modern_name ? escapeHTML(`Modern name: ${row.modern_name}`) : "",
    credit: row.image && registry.credit ? creditHtml(registry.credit) : "",
  };
}

// The parts of an evidence record that only
// frontend/assets/js/evidence-detail.js draws. The public read decides what a
// record has, so the notice cannot name a part that the API does not return.
function evidenceScriptParts(slug) {
  const record = evidenceModel.getDetailBySlug(slug);
  if (!record) return [];
  let blocks = [];
  try {
    blocks = JSON.parse(record.description).blocks ?? [];
  } catch {
    // No readable body: the script draws no figure or video from it.
  }
  const has = (type) => blocks.some((block) => block.type === type);
  return [
    ["sources", record.mla_sources.length],
    ["identifiers", record.identifiers.length],
    ["figures", has("figure")],
    ["videos", has("video")],
  ].filter(([, present]) => present).map(([name]) => name);
}

// The facts that only siteFacts() in frontend/assets/js/site-detail.js draws.
// A fact added there needs a line here, or the notice leaves it out.
function siteScriptParts(slug) {
  const site = siteModel.getBySlug(slug);
  if (!site) return [];
  return [
    ["location", site.location || site.country],
    ["periods", site.periods],
    ["find types", site.find_types],
    ["coordinates", site.latitude != null && site.longitude != null],
    ["excavation dates", site.excavation_dates],
    ["excavators", site.excavators],
    ["main finds", site.main_finds],
    ["identifiers", site.identifiers.length || site.pleiades_number],
    ["website link", site.website_url],
    ["place record link", site.place],
  ].filter(([, present]) => present).map(([name]) => name);
}

const SCRIPT_PARTS = { evidence: evidenceScriptParts, sites: siteScriptParts };
const partList = new Intl.ListFormat("en-GB");

/**
 * The notice for a reader who runs no script, or "" when the HTML already holds
 * the whole record.
 *
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string}
 */
function noscriptNotice(config, row) {
  const missing = SCRIPT_PARTS[config.type]?.(row.slug) ?? [];
  if (!missing.length) return "";
  const address = escapeHTML(`/api/${config.type}/${encodeURIComponent(row.slug)}`);
  return (
    `<noscript><div class="noscript-notice" role="status"><p>` +
    `This page needs JavaScript to show these parts of the record: ${partList.format(missing)}. ` +
    `You can read the whole record through the <a href="${address}">JSON API</a>, ` +
    `or see <a href="/llms.txt">/llms.txt</a> for all available machine-readable endpoints.` +
    `</p></div></noscript>`
  );
}

/**
 * Fill the PRERENDER placeholders of a page and show the pre-rendered parts:
 * `hidden data-prerender-reveal` becomes `data-prerendered`, which the page
 * script reads, and `data-prerender-hide` becomes `hidden`. The pictures
 * section (`hidden data-prerender-picture`), and on a site page the picture,
 * modern name and credit, are shown only when the row has them. A page with
 * no placeholder is returned unchanged.
 *
 * @param {string} page - The template with its head already filled
 * @param {import('../config/content-pages').ContentPageConfig} config
 * @param {Object} row - The database row
 * @returns {string}
 */
function renderPrerender(page, config, row) {
  if (!page.includes(PRERENDER_MARK)) return page;
  const title = row[config.titleColumn] || "";
  const picture = primaryFigureHtml(config, row);
  const site = page.includes("data-prerender-site-picture") ? siteParts(row) : { picture: "", size: "", modern: "", credit: "" };
  const parts = {
    NOTICE: noscriptNotice(config, row),
    PICTURES: picture,
    MODERN: site.modern,
    CREDIT: site.credit,
    TITLE: escapeHTML(title),
    BREADCRUMBS: breadcrumbHtml(config, title),
    VERSES: verseLines(row).map((verse) => `<p>${escapeHTML(verse)}</p>`).join(""),
    BODY: bodyParagraphs(config, row).map((paragraph) => `<p>${escapeHTML(paragraph)}</p>`).join("\n"),
  };
  // Functions, because a string replacement reads `$&` in a title as a pattern.
  return page
    .replace(/<!-- PRERENDER:([A-Z]+) -->/g, (mark, name) => (name in parts ? parts[name] : mark))
    .replace(/hidden data-prerender-reveal/g, () => "data-prerendered")
    .replace(/ hidden data-prerender-picture/g, () => (picture ? "" : " hidden"))
    .replace(/ hidden data-prerender-modern/g, () => (site.modern ? "" : " hidden"))
    .replace(/ hidden data-prerender-credit/g, () => (site.credit ? "" : " hidden"))
    .replace(/ alt="" (width="\d+" height="\d+") fetchpriority="high" hidden data-prerender-site-picture/g, (mark, size) =>
      site.picture ? `${site.picture} ${site.size || size} fetchpriority="high"` : ` alt="" ${size} fetchpriority="high" hidden`)
    .replace(/ data-prerender-site-link/g, () => (row.image ? ` href="${escapeHTML(row.image)}"` : ""))
    .replace(/data-prerender-hide/g, () => "hidden");
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Generate a static HTML page for a single published content item.
 * Reads the template, replaces the <!-- SEO --> placeholder with per-item
 * metadata, and writes the output file.
 *
 * @param {string} type - Content type key (e.g. "evidence", "blog-posts")
 * @param {string} slug - The item's URL slug
 * @returns {{ ok: boolean, path?: string, error?: string, unpublished?: boolean }}
 *   `unpublished` is true when the slug has no published row; the caller decides
 *   whether that is an error.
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

  // `unpublished` lets the deploy batch in regenerate-pages.js tell a record
  // unpublished mid-run apart from a real failure.
  if (!row) {
    return {
      ok: false,
      unpublished: true,
      error: `No published row found for slug "${slug}" in ${config.table}`,
    };
  }

  const seoBlock = renderSeoBlock(config, row);

  // A function, because a string replacement reads `$&` in a title as a pattern.
  const output = renderPrerender(
    template.replace("<!-- SEO -->", () => seoBlock),
    config,
    row,
  );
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
