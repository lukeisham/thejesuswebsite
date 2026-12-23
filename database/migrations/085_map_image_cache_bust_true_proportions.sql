-- Need: four map images changed at the same address (Judea and Roman Empire
-- to their true width, and towns and labels moved on all four), and nginx
-- serves them as immutable, so a returning browser keeps the old art.
-- Fix: give each image a new ?v=.
-- Run: deploy.sh applies numbered migrations and records this filename.

UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=7' WHERE map_key = 'judea';
UPDATE maps SET image_path = '/assets/images/maps/roman-empire.svg?v=7' WHERE map_key = 'roman-empire';
UPDATE maps SET image_path = '/assets/images/maps/galilee.svg?v=8' WHERE map_key = 'galilee';
UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=9' WHERE map_key = 'levant';
