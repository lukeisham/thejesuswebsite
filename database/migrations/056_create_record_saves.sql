-- Migration 056: Record who saved each record.
--
-- Need: several people can sign in, and nothing says who made or changed a record.
--
-- Fix: one row for each saved record, in its own table, so that no public read
-- of a content table can carry a sign-in name.
--
-- Run: applied by deploy.sh with the other migrations.

CREATE TABLE IF NOT EXISTS record_saves (
    record_type TEXT NOT NULL,
    record_id   INTEGER NOT NULL,
    created_by  TEXT,
    updated_by  TEXT NOT NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (record_type, record_id)
);

CREATE INDEX IF NOT EXISTS idx_record_saves_updated_at ON record_saves (updated_at);
