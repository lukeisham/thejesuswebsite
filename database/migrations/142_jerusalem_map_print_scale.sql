-- Need: the Jerusalem map is sized in millimetres so that, opened on its own
-- and printed at actual size, its key's ratio and scale bar measure true.
-- Fix: give the Jerusalem image a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same row from database/schema.sql. A second run changes
-- nothing.

UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=11' WHERE map_key = 'jerusalem';
