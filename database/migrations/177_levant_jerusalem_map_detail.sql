-- Need: the Levant map now draws its coast, rivers, seasonal streams and smaller lakes
-- from AWMC geodata and adds villages and sites from Pleiades, and the Jerusalem map
-- adds hill shading, hachures and shadows under the walls.
-- Fix: give both images a new ?v= because nginx serves them as immutable, and make the
-- About page's map credits say the Levant coast, lakes and rivers are AWMC's (with its
-- OpenStreetMap credit), not Natural Earth's.
-- Each credit edit runs only while the old wording is still there, so an edit made in
-- the admin stays.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same from database/schema.sql. A second run changes nothing.

UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=12' WHERE map_key = 'levant';
UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=14' WHERE map_key = 'jerusalem';

UPDATE site_pages
SET page_content = replace(page_content, 'Coast, lakes and rivers (Galilee and Judea):', 'Coast, lakes and rivers (the Levant, Galilee and Judea):')
WHERE page_key = 'about'
  AND instr(page_content, 'Coast, lakes and rivers (Galilee and Judea):') > 0;

UPDATE site_pages
SET page_content = replace(page_content, 'Coast, lakes and rivers (Roman Empire and the Levant):', 'Coast, lakes and rivers (Roman Empire):')
WHERE page_key = 'about'
  AND instr(page_content, 'Coast, lakes and rivers (Roman Empire and the Levant):') > 0;
