-- Need: a New Testament manuscript is known by its Gregory-Aland (GA) number,
-- and no two manuscripts share one.
-- Fix: store the number apart from the technical name, because article text
-- links every technical name and a minuscule's number is bare digits.
-- Run: deploy.sh applies numbered migrations and records this filename.

ALTER TABLE identifiers ADD COLUMN manuscript_ga_number TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_identifiers_manuscript_ga_number
    ON identifiers (manuscript_ga_number)
    WHERE manuscript_ga_number IS NOT NULL;
