// News Articles HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.

const express = require('express');
const newsArticleModel = require('../models/news-article.model');
const requireAuth = require('../middleware/auth');
const ERRORS = require('../lib/error-codes');
const { sendError, sendValidationError } = require('../lib/error-handler');
const { parseIdParam, validatePageParams, refuseStateChange } = require('../lib/request-params');

const router = express.Router();

// A stored javascript: link would run when a reader clicks it. This list must
// equal the one in frontend/assets/js/utils/safe-url.js, which the pages use.
const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:']);

// Lets a relative value parse, so it passes. Nothing is ever sent to this address.
const URL_PARSE_BASE = 'http://localhost';

// A missing, null or blank value passes, because the admin must be able to leave
// the URL as it is or clear it.
function isAllowedNewsUrl(value) {
    if (value === undefined || value === null) return true;
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed) return true;
    // A value with no scheme parses as a relative path, so the scheme check alone
    // passes it and the link breaks. A dot in the first segment (before the first
    // `/`, `?` or `#`) marks a bare host such as `example.com/x`. A leading `/`, `#`,
    // `?`, `./` or `../` is a real relative path. This regex must equal the one in
    // frontend/assets/js/utils/safe-url.js, which the pages use.
    if (/^(?![/#?]|\.{1,2}\/)[^/?#]*\./.test(trimmed)) return false;
    try {
        return ALLOWED_URL_PROTOCOLS.has(new URL(trimmed, URL_PARSE_BASE).protocol);
    } catch {
        return false;
    }
}

// The thumbnail holds a registered picture path and its alt is the per-use
// snapshot; both are text or null, checked before the model (API-4).
function findThumbnailProblem(body) {
    for (const field of ['news_article_thumbnail', 'news_article_thumbnail_alt']) {
        const value = (body || {})[field];
        if (value !== undefined && value !== null && typeof value !== 'string') {
            return field;
        }
    }
    return null;
}

// GET /news-articles — public list of published news articles
router.get('/', (req, res) => {
    try {
        if (!validatePageParams(req, res)) return;
        const items = newsArticleModel.getAllPublished(req.query);
        res.json(items);
    } catch (error) {
        console.error('GET /news-articles failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// GET /news-articles/admin — drafts and published, for the admin page.
// Auth-gated so drafts never reach the public routes. Registered before /:slug,
// or the parameter swallows this path (API-7).
router.get('/admin', requireAuth, (req, res) => {
    try {
        res.json(newsArticleModel.getAllAdmin());
    } catch (error) {
        console.error('GET /news-articles/admin failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// GET /news-articles/:slug — public single news article by slug
router.get('/:slug', (req, res) => {
    try {
        const item = newsArticleModel.getBySlug(req.params.slug);
        if (!item)
            return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'news article', slug: req.params.slug });
        res.json(item);
    } catch (error) {
        console.error('GET /news-articles/:slug failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// POST /news-articles — create new news article (admin only)
router.post('/', requireAuth, (req, res) => {
    try {
        if (!req.body.slug) {
            return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ['slug'] });
        }
        if (!isAllowedNewsUrl(req.body.news_article_url)) {
            return sendValidationError(res, 'news_article_url', ERRORS.INVALID_ARTICLE_URL);
        }
        const thumbnailProblem = findThumbnailProblem(req.body);
        if (thumbnailProblem) {
            return sendValidationError(res, thumbnailProblem, ERRORS.INVALID_BODY_FIELD);
        }
        const created = newsArticleModel.create(req.body);
        res.status(201).json(created);
    } catch (error) {
        console.error('POST /news-articles failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// PUT /news-articles/:id — update news article (admin only)
router.put('/:id', requireAuth, (req, res) => {
    try {
        const id = parseIdParam(req, res);
        if (id === null) return;
        if (refuseStateChange(req, res)) return;
        if (!isAllowedNewsUrl(req.body.news_article_url)) {
            return sendValidationError(res, 'news_article_url', ERRORS.INVALID_ARTICLE_URL);
        }
        const thumbnailProblem = findThumbnailProblem(req.body);
        if (thumbnailProblem) {
            return sendValidationError(res, thumbnailProblem, ERRORS.INVALID_BODY_FIELD);
        }
        const updated = newsArticleModel.update(id, req.body);
        if (!updated)
            return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'news article', id: req.params.id });
        res.json(updated);
    } catch (error) {
        console.error('PUT /news-articles/:id failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// DELETE /news-articles/:id — remove news article (admin only)
router.delete('/:id', requireAuth, (req, res) => {
    try {
        const id = parseIdParam(req, res);
        if (id === null) return;
        const removed = newsArticleModel.remove(id);
        if (!removed)
            return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'news article', id: req.params.id });
        res.status(204).end();
    } catch (error) {
        console.error('DELETE /news-articles/:id failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

module.exports = router;
