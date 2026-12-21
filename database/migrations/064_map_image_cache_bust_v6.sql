-- Migration 064: Cache-bust five map image URLs (?v=6, jerusalem ?v=9).
--
-- Every map SVG now has latitude and longitude lines in its furniture block,
-- and the art of four maps was corrected: lake shores, mountain ranges,
-- coastal roads and Galilee's northern border. nginx serves /assets/ images
-- with `Cache-Control: public, immutable`, so a browser keeps the old file
-- until the URL changes. The viewBox of each map is unchanged, so pins do not move.
--
-- Usage (applied automatically by deploy.sh):
--   sqlite3 database/thejesuswebsite.db < database/migrations/064_map_image_cache_bust_v6.sql

UPDATE maps SET image_path = '/assets/images/maps/roman-empire.svg?v=6' WHERE map_key = 'roman-empire';
UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=6'       WHERE map_key = 'levant';
UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=6'        WHERE map_key = 'judea';
UPDATE maps SET image_path = '/assets/images/maps/galilee.svg?v=6'      WHERE map_key = 'galilee';
UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=9'    WHERE map_key = 'jerusalem';
