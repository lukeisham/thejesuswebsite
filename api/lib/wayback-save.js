// Asks the Wayback Machine's "Save Page Now" to make a copy of a page. It needs
// no account or key, and the Internet Archive limits how often it can be called.

const SAVE_ENDPOINT = 'https://web.archive.org/save/';
// The Internet Archive loads the whole page before it replies.
const TIMEOUT_MS = 120_000;
const SNAPSHOT_URL = /^https:\/\/web\.archive\.org\/web\/\d{14}\//;

/**
 * Create a new copy of a page. The thrown error carries `status`, so that
 * news-archiving.js can stop its run when the reply is 429 (too many requests).
 *
 * @param {string} pageUrl
 * @param {typeof fetch} [fetchImpl] Replaced by tests.
 * @returns {Promise<string>} The new copy's address.
 */
async function saveSnapshot(pageUrl, fetchImpl = fetch) {
    // The reply redirects to the copy. Following it loads the replay page, which
    // can answer 429 after the copy was made, so only the address is read.
    const response = await fetchImpl(`${SAVE_ENDPOINT}${pageUrl.trim()}`, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const copy = response.headers.get('location') ?? '';
    if (SNAPSHOT_URL.test(copy)) return copy;

    const error = new Error(`Wayback save answered ${response.status} with no copy address`);
    error.status = response.status;
    throw error;
}

module.exports = { saveSnapshot };
