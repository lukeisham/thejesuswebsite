-- Need: Places stores Pleiades numbers and map hints only in free text, so it
-- cannot filter those values consistently.
-- Fix: Add normalized fields, backfill current rows, and seed every no-number
-- name from the map registries. Marker map keys come from the SVG marker parser.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the same fields and seed rows from database/schema.sql.

ALTER TABLE resources ADD COLUMN pleiades_number TEXT;
ALTER TABLE resources ADD COLUMN map_keys TEXT;

CREATE INDEX IF NOT EXISTS idx_evidence_places_published ON evidence (id)
    WHERE gospel_category = 'places' AND published_draft = 1;

UPDATE resources
SET pleiades_number = COALESCE(
        pleiades_number,
        CASE
            WHEN resource_url IS NOT NULL
             AND length(resource_url) > length(rtrim(resource_url, '0123456789'))
            THEN substr(resource_url, length(rtrim(resource_url, '0123456789')) + 1)
        END
    )
WHERE list_key = 'places';

WITH described_maps AS (
    SELECT
        id,
        lower(substr(resource_description, 1, instr(lower(resource_description), ' map') - 1)) AS map_names
    FROM resources
    WHERE list_key = 'places'
      AND resource_description IS NOT NULL
      AND instr(lower(resource_description), ' map') > 0
)
UPDATE resources
SET map_keys = COALESCE(
    map_keys,
    (
        SELECT NULLIF(trim(
            (CASE WHEN instr(map_names, 'roman empire') > 0 THEN 'roman-empire,' ELSE '' END) ||
            (CASE WHEN instr(map_names, 'levant') > 0 THEN 'levant,' ELSE '' END) ||
            (CASE WHEN instr(map_names, 'judea') > 0 THEN 'judea,' ELSE '' END) ||
            (CASE WHEN instr(map_names, 'galilee') > 0 THEN 'galilee,' ELSE '' END) ||
            (CASE WHEN instr(map_names, 'jerusalem') > 0 THEN 'jerusalem,' ELSE '' END),
            ','
        ), '')
        FROM described_maps
        WHERE described_maps.id = resources.id
    )
)
WHERE list_key = 'places';

WITH place_seeds(resource_title, map_keys, seed_order) AS (
  VALUES
    ('Mt. of Olives', 'judea', 0),
    ('Ramah', 'judea', 1),
    ('Nain', 'galilee', 2),
    ('Endor', 'galilee', 3),
    ('Shunem', 'galilee', 4),
    ('Gath-hepher', 'galilee', 5),
    ('Japhia', 'galilee', 6),
    ('Abel-beth-maachah', 'galilee', 7),
    ('Bay of Acre', 'galilee', 8),
    ('Harod', 'galilee', 9),
    ('Mt. Meron', 'galilee', 10),
    ('Mt. Gilboa', 'galilee', 11),
    ('Hill of Moreh', 'galilee', 12),
    ('Horns of Hattin', 'galilee', 13),
    ('Judean Hills', 'judea', 14),
    ('MOESIA', 'roman-empire', 15),
    ('BOSPORUS', 'roman-empire', 16),
    ('UPPER CITY', 'jerusalem', 17),
    ('LOWER CITY', 'jerusalem', 18),
    ('SECOND QUARTER', 'jerusalem', 19),
    ('KIDRON VALLEY', 'jerusalem', 20),
    ('VALLEY OF HINNOM (GEHENNA)', 'jerusalem', 21),
    ('TYROPOEON VALLEY', 'jerusalem', 22),
    ('Bezetha', 'jerusalem', 23),
    ('Mount of Offence', 'jerusalem', 24),
    ('Antonia', 'jerusalem', 25),
    ('Golgotha', 'jerusalem', 26),
    ('Garden Tomb', 'jerusalem', 27),
    ('Herod''s Palace', 'jerusalem', 28),
    ('Gennath Gate', 'jerusalem', 29),
    ('Essene Gate', 'jerusalem', 30),
    ('Upper Room (trad.)', 'jerusalem', 31),
    ('Hasmonean palace', 'jerusalem', 32),
    ('Xystus', 'jerusalem', 33),
    ('Pool of Bethesda', 'jerusalem', 34),
    ('Struthion Pool', 'jerusalem', 35),
    ('Pool of the Towers (Hezekiah''s Pool)', 'jerusalem', 36),
    ('Serpents'' Pool?', 'jerusalem', 37),
    ('Pool of Siloam', 'jerusalem', 38),
    ('Gihon Spring', 'jerusalem', 39),
    ('Gethsemane', 'jerusalem', 40),
    ('Kidron tombs (Absalom, Zechariah)', 'jerusalem', 41),
    ('Akeldama (trad.)', 'jerusalem', 42),
    ('Royal Stoa', 'jerusalem', 43),
    ('Solomon''s Portico', 'jerusalem', 44)
)
INSERT INTO resources (
    list_key, resource_title, sort_order, published_draft, in_holding_pen,
    item_type, pleiades_number, map_keys
)
SELECT
    'places',
    place_seeds.resource_title,
    (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM resources WHERE list_key = 'places') + place_seeds.seed_order,
    1,
    0,
    'item',
    NULL,
    place_seeds.map_keys
FROM place_seeds
WHERE NOT EXISTS (
    SELECT 1
    FROM resources
    WHERE list_key = 'places'
      AND resource_title = place_seeds.resource_title
      AND published_draft = 1
      AND pleiades_number IS NULL
)
ORDER BY place_seeds.seed_order;
