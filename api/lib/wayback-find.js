// Asks the Internet Archive's Wayback Machine whether it holds a copy of a page.
// news-archiving.js calls this before it asks for a new copy (wayback-save.js).

const CDX_ENDPOINT = 'https://web.archive.org/cdx/search/cdx';
const TIMEOUT_MS = 30_000;

/**
 * The newest good copy of a page. A failed lookup throws and never reads as
 * "no copy", or an outage would make a duplicate copy of each article.
 *
 * @param {string} pageUrl
 * @param {typeof fetch} [fetchImpl] Replaced by tests.
 * @returns {Promise<string|null>} The copy's address, or null when none exists.
 */
async function findSnapshot(pageUrl, fetchImpl = fetch) {
    // limit=-1 asks for the last (newest) capture only.
    const query = new URLSearchParams({
        url: pageUrl.trim(),
        output: 'json',
        fl: 'timestamp,original',
        filter: 'statuscode:200',
        limit: '-1',
    });
    const response = await fetchImpl(`${CDX_ENDPOINT}?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Wayback lookup answered ${response.status}`);

    // The reply is [headerRow, captureRow], or [] when there is no capture.
    const capture = (await response.json())[1];
    return capture ? `https://web.archive.org/web/${capture[0]}/${capture[1]}` : null;
}

module.exports = { findSnapshot };
