// Public diagram route. The SQL is in models/diagram.model.js. server.js mounts
// it at /diagrams, and frontend/assets/js/api.js calls it.

const express = require('express');
const diagramModel = require('../models/diagram.model');
const ERRORS = require('../lib/error-codes');
const { sendError } = require('../lib/error-handler');

const router = express.Router();

// GET /diagrams/:slug — a diagram's class and its published record links
router.get('/:slug', (req, res) => {
    try {
        const diagram = diagramModel.getBySlug(req.params.slug);
        if (!diagram) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'diagram', slug: req.params.slug });
        res.json(diagram);
    } catch (error) {
        console.error('GET /diagrams/:slug failed:', error);
        sendError(res, ERRORS.SQL_QUERY_FAILURE);
    }
});

module.exports = router;
