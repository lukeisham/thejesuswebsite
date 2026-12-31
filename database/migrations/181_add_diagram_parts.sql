-- Migration 181: Store the admin's changes to diagram parts.
--
-- Need: the words, highlight and drawn parts of a diagram could change only by
-- a code change to its page.
--
-- Fix: add diagram_parts, which the diagram dashboard writes.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

-- A row holds what the admin changed about one part of a diagram. A NULL label
-- or highlight means "as the page has it". element_key is a data-record,
-- data-key or data-band value of the drawing, or the key of a drawn part.
CREATE TABLE IF NOT EXISTS diagram_parts (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    element_key TEXT NOT NULL,
    shape       TEXT NOT NULL CHECK (shape IN ('drawn', 'box', 'pin')),
    x           REAL,
    y           REAL,
    width       REAL,
    height      REAL,
    label_title TEXT,
    label_text  TEXT,
    highlight   INTEGER CHECK (highlight IN (0, 1)),
    PRIMARY KEY (diagram_id, element_key)
);
