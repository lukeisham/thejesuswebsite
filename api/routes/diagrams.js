// Diagram HTTP routes. The SQL is in models/diagram.model.js. server.js mounts
// them at /diagrams. frontend/assets/js/api.js calls the public read, and
// admin/assets/js/admin-diagrams/diagram-dashboard-data.js calls the rest.

const express = require('express');
const diagramModel = require('../models/diagram.model');
const requireAuth = require('../middleware/auth');
const ERRORS = require('../lib/error-codes');
const { sendError, sendValidationError } = require('../lib/error-handler');

const router = express.Router();

// The shapes of database/schema.sql, with the geometry each one needs.
const GEOMETRY = { drawn: [], box: ['x', 'y', 'width', 'height'], pin: ['x', 'y'] };
const LABEL_LIMITS = { label_title: 80, label_text: 600 };
const KEY = /^[a-z0-9-]{1,60}$/;
const COORDINATE_LIMIT = 100000;
const STEP_LIMIT = 100;
// The words card in admin/assets/js/admin-diagrams/ sets the same limit.
const TEXT_LIMIT = 600;

function readPart(req, res) {
    const refuse = (field, error = ERRORS.INVALID_DIAGRAM_PART) => {
        sendValidationError(res, field, error);
        return null;
    };
    if (!KEY.test(req.params.key)) return refuse('key');
    const body = req.body ?? {};
    if (!Object.hasOwn(GEOMETRY, body.shape)) return refuse('shape');

    const part = { shape: body.shape, x: null, y: null, width: null, height: null };
    for (const name of GEOMETRY[body.shape]) {
        const value = body[name];
        const size = name === 'width' || name === 'height';
        if (!Number.isFinite(value) || value < 0 || value > COORDINATE_LIMIT || (size && value === 0)) return refuse(name);
        part[name] = value;
    }
    // A blank label is stored as NULL, which means "the page's words".
    for (const [name, limit] of Object.entries(LABEL_LIMITS)) {
        const value = body[name] ?? '';
        if (typeof value !== 'string' || value.trim().length > limit) return refuse(name);
        part[name] = value.trim() || null;
    }
    part.highlight = body.highlight ?? null;
    if (![null, 0, 1].includes(part.highlight)) return refuse('highlight');
    part.evidence_id = body.evidence_id ?? null;
    if (part.evidence_id !== null) {
        if (!Number.isInteger(part.evidence_id) || part.evidence_id < 1 || !diagramModel.recordExists(part.evidence_id)) {
            return refuse('evidence_id', ERRORS.UNKNOWN_DIAGRAM_RECORD);
        }
    }
    return part;
}

function notFound(req, res) {
    sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'diagram', slug: req.params.slug });
}

// Every handler shares one failure path (API-6).
const handle = (route, work) => (req, res) => {
    try {
        work(req, res);
    } catch (error) {
        console.error(`${route} failed:`, error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
};

// GET /diagrams/admin — registered before /:slug, which would take it (API-7).
router.get('/admin', requireAuth, handle('GET /diagrams/admin', (req, res) => {
    res.json(diagramModel.listEditable());
}));

// GET /diagrams/admin/:slug — with links to draft records
router.get('/admin/:slug', requireAuth, handle('GET /diagrams/admin/:slug', (req, res) => {
    const diagram = diagramModel.getAdmin(req.params.slug);
    if (!diagram) return notFound(req, res);
    res.json(diagram);
}));

// PUT /diagrams/:slug/sequence — the parts to highlight, in order
router.put('/:slug/sequence', requireAuth, handle('PUT /diagrams/:slug/sequence', (req, res) => {
    const steps = req.body?.steps;
    const valid = Array.isArray(steps) && steps.length <= STEP_LIMIT
        && steps.every((key) => typeof key === 'string' && KEY.test(key))
        && new Set(steps).size === steps.length;
    if (!valid) return sendValidationError(res, 'steps', ERRORS.INVALID_DIAGRAM_SEQUENCE);
    if (!diagramModel.saveSequence(req.params.slug, steps)) return notFound(req, res);
    res.json(diagramModel.getAdmin(req.params.slug));
}));

// PUT /diagrams/:slug/parts/:key — save a part and its record link
router.put('/:slug/parts/:key', requireAuth, handle('PUT /diagrams/:slug/parts/:key', (req, res) => {
    const part = readPart(req, res);
    if (!part) return;
    if (!diagramModel.savePart(req.params.slug, req.params.key, part)) return notFound(req, res);
    res.json(diagramModel.getAdmin(req.params.slug));
}));

// PUT /diagrams/:slug/texts/:key — the words of one line; '' restores the page's
router.put('/:slug/texts/:key', requireAuth, handle('PUT /diagrams/:slug/texts/:key', (req, res) => {
    if (!KEY.test(req.params.key)) return sendValidationError(res, 'key', ERRORS.INVALID_DIAGRAM_TEXT);
    const body = req.body?.body;
    if (typeof body !== 'string' || body.trim().length > TEXT_LIMIT) {
        return sendValidationError(res, 'body', ERRORS.INVALID_DIAGRAM_TEXT);
    }
    if (!diagramModel.saveText(req.params.slug, req.params.key, body.trim())) return notFound(req, res);
    res.json(diagramModel.getAdmin(req.params.slug));
}));

// DELETE /diagrams/:slug/parts/:key — back to the page's own part
router.delete('/:slug/parts/:key', requireAuth, handle('DELETE /diagrams/:slug/parts/:key', (req, res) => {
    if (!diagramModel.deletePart(req.params.slug, req.params.key)) return notFound(req, res);
    res.json(diagramModel.getAdmin(req.params.slug));
}));

// GET /diagrams/:slug — the public read
router.get('/:slug', handle('GET /diagrams/:slug', (req, res) => {
    const diagram = diagramModel.getBySlug(req.params.slug);
    if (!diagram) return notFound(req, res);
    res.json(diagram);
}));

module.exports = router;
