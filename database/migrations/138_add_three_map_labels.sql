-- Need: no map writes Bethany beyond the Jordan, Sychar or Bethphage, so a
-- record set there must take a nearby or wider name.
-- Fix: add the three labels with their names, and give the Judea image, which
-- now writes them, a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same rows from database/schema.sql.

INSERT OR IGNORE INTO map_labels
  (popular_name, bible_name, first_century_name, modern_name, lat, lng, position_certainty, map_keys)
VALUES
  ('Bethany beyond the Jordan', 'Bethany beyond the Jordan', 'Bethania', 'Al-Maghtas, Jordan', 31.83722, 35.55028, 'likely', 'judea'),
  ('Bethphage', 'Bethphage', 'Bethphage', 'At-Tur, Mount of Olives', 31.7772, 35.2508, 'likely', 'judea'),
  ('Sychar', 'Sychar', 'Sichar', 'Askar, Nablus', 32.21986, 35.29744, 'likely', 'judea');

UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=8' WHERE map_key = 'judea';
