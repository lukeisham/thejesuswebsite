// Tells IndexNow (Bing, Yandex and the other engines that share it) which pages
// changed since the last deploy, so they recrawl those pages without waiting to
// reread the sitemap. Run by the "Ping IndexNow" step of
// .github/workflows/deploy.yml, after the purge, with the start time of the last
// successful deploy run. A page counts as changed when its <lastmod> in the live
// sitemap is on or after that day (setup/ARCHITECTURE/deployment.md, row 37).
// An admin publish between deploys rewrites the live sitemap at once
// (api/services/page-sync.js), so the start time, not a sitemap from just before
// this deploy, is what catches those edits. The ping is only as good as the
// <lastmod> dates that api/scripts/generate-sitemap.js writes.
//
// IndexNow checks ownership by fetching KEY_LOCATION and comparing it with
// INDEXNOW_KEY. The key is public by design, not a secret (SR-5). Renaming
// frontend/<key>.txt without changing INDEXNOW_KEY makes every ping fail with
// 403; api/tests/guide-deployment.test.js pins the pair.
//
// Usage: node scripts/indexnow-ping.js <start time of the last successful deploy, ISO 8601>
// Exits non-zero when the ping cannot be sent. The workflow step turns that
// into a warning, because a missed ping is not a failed deploy.

const SITE_HOST = "thejesuswebsite.org";
const SITEMAP_URL = `https://${SITE_HOST}/sitemap.xml`;
const INDEXNOW_KEY = "a24d17dfe29b9111d9332981dc0ae8da";
const KEY_LOCATION = `https://${SITE_HOST}/${INDEXNOW_KEY}.txt`;
const ENDPOINT = "https://api.indexnow.org/indexnow";
const TIMEOUT_MS = 20000;

/**
 * Each page of a sitemap and its <lastmod> date.
 * @param {string} xml - Contents of a sitemap.xml file.
 * @returns {Map<string, string>} loc to lastmod. An entry without <lastmod> maps to "".
 */
function sitemapEntries(xml) {
  const entries = new Map();
  for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = match[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1];
    if (!loc) continue;
    const lastmod = match[1].match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] ?? "";
    entries.set(loc, lastmod);
  }
  return entries;
}

/**
 * The pages of this site whose <lastmod> is on or after the day of `since`.
 * Whole days, because generate-sitemap.js writes dates without a time: a page
 * edited earlier on the same day as the last deploy is sent again, never missed.
 * @param {string} xml - The live sitemap.
 * @param {string} since - An ISO 8601 time, such as "2026-12-23T22:43:10Z".
 * @returns {string[]} Absolute URLs, in sitemap order.
 */
function changedUrls(xml, since) {
  const sinceDay = since.slice(0, 10);
  const changed = [];
  for (const [loc, lastmod] of sitemapEntries(xml)) {
    if (!loc.startsWith(`https://${SITE_HOST}/`)) continue;
    if (lastmod.slice(0, 10) >= sinceDay) changed.push(loc);
  }
  return changed;
}

/**
 * Send one IndexNow request for `urls`.
 * @param {string[]} urls - Absolute URLs on SITE_HOST.
 * @param {Function} fetchImpl - Has the signature of global fetch.
 * @returns {Promise<string | null>} A failure message, or null when IndexNow accepted the list.
 */
async function ping(urls, fetchImpl) {
  const response = await fetchImpl(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: SITE_HOST, key: INDEXNOW_KEY, keyLocation: KEY_LOCATION, urlList: urls }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // 200 and 202 both mean accepted; 202 means the key check is still pending.
  if (response.status === 200 || response.status === 202) return null;
  return `IndexNow answered HTTP ${response.status} for ${urls.length} URLs: ${(await response.text()).slice(0, 300)}`;
}

async function main() {
  const since = process.argv[2] ?? "";
  if (!/^\d{4}-\d{2}-\d{2}/.test(since)) {
    console.error(`No start time of a successful deploy ("${since}"), so the changed pages are unknown. No ping sent.`);
    process.exit(1);
  }
  const response = await fetch(SITEMAP_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status !== 200) {
    console.error(`${SITEMAP_URL} returned HTTP ${response.status}. No ping sent.`);
    process.exit(1);
  }
  const urls = changedUrls(await response.text(), since);
  if (urls.length === 0) {
    console.log(`No sitemap page has a <lastmod> on or after ${since.slice(0, 10)}. No ping sent.`);
    return;
  }
  const failure = await ping(urls, fetch);
  if (failure) {
    console.error(failure);
    process.exit(1);
  }
  console.log(`IndexNow accepted ${urls.length} URLs changed since ${since.slice(0, 10)}:\n${urls.join("\n")}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error("indexnow-ping failed:", error);
    process.exit(1);
  });
}

module.exports = { sitemapEntries, changedUrls, ping, INDEXNOW_KEY, KEY_LOCATION, ENDPOINT };
