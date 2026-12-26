-- Need: an identifier must hold the public ID of an ancient person.
-- Fix: add the Wikidata ID, Trismegistos People number, LGPN ID and PIR reference to identifiers.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same columns from database/schema.sql.

ALTER TABLE identifiers ADD COLUMN wikidata_id TEXT;
ALTER TABLE identifiers ADD COLUMN trismegistos_person_number TEXT;
ALTER TABLE identifiers ADD COLUMN lgpn_id TEXT;
ALTER TABLE identifiers ADD COLUMN pir_reference TEXT;
