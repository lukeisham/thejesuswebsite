-- Need: a collection is one ordered list of items, so that records, lists, text
-- and picture slides can be added, moved and removed in the admin.
-- Fix: add collection_items and collections.summary, and copy the record links
-- of each collection into items. The four old link tables stay.
-- Run: deploy.sh applies numbered migrations once; a new database gets the same
-- structure from database/schema.sql.

CREATE TABLE IF NOT EXISTS collection_items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    sort_order    INTEGER NOT NULL DEFAULT 0,
    kind          TEXT NOT NULL CHECK (kind IN ('text', 'record', 'list', 'slide')),
    record_type   TEXT CHECK (record_type IN ('evidence', 'witnesses', 'apologetics', 'world_events', 'blog_posts')),
    record_id     INTEGER,
    list_key      TEXT,
    -- The item's own words as JSON: a text block, or the picture and words of a slide.
    data          TEXT,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_collection_items_collection ON collection_items (collection_id, sort_order);

ALTER TABLE collections ADD COLUMN summary TEXT;

INSERT INTO collection_items (collection_id, sort_order, kind, record_type, record_id)
SELECT collection_id, ROW_NUMBER() OVER (PARTITION BY collection_id ORDER BY part, sort_order, id), 'record', record_type, record_id
  FROM (
    SELECT 1 AS part, collection_id, sort_order, id, 'evidence' AS record_type, evidence_id AS record_id FROM collection_evidence
    UNION ALL SELECT 2, collection_id, sort_order, id, 'witnesses', witness_id FROM collection_witnesses
    UNION ALL SELECT 3, collection_id, sort_order, id, 'apologetics', apologetic_id FROM collection_apologetics
    UNION ALL SELECT 4, collection_id, sort_order, id, 'world_events', world_event_id FROM collection_world_events
  )
 WHERE NOT EXISTS (SELECT 1 FROM collection_items);
