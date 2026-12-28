// Collections HTTP routes. This file only handles the request/response layer:
// parse input, call the model, shape the response. All SQL lives in the model.
// The admin Collections page and admin-collection-evidence.js, which edits both
// the evidence and the records of a collection, call the signed-in routes.

const express = require('express');
const collectionModel = require('../models/collection.model');
const requireAuth = require('../middleware/auth');
const ERRORS = require('../lib/error-codes');
const { sendError, sendRichTextError, sendValidationError } = require('../lib/error-handler');
const { validateBodyField } = require('../lib/rich-text-document');
const { parseIdParam, validatePageParams, refuseStateChange } = require('../lib/request-params');

const router = express.Router();

// The values of the CHECK on collections.kind in database/schema.sql.
const KINDS = ['page', 'slideshow'];

function findBodyProblem(body) {
    if (body.kind !== undefined && !KINDS.includes(body.kind)) return { field: 'kind', errorDef: ERRORS.INVALID_BODY_FIELD };
    return validateBodyField(body, 'description');
}

function isPositiveInteger(value) {
    return Number.isInteger(value) && value >= 1;
}

function isOrderItem(item, idKey = 'evidence_id') {
    return Boolean(item) && isPositiveInteger(item[idKey]) && Number.isInteger(item.sort_order);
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

// GET /collections/:id/evidence — linked evidence in order, drafts included (admin only)
router.get('/:id/evidence', requireAuth, (req, res) => {
    try {
        const collection = findCollection(req, res);
        if (!collection) return;
        res.json(collection.evidence);
    } catch (error) {
        console.error('GET /collections/:id/evidence failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// POST /collections/:id/evidence — link one evidence record (admin only)
router.post('/:id/evidence', requireAuth, (req, res) => {
    try {
        const collection = findCollection(req, res);
        if (!collection) return;
        const { evidence_id: evidenceId, sort_order: sortOrder = 0 } = req.body;
        if (!isPositiveInteger(evidenceId)) {
            return sendValidationError(res, 'evidence_id', ERRORS.INVALID_NUMERIC_PARAM);
        }
        if (!Number.isInteger(sortOrder)) {
            return sendValidationError(res, 'sort_order', ERRORS.INVALID_NUMERIC_PARAM);
        }
        res.status(201).json(collectionModel.addEvidence(collection.id, evidenceId, sortOrder));
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return sendError(res, ERRORS.UNIQUE_CONSTRAINT_VIOLATION);
        if (error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') return sendError(res, ERRORS.FOREIGN_KEY_VIOLATION);
        console.error('POST /collections/:id/evidence failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// POST /collections/:id/evidence/reorder — { items: [{ evidence_id, sort_order }] } (admin only)
router.post('/:id/evidence/reorder', requireAuth, (req, res) => {
    try {
        const collection = findCollection(req, res);
        if (!collection) return;
        const { items } = req.body;
        if (!Array.isArray(items) || items.length === 0 || !items.every((item) => isOrderItem(item))) {
            return sendValidationError(res, 'items', ERRORS.INVALID_REORDER_PAYLOAD);
        }
        const count = collectionModel.reorderEvidence(collection.id, items);
        res.json({ success: true, count });
    } catch (error) {
        console.error('POST /collections/:id/evidence/reorder failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// DELETE /collections/:id/evidence/:evidenceId — unlink (admin only)
router.delete('/:id/evidence/:evidenceId', requireAuth, (req, res) => {
    try {
        const id = parseIdParam(req, res);
        if (id === null) return;
        const evidenceId = parseIdParam(req, res, 'evidenceId');
        if (evidenceId === null) return;
        const removed = collectionModel.removeEvidence(id, evidenceId);
        if (!removed) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'collection evidence', id: req.params.evidenceId });
        res.status(204).end();
    } catch (error) {
        console.error('DELETE /collections/:id/evidence/:evidenceId failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

// The witnesses, apologetics and world-events links of a collection (admin only):
// list, add one, reorder with { items: [{ <idColumn>, sort_order }] }, unlink one.
for (const [path, { key, idColumn }] of Object.entries(collectionModel.LINK_KINDS)) {
    const logged = `/collections/:id/${path}`;

    router.get(`/:id/${path}`, requireAuth, (req, res) => {
        try {
            const collection = findCollection(req, res);
            if (!collection) return;
            res.json(collection[key]);
        } catch (error) {
            console.error(`GET ${logged} failed:`, error);
            sendError(res, ERRORS.SQL_QUERY_FAILURE);
        }
    });

    router.post(`/:id/${path}`, requireAuth, (req, res) => {
        try {
            const collection = findCollection(req, res);
            if (!collection) return;
            const { [idColumn]: recordId, sort_order: sortOrder = 0 } = req.body;
            if (!isPositiveInteger(recordId)) {
                return sendValidationError(res, idColumn, ERRORS.INVALID_NUMERIC_PARAM);
            }
            if (!Number.isInteger(sortOrder)) {
                return sendValidationError(res, 'sort_order', ERRORS.INVALID_NUMERIC_PARAM);
            }
            res.status(201).json(collectionModel.addRecord(path, collection.id, recordId, sortOrder));
        } catch (error) {
            if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return sendError(res, ERRORS.UNIQUE_CONSTRAINT_VIOLATION);
            if (error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') return sendError(res, ERRORS.FOREIGN_KEY_VIOLATION);
            console.error(`POST ${logged} failed:`, error);
            sendError(res, ERRORS.SQL_QUERY_FAILURE);
        }
    });

    router.post(`/:id/${path}/reorder`, requireAuth, (req, res) => {
        try {
            const collection = findCollection(req, res);
            if (!collection) return;
            const { items } = req.body;
            if (!Array.isArray(items) || items.length === 0 || !items.every((item) => isOrderItem(item, idColumn))) {
                return sendValidationError(res, 'items', ERRORS.INVALID_REORDER_PAYLOAD);
            }
            res.json({ success: true, count: collectionModel.reorderRecords(path, collection.id, items) });
        } catch (error) {
            console.error(`POST ${logged}/reorder failed:`, error);
            sendError(res, ERRORS.SQL_QUERY_FAILURE);
        }
    });

    router.delete(`/:id/${path}/:recordId`, requireAuth, (req, res) => {
        try {
            const id = parseIdParam(req, res);
            if (id === null) return;
            const recordId = parseIdParam(req, res, 'recordId');
            if (recordId === null) return;
            if (!collectionModel.removeRecord(path, id, recordId))
                return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: `collection ${path} link`, id: req.params.recordId });
            res.status(204).end();
        } catch (error) {
            console.error(`DELETE ${logged}/:recordId failed:`, error);
            sendError(res, ERRORS.SQL_QUERY_FAILURE);
        }
    });
}

module.exports = router;
