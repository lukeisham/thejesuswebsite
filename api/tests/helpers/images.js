// Shared by the guide tests that check image rules: the app guide and the module
// guides of figures, uploads, maps, publishing and the pages.

const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..", "..");
const JS_DIR = "frontend/assets/js";

// Row builders. The three DOM builders create `news-blog-row` markup with
// `createElement`; the two template builders return an HTML string. The guide
// says to change all three DOM builders together (Shape, row thumbnails).
const DOM_ROW_BUILDERS = [
  `${JS_DIR}/news-and-blog.js`,
  `${JS_DIR}/blog-list.js`,
  `${JS_DIR}/news-list.js`,
];
const TEMPLATE_ROW_BUILDERS = [`${JS_DIR}/evidence-list.js`, `${JS_DIR}/search.js`];

// Class names that the three DOM builders must all write, so the markup stays
// the same in each (Shape, row thumbnails).
const SHARED_ROW_CLASSES = [
  "news-blog-row",
  "news-blog-row-thumb",
  "news-blog-row-thumb--empty",
  "news-blog-row-body",
  "news-blog-row-title",
  "news-blog-row-meta",
];

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

function exists(relPath) {
  return fs.existsSync(path.join(REPO, relPath));
}

/** Every file below `relDir` with one of `extensions`, as repo-relative paths. */
function filesUnder(relDir, extensions) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "tests") continue;
      out.push(...filesUnder(rel, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext)) && !entry.name.endsWith(".test.js")) {
      out.push(rel);
    }
  }
  return out;
}

// An HTML comment is blanked but keeps its newlines, so line numbers stay true.
function withoutHtmlComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));
}

/**
 * Every `<img ...>` tag in a file, with its line number. A tag inside a `//`
 * or `*` comment line is skipped, because comments name the tag in prose.
 */
function imgTags(relPath) {
  const text = withoutHtmlComments(read(relPath));
  const tags = [];
  for (const match of text.matchAll(/<img\b[^>]*>/g)) {
    const lineStart = text.lastIndexOf("\n", match.index) + 1;
    if (/^\s*(\/\/|\*)/.test(text.slice(lineStart, match.index))) continue;
    tags.push({ tag: match[0], line: text.slice(0, match.index).split("\n").length });
  }
  return tags;
}

const sourceFiles = filesUnder("frontend", [".html", ".js"]);
const filesWithImages = sourceFiles.filter((file) => imgTags(file).length > 0);

module.exports = {
  REPO, JS_DIR, DOM_ROW_BUILDERS, TEMPLATE_ROW_BUILDERS, SHARED_ROW_CLASSES,
  read, exists, filesUnder, withoutHtmlComments, imgTags, sourceFiles, filesWithImages,
};
