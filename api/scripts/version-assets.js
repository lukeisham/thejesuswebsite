#!/usr/bin/env node
// version-assets.js — deploy-time asset cache-busting stamp.
//
// Walks every .html file under frontend/ and admin/, and rewrites local
// <script src="...js">, <link href="...css"> and inline-script import
// references to carry `?v=<version>` — a stable per-deploy query string that
// busts both the browser cache and Cloudflare's edge cache (whose default cache key
// includes the query string) the instant a new commit lands.
//
// It also walks every .js file under frontend/ and admin/ and stamps local
// `from "...js"` and `import("...js")` specifiers the same way. HTML stamping alone
// only busts the *entry* script's URL — any module it imports (e.g.
// rich-text.js) keeps an unversioned URL forever, and under the
// immutable, max-age=1yr header of deploy/nginx.conf a browser or Cloudflare
// never refetches it, even after the entry script changes. Stamping the
// import specifier itself changes that URL too, so every deploy forces a
// fresh fetch of the whole dependency graph, not just the entry point.
// Test files (`*.test.js`) are skipped — they run under Node and are never
// served to a browser.
//
// version defaults to `git rev-parse --short HEAD`, overridable via
// ASSET_VERSION (useful for local testing without a git commit).
//
// deploy.sh runs preload-modules.js before this script, so the modulepreload
// links that it writes are stamped here like any other <link href="...js">.
//
// Idempotent: an existing `?v=...` query string on a reference is replaced,
// never doubled. External (http(s)://, protocol-relative //, data:)
// references and non-JS/CSS attributes are left untouched.
//
// Run:  npm run version-assets   or   node scripts/version-assets.js

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT_DIR = path.resolve(__dirname, "..", "..");
const TARGET_DIRS = ["frontend", "admin"];

const ASSET_REF_RE = /(src|href)="([^"]+\.(?:js|css))(\?[^"]*)?"/g;

/**
 * True if a reference path points off-site — never stamped.
 *
 * @param {string} refPath
 * @returns {boolean}
 */
function isExternal(refPath) {
  return (
    refPath.startsWith("http://") ||
    refPath.startsWith("https://") ||
    refPath.startsWith("//") ||
    refPath.startsWith("data:")
  );
}

/**
 * Resolve the version string to stamp with: ASSET_VERSION env var if set,
 * otherwise the short git commit hash of the working tree.
 *
 * @param {string} [cwd]
 * @returns {string}
 */
function resolveVersion(cwd = ROOT_DIR) {
  if (process.env.ASSET_VERSION) return process.env.ASSET_VERSION;
  return execSync("git rev-parse --short HEAD", { cwd }).toString().trim();
}

const SCRIPT_BLOCK_RE = /<script\b[^>]*>[\s\S]*?<\/script>/g;

/**
 * Rewrite every local .js/.css src/href reference in an HTML string, and
 * every import inside its inline scripts, to carry `?v=<version>`, replacing
 * any existing query string. Map pages start from an inline import: left
 * unversioned, it pins the whole module graph to a cached copy.
 *
 * @param {string} html
 * @param {string} version
 * @returns {string}
 */
function stampHtml(html, version) {
  return html
    .replace(ASSET_REF_RE, (match, attr, refPath) => {
      if (isExternal(refPath)) return match;
      return `${attr}="${refPath}?v=${version}"`;
    })
    .replace(SCRIPT_BLOCK_RE, (block) => stampJs(block, version));
}

// Matches `from "path.js"` / `from 'path.js'` in `import ... from "..."`
// and `export ... from "..."` statements — the only static import form used in
// this codebase (no bare side-effect imports, no bundler-style specifiers).
// preload-modules.js reads the same pattern to find a page's import chain, so
// the links it writes name exactly the files that this stamp versions.
const JS_IMPORT_RE = /\bfrom\s+(['"])([^'"]+\.js)(?:\?[^'"]*)?\1/g;

// Matches `import("path.js")`, the on-demand load of record-detail.js.
// preload-modules.js does not read it, so such a module is not preloaded.
const JS_DYNAMIC_IMPORT_RE = /\bimport\(\s*(['"])([^'"]+\.js)(?:\?[^'"]*)?\1/g;

/**
 * Rewrite every local `from "...js"` and `import("...js")` specifier in a JS
 * source string to carry `?v=<version>`, replacing any existing query string.
 *
 * @param {string} js
 * @param {string} version
 * @returns {string}
 */
function stampJs(js, version) {
  return js
    .replace(JS_IMPORT_RE, (match, quote, refPath) => {
      if (isExternal(refPath)) return match;
      return `from ${quote}${refPath}?v=${version}${quote}`;
    })
    .replace(JS_DYNAMIC_IMPORT_RE, (match, quote, refPath) => {
      if (isExternal(refPath)) return match;
      return `import(${quote}${refPath}?v=${version}${quote}`;
    });
}

/**
 * List every file under a directory, recursively, whose name ends with
 * `suffix` — used for both `.html` and `.js` file discovery. `.test.js`
 * files are always skipped regardless of suffix: they run under Node and are
 * never served to a browser. preload-modules.js calls it too.
 *
 * @param {string} dir
 * @param {string} suffix
 * @returns {string[]}
 */
function listFiles(dir, suffix) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(listFiles(fullPath, suffix));
    } else if (
      entry.isFile() &&
      entry.name.endsWith(suffix) &&
      !entry.name.endsWith(".test.js")
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Stamp every file of one kind (HTML or JS) under a single directory.
 * Exits the process non-zero on any read/write failure (JS-2: never
 * half-write, fail loudly).
 *
 * @param {string} dir
 * @param {string} version
 * @param {string} suffix - ".html" or ".js"
 * @param {(source: string, version: string) => string} stampFn
 * @returns {{ scanned: number, stamped: number }}
 */
function stampDirectory(dir, version, suffix, stampFn) {
  const files = listFiles(dir, suffix);
  let stamped = 0;

  for (const filePath of files) {
    let source;
    try {
      source = fs.readFileSync(filePath, "utf8");
    } catch (err) {
      console.error(`[version-assets] Failed to read ${filePath}:`, err.message);
      process.exit(1);
    }

    const updated = stampFn(source, version);
    if (updated !== source) {
      try {
        fs.writeFileSync(filePath, updated, "utf8");
      } catch (err) {
        console.error(`[version-assets] Failed to write ${filePath}:`, err.message);
        process.exit(1);
      }
      stamped++;
    }
  }

  return { scanned: files.length, stamped };
}

/**
 * Stamp every target directory (frontend/, admin/) under rootDir: HTML
 * script/link references, then JS import/export specifiers.
 *
 * @param {string} rootDir
 * @param {string} version
 * @param {string[]} [targetDirs]
 * @returns {{ scanned: number, stamped: number }}
 */
function run(rootDir, version, targetDirs = TARGET_DIRS) {
  let totalScanned = 0;
  let totalStamped = 0;

  for (const dirName of targetDirs) {
    const dir = path.join(rootDir, dirName);
    if (!fs.existsSync(dir)) {
      console.log(`[version-assets] SKIP (not found): ${dirName}/`);
      continue;
    }

    const html = stampDirectory(dir, version, ".html", stampHtml);
    console.log(
      `[version-assets] ${dirName}/: ${html.scanned} HTML files scanned, ${html.stamped} stamped`,
    );

    const js = stampDirectory(dir, version, ".js", stampJs);
    console.log(
      `[version-assets] ${dirName}/: ${js.scanned} JS files scanned, ${js.stamped} stamped`,
    );

    totalScanned += html.scanned + js.scanned;
    totalStamped += html.stamped + js.stamped;
  }

  console.log(
    `[version-assets] Done: ${totalScanned} files scanned, ${totalStamped} stamped (version=${version})`,
  );
  return { scanned: totalScanned, stamped: totalStamped };
}

function main() {
  const version = resolveVersion();
  console.log(`[version-assets] Stamping with version: ${version}`);
  run(ROOT_DIR, version);
}

if (require.main === module) {
  main();
}

module.exports = {
  stampHtml,
  stampJs,
  isExternal,
  resolveVersion,
  listFiles,
  stampDirectory,
  run,
  JS_IMPORT_RE,
};
