-- Need: a manuscript's record in an image library is reached only through a web
-- address that the admin types.
-- Fix: store the CSNTM ID and the Leon Levy Dead Sea Scrolls ID, and let the
-- site build the address from each.
-- Run: deploy.sh applies numbered migrations and records this filename.

ALTER TABLE identifiers ADD COLUMN manuscript_csntm_id TEXT;
ALTER TABLE identifiers ADD COLUMN manuscript_dss_id TEXT;
