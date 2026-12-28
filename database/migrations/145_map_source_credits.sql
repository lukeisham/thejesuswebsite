-- Need: every map key now names its sources briefly and points to the full credits on the
-- About page, so all five map SVGs changed.
-- Fix: give each map image a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same rows from database/schema.sql. A second run changes
-- nothing.

UPDATE maps SET image_path = '/assets/images/maps/roman-empire.svg?v=8' WHERE map_key = 'roman-empire';
UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=10' WHERE map_key = 'levant';
UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=10' WHERE map_key = 'judea';
UPDATE maps SET image_path = '/assets/images/maps/galilee.svg?v=10' WHERE map_key = 'galilee';
UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=13' WHERE map_key = 'jerusalem';
