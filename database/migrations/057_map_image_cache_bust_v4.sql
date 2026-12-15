-- Migration 057: Cache-bust five map image URLs (?v=4, jerusalem ?v=7).
--
-- The five map SVGs were replaced with hand-redrawn artwork. nginx serves
-- /assets/ images with `Cache-Control: public, immutable`, so a browser keeps
-- the old file until the URL changes. Each new file keeps the viewBox of the
-- file it replaces, so pin positions do not move.
--
-- Usage (applied automatically by deploy.sh):
--   sqlite3 database/thejesuswebsite.db < database/migrations/057_map_image_cache_bust_v4.sql

UPDATE maps SET image_path = '/assets/images/maps/roman-empire.svg?v=4' WHERE map_key = 'roman-empire';
UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=4'       WHERE map_key = 'levant';
UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=4'        WHERE map_key = 'judea';
UPDATE maps SET image_path = '/assets/images/maps/galilee.svg?v=4'      WHERE map_key = 'galilee';
UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=7'    WHERE map_key = 'jerusalem';
