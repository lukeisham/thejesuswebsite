-- Migration 107: Drop the seven indexes that another index already covers.
--
-- Need: each index below holds only the first column of a UNIQUE key or of a
-- longer index on the same table. SQLite answers every lookup from the longer
-- one, so the short one only makes each write slower and the file larger.
--
--   Dropped                              Covered by
--   idx_arbor_edges_source               UNIQUE (source_id, target_id)
--   idx_arbor_nodes_evidence             UNIQUE (evidence_id)
--   idx_collection_evidence_collection   UNIQUE (collection_id, evidence_id)
--   idx_wikipedia_article_signals        UNIQUE (wikipedia_article_id, signal_key)
--   idx_pictures_image_path              UNIQUE (image_path)
--   idx_resources_list_key               idx_resources_list_published_holding_sort
--   idx_analytics_page                   idx_analytics_page_visited_at
--
-- Fix: drop them. No row changes. IF EXISTS makes a second run harmless.
--
-- Run: deploy.sh applies it once and records this filename.

DROP INDEX IF EXISTS idx_arbor_edges_source;
DROP INDEX IF EXISTS idx_arbor_nodes_evidence;
DROP INDEX IF EXISTS idx_collection_evidence_collection;
DROP INDEX IF EXISTS idx_wikipedia_article_signals;
DROP INDEX IF EXISTS idx_pictures_image_path;
DROP INDEX IF EXISTS idx_resources_list_key;
DROP INDEX IF EXISTS idx_analytics_page;
