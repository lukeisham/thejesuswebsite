-- Need: a world event page shows where the event happened and where to read more.
-- Fix: store a position, an area radius for a region, and one encyclopedia link.
-- Every column is optional, so an event with no position shows no globe.
-- Run: deploy.sh applies numbered migrations and records this filename.

ALTER TABLE world_events ADD COLUMN map_lat REAL CHECK (map_lat BETWEEN -90 AND 90);
ALTER TABLE world_events ADD COLUMN map_lng REAL CHECK (map_lng BETWEEN -180 AND 180);
ALTER TABLE world_events ADD COLUMN map_radius_km INTEGER CHECK (map_radius_km BETWEEN 0 AND 5000);
ALTER TABLE world_events ADD COLUMN encyclopedia_url TEXT;
