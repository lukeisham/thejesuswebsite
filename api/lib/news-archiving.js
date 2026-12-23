// Gives each news article that has left the front page an archive address: an
// existing Wayback Machine copy, else a new one. An article leaves the front
// page when a newer one is published, so a timer in the API process looks for
// them (no cron, as in analytics-retention.js). server.js starts the timer, and
// scripts/archive-news.js runs one pass by hand.

const newsArticleModel = require('../models/news-article.model');
const { findSnapshot } = require('./wayback-find');
const { saveSnapshot } = require('./wayback-save');

const RUN_INTERVAL_MS = 60 * 60 * 1000;

/**
 * One pass, one article at a time to stay inside the Internet Archive's limit.
 * A failed article keeps an empty field, so the next pass tries it again.
 *
 * @param {{model?: typeof newsArticleModel, find?: typeof findSnapshot, save?: typeof saveSnapshot}} [deps] Replaced by tests.
 * @returns {Promise<{found: number, created: number, failed: number}>}
 */
async function archiveFallenNews({ model = newsArticleModel, find = findSnapshot, save = saveSnapshot } = {}) {
    const totals = { found: 0, created: 0, failed: 0 };
    for (const { id, news_article_url: url } of model.getAwaitingArchive()) {
        try {
            const existing = await find(url);
            const copy = existing ?? (await save(url));
            if (model.setArchiveUrl(id, url, copy)) totals[existing ? 'found' : 'created'] += 1;
        } catch (error) {
            totals.failed += 1;
            console.error(`News archiving failed for article ${id}:`, error.message);
            if (error.status === 429) break;
        }
    }
    return totals;
}

let running = false;

// A slow pass can outlast the interval; two passes would save each page twice.
async function runUnlessBusy() {
    if (running) return;
    running = true;
    try {
        await archiveFallenNews();
    } catch (error) {
        console.error('News archiving run failed:', error);
    } finally {
        running = false;
    }
}

/**
 * Run a pass now, then every hour. The timer never keeps the process alive.
 *
 * @returns {NodeJS.Timeout} The interval handle, so a caller can clear it.
 */
function startNewsArchiving() {
    runUnlessBusy();
    return setInterval(runUnlessBusy, RUN_INTERVAL_MS).unref();
}

module.exports = { archiveFallenNews, startNewsArchiving };
