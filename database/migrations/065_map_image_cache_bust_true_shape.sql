-- Migration 065: Cache-bust the Levant and Galilee map image URLs (?v=7).
--
-- Both maps are redrawn to their true shape: each is narrower, so a
-- kilometre east–west matches a kilometre north–south. Their bounds in
-- MAP_BBOXES are unchanged, so every pin keeps its place. nginx serves
-- /assets/ images with `Cache-Control: public, immutable`, so a browser keeps
-- the old file until the URL changes.
--
-- Usage (applied automatically by deploy.sh):
--   sqlite3 database/thejesuswebsite.db < database/migrations/065_map_image_cache_bust_true_shape.sql

UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=7'  WHERE map_key = 'levant';
UPDATE maps SET image_path = '/assets/images/maps/galilee.svg?v=7' WHERE map_key = 'galilee';
