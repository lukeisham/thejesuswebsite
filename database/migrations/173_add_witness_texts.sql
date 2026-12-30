-- Need: a witness page links to its passage and its full work on this site, and
-- to the holder of the original or earliest copy.
-- Fix: add witness_texts and three columns on witnesses.
-- Run: deploy.sh applies numbered migrations once; a new database gets the same
-- structure from database/schema.sql.

CREATE TABLE IF NOT EXISTS witness_texts (
    witness_id  INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('passage', 'full')),
    body        TEXT NOT NULL,
    body_plain  TEXT NOT NULL,
    -- Both are shown above the text, so a hosted text always states them.
    source_note TEXT NOT NULL,
    format_note TEXT NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (witness_id, kind)
);

ALTER TABLE witnesses ADD COLUMN original_url TEXT;
ALTER TABLE witnesses ADD COLUMN original_holder TEXT;
ALTER TABLE witnesses ADD COLUMN original_kind TEXT NOT NULL DEFAULT 'earliest-copy' CHECK (original_kind IN ('earliest-copy', 'original'));
