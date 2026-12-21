-- Migration 063: Cache-bust five map image URLs (?v=5, jerusalem ?v=8).
--
-- Every map SVG now ends with the furniture block that
-- api/scripts/map-furniture/build-map-furniture.js writes: frame, key with
-- scale bars and north arrow, and title. nginx serves /assets/ images with
-- `Cache-Control: public, immutable`, so a browser keeps the old file until
-- the URL changes. The viewBox of each map is unchanged, so pins do not move.
--
-- Usage (applied automatically by deploy.sh):
--   sqlite3 database/thejesuswebsite.db < database/migrations/063_map_image_cache_bust_v5.sql

UPDATE maps SET image_path = '/assets/images/maps/roman-empire.svg?v=5' WHERE map_key = 'roman-empire';
UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=5'       WHERE map_key = 'levant';
UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=5'        WHERE map_key = 'judea';
UPDATE maps SET image_path = '/assets/images/maps/galilee.svg?v=5'      WHERE map_key = 'galilee';
UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=8'    WHERE map_key = 'jerusalem';
