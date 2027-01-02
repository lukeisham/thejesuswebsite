// Writes the text of frontend/index.html and frontend/about.html from `site_pages`.
// Only the parts between the PAGE and HERO-PRELOAD markers change, so the head,
// menu, footer and the asset stamps that deploy.sh adds stay as they are.
// Called on each admin save (routes/site-pages.js) and, because a deploy resets
// both files, by scripts/regenerate-pages.js.

const fs = require("fs");
const path = require("path");
const sitePageModel = require("../models/site-page.model");
const { safeReadFile, safeWriteFile } = require("../lib/io-guard");
const { escapeHTML } = require("../lib/escape-html");
const { replaceBetween } = require("../lib/page-markers");
const { existingAvifPath } = require("../lib/image-display-copy");
const edgePurge = require("./edge-purge");

const FRONTEND = path.resolve(__dirname, "..", "..", "frontend");
const BASE_URL = "https://thejesuswebsite.org";
const PAGES = {
  home: { file: "index.html", urls: [`${BASE_URL}/`] },
  about: { file: "about.html", urls: [`${BASE_URL}/about.html`] },
};

// Links to these anchors exist, so a section keeps its short id under its full heading.
const SECTION_IDS = {
  "contributions-and-donations": "contributions",
  "esv-copyright-notice": "esv-copyright",
  "map-sources-copyright": "map-sources",
  "cookies-privacy-notice": "privacy",
};

// The paragraph with the bitcoin address is for AI agents, which read the page
// source. Readers do not see it, and llms.txt and robots.txt give the same address.
const BITCOIN_PARAGRAPH = /<p>(?=(?:(?!<\/p>).)*\bbc1[02-9ac-hj-np-z]{39,59}\b)/g;
const hideFromReaders = (html) => html.replace(BITCOIN_PARAGRAPH, "<p hidden>");

// The same `sizes` for the preload and the <source>, or the browser fetches twice.
const HERO_SIZES = "(min-width: 1000px) 680px, (min-width: 768px) calc(100vw - 20rem), calc(100vw - 2rem)";
const HERO_WIDTHS = [480, 768, 1024];

// The public renderer itself, so a page reads the same as a record page. It is
// loaded on first use: a Node that cannot load it must still start the API.
function renderer() {
  return require("../../frontend/assets/js/utils/rich-text.js");
}

const textOf = (block) => (block.content || []).map((node) => node.text || "").join("").trim();
const isTitle = (block) => block?.type === "heading" && block.level === 1;

function sectionId(heading) {
  const slug = textOf(heading).toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return SECTION_IDS[slug] || slug || "section";
}

// One renderRichText() call each, so the figure numbers must be carried along.
function htmlWriter() {
  let figureNumber = 1;
  return (blocks) => {
    const html = renderer().renderRichText({ version: 1, blocks }, { figureNumberStart: figureNumber });
    figureNumber += blocks.filter((block) => block.type === "figure").length;
    return html;
  };
}

// The home hero is the largest paint of the site, so it is offered as AVIF and
// preloaded. A picture with no AVIF copy is a plain <img>.
function heroSources(src) {
  const stem = src.replace(/\.[a-z]+$/i, "");
  if (HERO_WIDTHS.every((width) => fs.existsSync(path.join(FRONTEND, `${stem}-${width}.avif`)))) {
    return HERO_WIDTHS.map((width) => `${stem}-${width}.avif ${width}w`).join(", ");
  }
  return existingAvifPath(src);
}

function heroHtml(figure) {
  const rendered = renderer().renderRichTextFigure(figure, { number: 1 });
  // The renderer caps a figure's box; the hero keeps its stored size (public-page-shell.md, row 3).
  const [width, height] = (figure.size || "").split("x");
  const sized = height ? rendered.replace(/width="\d+" height="\d+"/, `width="${escapeHTML(width)}" height="${escapeHTML(height)}"`) : rendered;
  const eager = sized.replace(' loading="lazy"', "").replace("<img ", '<img fetchpriority="high" ');
  const srcset = heroSources(figure.src);
  if (!srcset) return { html: eager, preload: "" };
  const sizes = srcset.includes(",") ? ` sizes="${HERO_SIZES}"` : "";
  return {
    html: eager.replace(/<img [^>]*>/, (img) => `<picture><source type="image/avif" srcset="${escapeHTML(srcset)}"${sizes}>${img}</picture>`),
    preload: `<link rel="preload" as="image" type="image/avif" fetchpriority="high" imagesrcset="${escapeHTML(srcset)}"${sizes ? ` imagesizes="${HERO_SIZES}"` : ""}>`,
  };
}

// The line itself is drawn in the browser by assets/js/site-page.js.
function aiLine(row, hidden = false) {
  const attribute = (name, value) => (value == null ? "" : ` ${name}="${escapeHTML(value)}"`);
  return `<div class="ai-key" id="ai-declaration"${hidden ? " hidden" : ""}${attribute("data-ai-uses", row.ai_uses)}${attribute("data-ai-parts", row.ai_parts)}></div>`;
}

// Home layout: the first picture is the hero, the first heading is the title and
// the paragraph under it is the tagline. The rest is the text.
function homeParts(blocks, row) {
  const rest = [...blocks];
  const hero = rest[0]?.type === "figure" ? heroHtml(rest.shift()) : { html: "", preload: "" };
  const title = isTitle(rest[0]) ? rest.shift() : null;
  const tagline = title && rest[0]?.type === "paragraph" ? rest.shift() : null;
  const html = htmlWriter();
  const inner = (block) => html([block]).replace(/^<[^>]+>|<\/[^>]+>$/g, "");
  const parts = [];
  if (hero.html) parts.push(`<section class="home-hero">${hero.html}</section>`);
  if (title) {
    parts.push(
      `<section class="home-title-block"><h2 class="home-title">${inner(title)}</h2>` +
        `${tagline ? `<p class="home-tagline">${inner(tagline)}</p>` : ""}</section>`,
    );
  }
  parts.push(`<section class="home-section"><div class="home-section-body">${html(rest)}${aiLine(row)}</div></section>`);
  return { body: parts.join("\n"), preload: hero.preload };
}

// About layout: the first heading is the title, what follows it is the opening,
// and each later heading starts a section that the contents list links to.
function aboutParts(blocks, row) {
  const rest = [...blocks];
  const title = isTitle(rest[0]) ? rest.shift() : null;
  const sections = [{ heading: null, blocks: [] }];
  for (const block of rest) {
    if (isTitle(block)) sections.push({ heading: block, blocks: [] });
    else sections.at(-1).blocks.push(block);
  }
  const [opening, ...named] = sections;
  const html = htmlWriter();
  const parts = [];
  if (title) parts.push(`<h2 class="about-title">${escapeHTML(textOf(title))}</h2>`);
  const contents = named.length
    ? `<nav class="about-contents" aria-label="On this page"><ul>${named
        .map(({ heading }) => `<li><a href="#${sectionId(heading)}">${escapeHTML(textOf(heading))}</a></li>`)
        .join("")}</ul></nav>`
    : "";
  // The AI line goes under the paragraph that explains the AI help. Its opening
  // words are the only sign of it, so a new wording in admin/pages/ hides the line.
  const aiParagraph = rest.find((block) => block.type === "paragraph" && /^(AI assistance|A\.I\. declaration)\b/i.test(textOf(block)));
  const withLine = (list) => {
    const at = list.indexOf(aiParagraph) + 1;
    return at ? `${html(list.slice(0, at))}${aiLine(row)}${html(list.slice(at))}` : html(list);
  };
  parts.push(`<section class="about-section">${withLine(opening.blocks)}${contents}</section>`);
  for (const section of named) {
    parts.push(
      `<section class="about-section" id="${sectionId(section.heading)}">\n` +
        `<h2>${escapeHTML(textOf(section.heading))}</h2>\n${withLine(section.blocks)}\n</section>`,
    );
  }
  // Without that paragraph the holder still carries the data for the foot line.
  if (!aiParagraph) parts.push(aiLine(row, true));
  return { body: hideFromReaders(parts.join("\n")), preload: "" };
}

// scripts/stamp-about-dates.js writes this file from git, earlier in the deploy.
// A checkout that has not run it has no date line to correct.
function stampEdited(updatedAt) {
  const file = path.join(FRONTEND, "assets", "data", "about-dates.json");
  if (!fs.existsSync(file)) return;
  const dates = JSON.parse(fs.readFileSync(file, "utf8"));
  if (Date.parse(updatedAt) <= Date.parse(dates.edited)) return;
  const written = safeWriteFile(file, `${JSON.stringify({ ...dates, edited: updatedAt }, null, 2)}\n`);
  if (!written.ok) console.warn(`The About page date was not updated: ${written.code}`);
}

/**
 * @param {"home"|"about"} key
 * @returns {{ ok: boolean, error?: string }}
 */
function writeSitePage(key) {
  try {
    const row = sitePageModel.get(key);
    if (!row) return { ok: false, error: `no stored text for the ${key} page` };
    const file = path.join(FRONTEND, PAGES[key].file);
    const read = safeReadFile(file);
    if (!read.ok) return { ok: false, error: `${file}: ${read.code}` };
    const { blocks } = JSON.parse(row.page_content);
    const { body, preload } = (key === "home" ? homeParts : aboutParts)(blocks, row);
    let page = replaceBetween(read.data, "PAGE", body);
    if (key === "home") page = replaceBetween(page, "HERO-PRELOAD", preload);
    if (key === "about" && row.updated_at) stampEdited(row.updated_at);
    if (page === read.data) return { ok: true };
    const written = safeWriteFile(file, page);
    return written.ok ? { ok: true } : { ok: false, error: `${file}: ${written.code}` };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

/**
 * writeSitePage(), then drop the old copy from Cloudflare.
 *
 * @param {"home"|"about"} key
 * @returns {{ ok: boolean, error?: string }}
 */
function publishSitePage(key) {
  const result = writeSitePage(key);
  // Not awaited: the response does not wait for Cloudflare.
  if (result.ok) edgePurge.purgePages(PAGES[key].urls);
  else console.error(`Page step failed for the ${key} page: ${result.error}`);
  return result;
}

module.exports = { writeSitePage, publishSitePage };
