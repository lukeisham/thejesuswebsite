-- Shared footnotes: a note written once and reused by many records. Each
-- footnote node that links to a note holds its id as noteId, so an edit to the
-- note text reaches every copy. The table holds the note text only; the
-- records keep their own body documents.
-- Run: node api/scripts/apply-migrations.js --db database/thejesuswebsite.db

CREATE TABLE IF NOT EXISTS footnote_notes (
    id         INTEGER PRIMARY KEY,
    text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 1000),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
