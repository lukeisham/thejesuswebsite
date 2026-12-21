-- Migration 066: Cache-bust the Levant map image URL (?v=8).
--
-- The Levant map now shades the tetrarchy of Lysanias (Abilene) and takes
-- Philip's tetrarchy over the Iturean district of Paneas and Mount Hermon,
-- the realms named in Luke 3:1. nginx serves /assets/ images with
-- `Cache-Control: public, immutable`, so a browser keeps the old file until
-- the URL changes.
--
-- Usage (applied automatically by deploy.sh):
--   sqlite3 database/thejesuswebsite.db < database/migrations/066_map_image_cache_bust_tetrarchies.sql

UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=8' WHERE map_key = 'levant';
