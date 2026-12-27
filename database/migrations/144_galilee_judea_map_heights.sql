-- Need: the Galilee and Judea maps are redrawn at twice the size, with height
-- tint, height lines and spot heights from SRTM, and coast, lakes and rivers
-- from AWMC geodata.
-- Fix: give both images a new ?v= because nginx serves them as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same rows from database/schema.sql. A second run changes
-- nothing.

UPDATE maps SET image_path = '/assets/images/maps/galilee.svg?v=9' WHERE map_key = 'galilee';
UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=9' WHERE map_key = 'judea';
