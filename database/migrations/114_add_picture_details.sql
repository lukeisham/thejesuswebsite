-- Need: a picture has one caption box and one credit box, so maker, title,
-- date, medium, collection, photographer, licence and source have no place.
-- Fix: one nullable JSON column; caption and credit are built from it.
-- Run: deploy.sh applies it once and records this filename.

ALTER TABLE pictures ADD COLUMN details TEXT;
