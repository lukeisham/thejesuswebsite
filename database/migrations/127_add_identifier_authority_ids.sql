-- Need: an identifier must hold the public ID of an author, a text or a scholar.
-- Fix: add the VIAF ID, Chinese historical number, Trismegistos number and ORCID iD to identifiers.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same columns from database/schema.sql.

ALTER TABLE identifiers ADD COLUMN viaf_number TEXT;
ALTER TABLE identifiers ADD COLUMN chinese_historical_number TEXT;
ALTER TABLE identifiers ADD COLUMN trismegistos_number TEXT;
ALTER TABLE identifiers ADD COLUMN orcid_id TEXT;
