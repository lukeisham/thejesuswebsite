-- Need: the Jerusalem map is redrawn at 2000 units a side with height lines,
-- and now writes En-rogel and the Huldah Gates. Two of its labels held a point
-- off the thing they name: the Pool of Siloam beside the Second Temple pool,
-- and the Mount of Olives on the slope below its summit.
-- Fix: add the two labels with their names, move the two points, and give the
-- Jerusalem image a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same rows from database/schema.sql. A second run changes
-- nothing.

INSERT OR IGNORE INTO map_labels
  (popular_name, bible_name, first_century_name, modern_name, lat, lng, position_certainty, map_keys)
VALUES
  ('En-rogel', 'En-rogel', NULL, 'Bir Ayyub, Silwan', 31.76745, 35.23535, 'likely', 'jerusalem'),
  ('Huldah Gates', NULL, 'Huldah Gates', 'Double and Triple Gates, south wall of the Temple Mount', 31.775944, 35.236611, 'sure', 'jerusalem');

UPDATE map_labels SET lat = 31.7704, lng = 35.2352 WHERE popular_name = 'Pool of Siloam';
UPDATE map_labels SET lat = 31.77918, lng = 35.24767 WHERE popular_name = 'Mt. of Olives';

UPDATE maps SET image_path = '/assets/images/maps/jerusalem.svg?v=10' WHERE map_key = 'jerusalem';
