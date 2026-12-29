// Collections HTTP routes: parse, validate, call the model (all SQL is there).
// The admin list and editor call the signed-in routes. The items travel in the
// POST and PUT body, so services/page-sync.js and services/record-saves.js
// follow an item change like any other save.

const express = require('express');
const collectionModel = require('../models/collection.model');
const { VALID_LIST_KEYS } = require('../models/resource.model');
const requireAuth = require('../middleware/auth');
const ERRORS = require('../lib/error-codes');
const { sendError, sendRichTextError, sendValidationError } = require('../lib/error-handler');
const { validateBodyField, validateDocument } = require('../lib/rich-text-document');
const { parseIdParam, validatePageParams, refuseStateChange } = require('../lib/request-params');

const router = express.Router();

// The values of the CHECK on collections.kind in database/schema.sql.
const KINDS = ['page', 'slideshow'];
const MAX_ITEMS = 300;
const MAX_SUMMARY = 400;
const MAX_WORDS = 500;
// A slide picture is a file of this site, because the PowerPoint file reads it.
const PICTURE_PATH = /^\/(assets|uploads)\/(?!.*\.\.)[\w./-]+$/;

const isPositiveInteger = (value) => Number.isInteger(value) && value >= 1;
const isShortText = (value, max = MAX_WORDS) => typeof value === 'string' && value.length <= max;

const linksRecord = (item) =>
    Object.hasOwn(collectionModel.RECORD_TYPES, item.record_type) && isPositiveInteger(item.record_id);

const ITEM_CHECKS = {
    text: (item) => item.body !== null && typeof item.body === 'object' && validateDocument(item.body, 'items').ok,
    record: linksRecord,
    list: (item) => VALID_LIST_KEYS.includes(item.list_key),
    slide: (item) =>
        PICTURE_PATH.test(item.image ?? '') &&
        isPositiveInteger(item.width) &&
        isPositiveInteger(item.height) &&
        ['alt', 'title', 'artist', 'medium', 'label', 'verses', 'credit'].every((field) => isShortText(item[field] ?? '')) &&
        Boolean(item.title?.trim()) &&
        (!item.record_type || linksRecord(item)),
};

const isItem = (item) =>
    item !== null && typeof item === 'object' && Object.hasOwn(ITEM_CHECKS, item.kind) && ITEM_CHECKS[item.kind](item);

// The field the admin is told about is the first that fails.
function findBodyProblem(body) {
    const invalid = (field) => ({ field, errorDef: ERRORS.INVALID_BODY_FIELD });
    if (body.kind !== undefined && !KINDS.includes(body.kind)) return invalid('kind');
    if (body.summary !== undefined && body.summary !== null && !isShortText(body.summary, MAX_SUMMARY)) return invalid('summary');
    if (body.items !== undefined) {
        if (!Array.isArray(body.items) || body.items.length > MAX_ITEMS) return invalid('items');
        const bad = body.items.findIndex((item) => !isItem(item));
        if (bad !== -1) return invalid(`items[${bad}]`);
    }
    return validateBodyField(body, 'description');
}

// Sends a 400 or 404 and returns null when the path names no collection.
function findCollection(req, res) {
    const id = parseIdParam(req, res);
    if (id === null) return null;
    const collection = collectionModel.getById(id);
    if (!collection) {
        sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'collection', id: req.params.id });
        return null;
    }
    return collection;
}

// GET /collections — public list of published collections
router.get('/', (req, res) => {
    try {
        if (!validatePageParams(req, res)) return;
        const items = collectionModel.getAllPublished(req.query);
        res.json(items);
    } catch (error) {
        console.error('GET /collections failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// GET /collections/admin — all publish states (admin only).
// Registered before /:slug, or the parameter swallows this path (API-7).
router.get('/admin', requireAuth, (req, res) => {
    try {
        res.json(collectionModel.getAllAdmin());
    } catch (error) {
        console.error('GET /collections/admin failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// GET /collections/admin/:id — one collection with its items, drafts included,
// for the editor (admin only).
router.get('/admin/:id', requireAuth, (req, res) => {
    try {
        const collection = findCollection(req, res);
        if (collection) res.json(collection);
    } catch (error) {
        console.error('GET /collections/admin/:id failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// GET /collections/:slug — public single collection by slug
router.get('/:slug', (req, res) => {
    try {
        const item = collectionModel.getBySlug(req.params.slug);
        if (!item) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'collection', slug: req.params.slug });
        res.json(item);
    } catch (error) {
        console.error('GET /collections/:slug failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// POST /collections — create new collection (admin only)
router.post('/', requireAuth, (req, res) => {
    try {
        if (!req.body.slug || !req.body.title) {
            return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: ['slug', 'title'] });
        }
        const problem = findBodyProblem(req.body);
        if (problem) return sendValidationError(res, problem.field, problem.errorDef, problem.extra || {});
        const created = collectionModel.create(req.body);
        res.status(201).json(created);
    } catch (error) {
        if (sendRichTextError(res, error)) return;
        console.error('POST /collections failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// PUT /collections/:id — update collection (admin only)
router.put('/:id', requireAuth, (req, res) => {
    try {
        const id = parseIdParam(req, res);
        if (id === null) return;
        if (refuseStateChange(req, res)) return;
        const problem = findBodyProblem(req.body);
        if (problem) return sendValidationError(res, problem.field, problem.errorDef, problem.extra || {});
        const updated = collectionModel.update(id, req.body);
        if (!updated) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'collection', id: req.params.id });
        res.json(updated);
    } catch (error) {
        if (sendRichTextError(res, error)) return;
        console.error('PUT /collections/:id failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// DELETE /collections/:id — remove collection (admin only)
router.delete('/:id', requireAuth, (req, res) => {
    try {
        const id = parseIdParam(req, res);
        if (id === null) return;
        const removed = collectionModel.remove(id);
        if (!removed) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'collection', id: req.params.id });
        res.status(204).end();
    } catch (error) {
        console.error('DELETE /collections/:id failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

module.exports = router;
