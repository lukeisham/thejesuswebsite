-- Need: the Levant map now washes the lands Rome ruled directly in AD 30, stripes
-- the client kingdoms and tetrarchies, draws Herod's kingdom of 4 BC as a line
-- and traces its roads along the AWMC roads layer.
-- Fix: give the Levant image a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same value from database/schema.sql. A second run changes
-- nothing.

UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=11' WHERE map_key = 'levant';
