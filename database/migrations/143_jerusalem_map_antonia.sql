-- Need: the Jerusalem map drew the Antonia fortress north of the Temple Mount,
-- where neither the 1911 Britannica plan nor the site's own Antonia label puts it.
-- Fix: the art now sets it on the Temple Mount's north-west corner; give the
-- Jerusalem image a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same row from database/schema.sql. A second run changes
-- nothing.

UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=12' WHERE map_key = 'jerusalem';
