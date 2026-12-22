#!/usr/bin/env node
// combine-css.js — deploy-time stylesheet joiner.
//
// Each stylesheet link in a <head> holds back the first paint. This script
// replaces each unbroken run of links with one link to a file that holds the
// same rules in the same order. A `media` link or any other tag ends a run,
// so the cascade order never changes.
//
// deploy.sh runs this after `npm run pages` and before `npm run
// version-assets`, which stamps the new link. It rewrites the page templates
// too, so a page that page-generator.js writes between deploys links the
// joined file. It runs on the VPS working copy only: `git reset --hard` puts
// the separate links back.
//
// A joined file is named by its content and is never deleted, so a cached page
// from an earlier deploy still finds the one it names.
//
// Run:  npm run combine-css   or   node scripts/combine-css.js

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { listFiles } = require("./version-assets");

const ROOT_DIR = path.resolve(__dirname, "..", "..");
const BUNDLE_URL = "/assets/css/bundle/";

// A local stylesheet link with no other attribute, across one line or many.
const LINK = String.raw`<link\s+rel="stylesheet"\s+href="/assets/css/[^"?]+\.css(?:\?[^"]*)?"\s*/?>`;
const RUN_RE = new RegExp(String.raw`${LINK}(?:(?:\s|<!--[\s\S]*?-->)*${LINK})+`, "g");
const HREF_RE = /href="([^"?]+)/g;
const CSS_URL_RE = /url\(\s*(["']?)(?!data:|https?:|\/|#)([^"')]+)\1\s*\)/g;

/**
 * Join the rules of several stylesheets, in order.
 *
 * @param {string[]} hrefs - Addresses such as "/assets/css/base/reset.css".
 * @param {string} frontendDir - Absolute path of the `frontend/` folder.
 * @returns {string} One stylesheet, with no comments and with `url()` paths made absolute.
 * @throws {Error} When a file is missing or holds `@import`, which is ignored after other rules.
 */
function joinStylesheets(hrefs, frontendDir) {
  return hrefs
    .map((href) => {
      const css = fs
        .readFileSync(path.join(frontendDir, href), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "");
      if (css.includes("@import")) throw new Error(`${href} holds @import, which cannot be joined`);
      // The joined file sits in another folder, so a relative path would break.
      return css.replace(
        CSS_URL_RE,
        (match, quote, target) => `url("${path.posix.join(path.posix.dirname(href), target)}")`,
      );
    })
    .join("\n");
}

/**
 * Replace each run of stylesheet links in every page under `frontend/` with one
 * link, and write the joined files. A run that names a missing stylesheet stays
 * as it is, with a warning.
 *
 * @param {string} rootDir - Repository root.
 * @returns {{ scanned: number, changed: number, bundles: number }}
 */
function run(rootDir) {
  const frontendDir = path.join(rootDir, "frontend");
  const bundleDir = path.join(frontendDir, BUNDLE_URL);
  const bundles = new Map();
  const pages = listFiles(frontendDir, ".html");
  let changed = 0;

  for (const pagePath of pages) {
    const html = fs.readFileSync(pagePath, "utf8");
    const updated = html.replace(RUN_RE, (run) => {
      const hrefs = [...run.matchAll(HREF_RE)].map((match) => match[1]);
      // The server keeps pages that an older template wrote, and they can name
      // a removed stylesheet. A throw here would stop the deploy before the
      // version stamp, so such a page keeps its links.
      const missing = hrefs.find((href) => !fs.existsSync(path.join(frontendDir, href)));
      if (missing) {
        console.warn(`[combine-css] ${path.relative(rootDir, pagePath)}: ${missing} does not exist, links left as they are`);
        return run;
      }
      const key = hrefs.join();
      if (!bundles.has(key)) {
        const css = joinStylesheets(hrefs, frontendDir);
        const name = `${crypto.createHash("sha256").update(css).digest("hex").slice(0, 12)}.css`;
        fs.mkdirSync(bundleDir, { recursive: true });
        fs.writeFileSync(path.join(bundleDir, name), css, "utf8");
        bundles.set(key, BUNDLE_URL + name);
      }
      return `<link rel="stylesheet" href="${bundles.get(key)}" />`;
    });
    if (updated !== html) {
      fs.writeFileSync(pagePath, updated, "utf8");
      changed++;
    }
  }

  console.log(
    `[combine-css] Done: ${pages.length} pages scanned, ${changed} changed, ${bundles.size} joined files`,
  );
  return { scanned: pages.length, changed, bundles: bundles.size };
}

if (require.main === module) {
  run(ROOT_DIR);
}

module.exports = { joinStylesheets, run };
