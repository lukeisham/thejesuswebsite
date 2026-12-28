-- Need: the Judea map now reaches 40 km further east, across the Jordan to
-- Gerasa, Philadelphia and the Moab plateau, and names four towns that no map
-- wrote before.
-- Fix: add Heshbon, Medeba, Gadora and Dibon with their names and Pleiades
-- numbers, list Gerasa and Philadelphia on the Judea map too, and give the
-- Judea image a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same rows from database/schema.sql. A second run changes
-- nothing.

INSERT OR IGNORE INTO map_labels
  (popular_name, bible_name, first_century_name, modern_name, lat, lng, position_certainty, map_keys)
VALUES
  ('Dibon', 'Dibon', 'Dibon', 'Dhiban, Jordan', 31.50224, 35.77657, 'sure', 'judea'),
  ('Gadora', NULL, 'Gadara', 'Near es-Salt, Jordan', 32.02234, 35.71699, 'likely', 'judea'),
  ('Heshbon', 'Heshbon', 'Esbus', 'Tell Hesban, Jordan', 31.80081, 35.80906, 'sure', 'judea'),
  ('Medeba', 'Medeba', 'Medaba', 'Madaba, Jordan', 31.71611, 35.79548, 'sure', 'judea');

INSERT INTO identifiers (pleiades_number, published_draft)
    SELECT column1, 1 FROM (VALUES ('697654'), ('697665'), ('697662'), ('697701'))
    WHERE column1 NOT IN (SELECT pleiades_number FROM identifiers WHERE pleiades_number IS NOT NULL);
INSERT OR IGNORE INTO map_label_identifiers (map_label_id, identifier_id, citation_order)
    SELECT l.id, (SELECT MIN(id) FROM identifiers WHERE pleiades_number = n.column2), -1
    FROM (VALUES ('Dibon', '697654'), ('Gadora', '697665'), ('Heshbon', '697662'),
                 ('Medeba', '697701')) AS n
    JOIN map_labels l ON l.popular_name = n.column1;

UPDATE map_labels SET map_keys = map_keys || ',judea'
    WHERE popular_name IN ('Gerasa', 'Philadelphia') AND (',' || map_keys || ',') NOT LIKE '%,judea,%';

UPDATE maps SET image_path = '/assets/images/maps/judea.svg?v=11' WHERE map_key = 'judea';
