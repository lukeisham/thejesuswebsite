-- Need: the Levant map now washes the lands Rome ruled directly in AD 30, gives
-- each client realm its own colour, draws Herod's kingdom of 4 BC as a line, traces
-- its roads along the AWMC roads layer and is drawn at 1258 x 2000.
-- Fix: give the Levant image a new ?v= because nginx serves it as immutable, and add
-- the AWMC credit for Herod's border and the roads to the About page's map sources,
-- just before the Roman Empire and Levant coast line. The credit goes in only while
-- that line is still there and the credit is not, so an edit made in the admin stays.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same from database/schema.sql. A second run changes nothing.

UPDATE maps SET image_path = '/assets/images/maps/levant.svg?v=11' WHERE map_key = 'levant';

UPDATE site_pages
SET page_content = replace(page_content,
    '{"type":"paragraph","content":[{"type":"text","text":"Coast, lakes and rivers (Roman Empire and the Levant):"',
    '{"type":"paragraph","content":[{"type":"text","text":"Herod’s kingdom and roads (the Levant):","marks":[{"type":"bold"}]},{"type":"text","text":" adapted from "},{"type":"text","text":"Ancient World Mapping Center geodata","marks":[{"type":"link","href":"https://github.com/AWMC/geodata"}]},{"type":"text","text":", derived from the "},{"type":"text","text":"Barrington Atlas of the Greek and Roman World","marks":[{"type":"italic"}]},{"type":"text","text":", available under the "},{"type":"text","text":"Open Database Licence","marks":[{"type":"link","href":"https://opendatacommons.org/licenses/odbl/1-0/"}]},{"type":"text","text":". Herod’s border was widened to take in Hippos and Gadara and to leave out Ascalon, after Josephus."}]},{"type":"paragraph","content":[{"type":"text","text":"Coast, lakes and rivers (Roman Empire and the Levant):"')
WHERE page_key = 'about'
  AND instr(page_content, '{"type":"paragraph","content":[{"type":"text","text":"Coast, lakes and rivers (Roman Empire and the Levant):"') > 0
  AND instr(page_content, 'Herod’s kingdom and roads (the Levant):') = 0;
