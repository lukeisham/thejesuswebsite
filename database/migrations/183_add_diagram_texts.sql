-- Why: the admin must correct the words on a diagram without a code change.
-- What: diagram_texts holds one row for each edited line. A line with no row
-- keeps the words of its page, under the same data-text key.
-- Run: deploy.sh applies it. By hand: sqlite3 <database> < this file.
CREATE TABLE IF NOT EXISTS diagram_texts (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    text_key    TEXT NOT NULL,
    body        TEXT NOT NULL,
    PRIMARY KEY (diagram_id, text_key)
);
