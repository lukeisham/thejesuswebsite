// Text readers shared by the guide tests of the public page modules
// (api/tests/guide-*-pages.test.js and guide-public-search-page.test.js).
// Each check takes file texts, so a test can feed it a broken copy.

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const REPO = path.resolve(__dirname, "..", "..", "..");

const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");

const publicPages = () =>
  execFileSync("git", ["ls-files", "frontend/*.html"], { cwd: REPO, encoding: "utf8" }).split("\n").filter(Boolean);

/** Tracked public pages that load one script of frontend/assets/js/. */
const loadersOf = (script) => publicPages().filter((page) => read(page).includes(`src="/assets/js/${script}"`));

/** Ids that a script looks up, directly or through a `*_ID` constant. */
function idsLookedUp(source) {
  const found = source.matchAll(/(?:requireNode|getElementById)\(\s*["']([\w-]+)["']|_ID\s*=\s*["']([\w-]+)["']/g);
  return [...new Set([...found].map((m) => m[1] ?? m[2]))];
}

const missingIds = (source, html) => idsLookedUp(source).filter((id) => !html.includes(`id="${id}"`));

/**
 * Each break of "the page that loads a script has every id the script looks up".
 * A script with no page or no id is a break too, so an empty scan cannot pass.
 * @param {string[]} scripts - File names under frontend/assets/js/.
 * @returns {string[]}
 */
function pageIdBreaks(scripts) {
  return scripts.flatMap((script) => {
    const source = read(`frontend/assets/js/${script}`);
    const pages = loadersOf(script);
    if (!pages.length || !idsLookedUp(source).length) return [`${script}: the scan found no page or no id`];
    return pages.flatMap((page) => missingIds(source, read(page)).map((id) => `${page} has no id "${id}" (${script})`));
  });
}

/** Path prefixes of the detail links that a script builds from a slug. */
const linkPrefixes = (source) =>
  [...source.matchAll(/`(\/[\w/-]+\/)\$\{encodeURIComponent/g)].map((m) => m[1]);

/** The address prefix of each content type that gets a static page. */
const urlPatterns = () => Object.values(require("../../config/content-pages").CONTENT_PAGES).map((c) => c.urlPattern);

/** Link prefixes that no content type serves. */
const strayLinks = (source, patterns) => linkPrefixes(source).filter((prefix) => !patterns.includes(prefix));

/** The path segment that holds the slug under one address prefix. */
const slugIndex = (prefix) => prefix.split("/").filter(Boolean).length;

const segmentRead = (source) => Number(source.match(/getSegment\((\d)\);\s*\n\s*if \(!segment\)/)?.[1]);

module.exports = {
  read, loadersOf, idsLookedUp, missingIds, pageIdBreaks, linkPrefixes, urlPatterns, strayLinks, slugIndex, segmentRead,
};
