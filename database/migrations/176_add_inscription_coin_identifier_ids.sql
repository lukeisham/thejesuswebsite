-- Need: an identifier must hold the public number of an inscription, a papyrus,
-- a coin type or a Greek manuscript.
-- Fix: add one column to identifiers for each of those registers.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same columns from database/schema.sql.

ALTER TABLE identifiers ADD COLUMN edh_id TEXT;
ALTER TABLE identifiers ADD COLUMN edcs_id TEXT;
ALTER TABLE identifiers ADD COLUMN phi_number TEXT;
ALTER TABLE identifiers ADD COLUMN edr_id TEXT;
ALTER TABLE identifiers ADD COLUMN edb_number TEXT;
ALTER TABLE identifiers ADD COLUMN cil_reference TEXT;
ALTER TABLE identifiers ADD COLUMN ig_reference TEXT;
ALTER TABLE identifiers ADD COLUMN seg_reference TEXT;
ALTER TABLE identifiers ADD COLUMN ae_reference TEXT;
ALTER TABLE identifiers ADD COLUMN ldab_number TEXT;
ALTER TABLE identifiers ADD COLUMN hgv_number TEXT;
ALTER TABLE identifiers ADD COLUMN ddbdp_id TEXT;
ALTER TABLE identifiers ADD COLUMN rpc_number TEXT;
ALTER TABLE identifiers ADD COLUMN ric_reference TEXT;
ALTER TABLE identifiers ADD COLUMN diktyon_id TEXT;
