-- Need: the Roman Empire map now washes Rome's provinces purple, marks client
-- kingdoms and colonies, and washes the Germanic peoples and the Parthian
-- Empire, naming six peoples and kingdoms that no map wrote before.
-- Fix: add the six labels with their names and Pleiades numbers, and give the
-- Roman Empire image a new ?v= because nginx serves it as immutable.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same rows from database/schema.sql. A second run changes
-- nothing.

INSERT OR IGNORE INTO map_labels
  (popular_name, bible_name, first_century_name, modern_name, lat, lng, position_certainty, map_keys)
VALUES
  ('Bastarnae', NULL, 'Bastarnae', 'Moldova and north-eastern Romania', 45.5, 28.5, 'doubtful', 'roman-empire'),
  ('Chatti', NULL, 'Chatti', 'Northern Hesse, Germany', 50.8418, 8.7151, 'likely', 'roman-empire'),
  ('Lugii', NULL, 'Lugii', 'Silesia, Poland', 51.52706, 16.7764, 'likely', 'roman-empire'),
  ('Marcomanni', NULL, 'Marcomanni', 'Bohemia, Czech Republic', 50.37818, 14.51849, 'likely', 'roman-empire'),
  ('Osrhoene', NULL, 'Osrhoene', 'Urfa region, south-eastern Turkey', 37.25, 38.25, 'doubtful', 'roman-empire'),
  ('Quadi', NULL, 'Quadi', 'Moravia and western Slovakia', 48.83708, 17.35678, 'likely', 'roman-empire');

INSERT INTO identifiers (pleiades_number, published_draft)
    SELECT column1, 1 FROM (VALUES ('216728'), ('108885'), ('20533'), ('118831'), ('658561'), ('128501'))
    WHERE column1 NOT IN (SELECT pleiades_number FROM identifiers WHERE pleiades_number IS NOT NULL);
INSERT OR IGNORE INTO map_label_identifiers (map_label_id, identifier_id, citation_order)
    SELECT l.id, (SELECT MIN(id) FROM identifiers WHERE pleiades_number = n.column2), -1
    FROM (VALUES ('Bastarnae', '216728'), ('Chatti', '108885'), ('Lugii', '20533'),
                 ('Marcomanni', '118831'), ('Osrhoene', '658561'), ('Quadi', '128501')) AS n
    JOIN map_labels l ON l.popular_name = n.column1;

UPDATE maps SET image_path = '/assets/images/maps/roman-empire.svg?v=9' WHERE map_key = 'roman-empire';
