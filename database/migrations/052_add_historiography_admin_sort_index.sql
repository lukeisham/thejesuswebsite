-- Migration 052: Index the historiography admin list sort.
--
-- Need: getAllAdmin() in api/models/historiography.model.js runs
-- SELECT ... ORDER BY period_sort_order ASC, created_at DESC with no WHERE clause.
-- The existing index idx_historiography_published starts with published_draft, so
-- SQLite cannot use it for that sort and builds a temporary B-tree on every admin
-- list load.
--
-- Fix: one index whose key directions match the query. A plain index on each
-- column would not avoid the sort, because the two columns sort in opposite
-- directions.
--
-- Re-runnable: IF NOT EXISTS. schema.sql carries the same index for fresh databases.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/052_add_historiography_admin_sort_index.sql

CREATE INDEX IF NOT EXISTS idx_historiography_admin_sort
    ON historiography (period_sort_order ASC, created_at DESC);
