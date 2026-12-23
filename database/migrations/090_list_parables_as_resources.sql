-- Migration 090: Put the parable records in the Parables resource list.
--
-- Need: /resources/parables.html does not show the records that migration 089
-- added, because a list holds only the rows of the resources table.
--
-- Fix: add one linked row for each, after any row already in the list and in
-- the order of the records. The columns match setEvidenceLists in
-- api/models/resource.model.js, so the editor treats each as a ticked box.
--
-- A record already in the list is skipped, so a second run changes nothing.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/090_list_parables_as_resources.sql

.bail on

BEGIN;

INSERT INTO resources (list_key, resource_title, resource_url, published_draft, evidence_id, sort_order)
SELECT 'parables', e.title, '/evidence/' || e.slug, e.published_draft, e.id,
       (SELECT COALESCE(MAX(sort_order), -1) FROM resources WHERE list_key = 'parables')
       + ROW_NUMBER() OVER (ORDER BY e.id)
FROM evidence e
WHERE e.gospel_category = 'parables'
  AND e.slug LIKE 'parable-%'
  AND NOT EXISTS (SELECT 1 FROM resources r WHERE r.evidence_id = e.id AND r.list_key = 'parables');

COMMIT;
