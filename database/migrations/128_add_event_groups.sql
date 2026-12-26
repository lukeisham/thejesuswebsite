-- Migration 128: Add subcategories to events, and list every event record.
--
-- Need: an events record needs a subcategory, and the category alone did not put
-- the record on the Events resource page.
--
-- Fix: add evidence.event_group, and add the Events list row of each events
-- record that has none.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

BEGIN;

ALTER TABLE evidence ADD COLUMN event_group TEXT CHECK (event_group IN ('birth-and-childhood', 'beginnings-of-ministry', 'great-galilean-ministry', 'training-of-the-twelve', 'later-judean-and-perean', 'last-ministry-in-jerusalem', 'in-the-shadow', 'arrest-trial-and-crucifixion', 'resurrection-and-ascension'));

INSERT INTO resources (list_key, resource_title, resource_url, published_draft, evidence_id, sort_order)
SELECT 'events', title, '/evidence/' || slug, published_draft, id,
       (SELECT COALESCE(MAX(sort_order), -1) FROM resources WHERE list_key = 'events')
           + ROW_NUMBER() OVER (ORDER BY id)
FROM evidence
WHERE gospel_category = 'events'
  AND id NOT IN (SELECT evidence_id FROM resources WHERE list_key = 'events' AND evidence_id IS NOT NULL);

COMMIT;
