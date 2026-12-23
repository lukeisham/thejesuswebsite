-- Need: a site in Jordan, Egypt or Lebanon needs a number beside IAA and Pleiades.
-- Fix: add the MEGA-Jordan number and the EAMENA ID to identifiers.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same columns from database/schema.sql.

ALTER TABLE identifiers ADD COLUMN mega_jordan_number TEXT;
ALTER TABLE identifiers ADD COLUMN eamena_number TEXT;
