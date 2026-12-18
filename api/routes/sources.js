// MLA Sources (bibliography) HTTP routes. Admin-only for writes; admin reads
// for fetching a list of available sources for linking.
// All SQL lives in the model.

const express = require('express');
const mlaSourceModel = require('../models/mla-source.model');
const requireAuth = require('../middleware/auth');
const ERRORS = require('../lib/error-codes');
const { sendError, sendValidationError } = require('../lib/error-handler');
const { parseIdParam } = require('../lib/request-params');

const router = express.Router();

// GET /sources — list all MLA sources (admin only, used for citation pickers)
router.get('/', requireAuth, (req, res) => {
  try {
    const items = mlaSourceModel.getAll();
    res.json(items);
  } catch (error) {
    console.error('GET /sources failed:', error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// GET /sources/:id — single source by id (admin only)
router.get('/:id', requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const item = mlaSourceModel.getById(id);
    if (!item) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'source', id: req.params.id });
    res.json(item);
  } catch (error) {
    console.error('GET /sources/:id failed:', error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// POST /sources — create new MLA source (admin only)
router.post('/', requireAuth, (req, res) => {
  try {
    const badField = mlaSourceModel.findWrongTypeField(req.body);
    if (badField) return sendValidationError(res, badField, ERRORS.INVALID_BODY_FIELD);
    if (!mlaSourceModel.hasCitationContent(req.body)) return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: [] });
    const created = mlaSourceModel.create(req.body);
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /sources failed:', error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// PUT /sources/:id — update MLA source (admin only)
router.put('/:id', requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    const current = mlaSourceModel.getById(id);
    if (!current) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'source', id: req.params.id });
    const badField = mlaSourceModel.findWrongTypeField(req.body);
    if (badField) return sendValidationError(res, badField, ERRORS.INVALID_BODY_FIELD);
    // Checks the row as it will be after the save, so a partial update that
    // clears one field still passes while the stored citation stays non-blank.
    if (!mlaSourceModel.hasCitationContent({ ...current, ...req.body })) return sendError(res, ERRORS.MISSING_BODY_FIELD, { fields: [] });
    const updated = mlaSourceModel.update(id, req.body);
    if (!updated) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'source', id: req.params.id });
    res.json(updated);
  } catch (error) {
    console.error('PUT /sources/:id failed:', error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

// DELETE /sources/:id — remove MLA source (admin only)
router.delete('/:id', requireAuth, (req, res) => {
  try {
    const id = parseIdParam(req, res);
    if (id === null) return;
    if (mlaSourceModel.countCitations(id) > 0) return sendError(res, ERRORS.SOURCE_STILL_CITED, { id });
    const removed = mlaSourceModel.remove(id);
    if (!removed) return sendError(res, ERRORS.SQL_RECORD_NOT_FOUND, { entity: 'source', id: req.params.id });
    res.status(204).end();
  } catch (error) {
    console.error('DELETE /sources/:id failed:', error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;
