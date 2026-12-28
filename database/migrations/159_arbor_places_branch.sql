-- Migration 159: Add the Places branch to the arbor.
--
-- Need: no place record is on the arbor. The public arbor draws each card
-- chain under a branch head as a lane, top to bottom in the order of the head's
-- links (frontend/assets/js/arbor/arbor-lanes.js), named by BRANCH_SUBHEADINGS
-- (frontend/assets/js/arbor/arbor-subheadings.js).
--
-- Fix: link the Logos to "Jerusalem" as the last branch head, link the head
-- to the first record of each of eight lanes (lands and regions, towns of
-- Judea, towns of Galilee, towns beyond them, faraway places, waters, hills
-- and wilderness, sites in Jerusalem, houses and other spots), and link each
-- record to the next one in its lane, in the order of the Places list
-- (alphabetical). A record is found by its slug, a missing record is stepped
-- over, and a second run changes nothing. Saved card positions are left alone:
-- the public page does not read them (D-328).
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

CREATE TEMP TABLE arbor_place_lane (slug TEXT PRIMARY KEY, lane INTEGER NOT NULL, position INTEGER NOT NULL);

INSERT INTO arbor_place_lane (slug, lane, position) VALUES
    ('abilene', 0, 0),
    ('cyrenaica', 0, 1),
    ('decapolis', 0, 2),
    ('egypt', 0, 3),
    ('galilee', 0, 4),
    ('idumea', 0, 5),
    ('iturea', 0, 6),
    ('judea', 0, 7),
    ('perea', 0, 8),
    ('phoenicia', 0, 9),
    ('samaria', 0, 10),
    ('syria', 0, 11),
    ('trachonitis', 0, 12),
    ('arimathea', 1, 13),
    ('bethany', 1, 14),
    ('bethlehem', 1, 15),
    ('bethphage', 1, 16),
    ('emmaus', 1, 17),
    ('ephraim', 1, 18),
    ('jericho', 1, 19),
    ('kerioth', 1, 20),
    ('ramah', 1, 21),
    ('bethsaida', 2, 22),
    ('cana', 2, 23),
    ('capernaum', 2, 24),
    ('chorazin', 2, 25),
    ('dalmanutha', 2, 26),
    ('gennesaret', 2, 27),
    ('magadan', 2, 28),
    ('magdala', 2, 29),
    ('nain', 2, 30),
    ('nazareth', 2, 31),
    ('tiberias', 2, 32),
    ('aenon', 3, 33),
    ('bethany-beyond-the-jordan', 3, 34),
    ('caesarea-philippi', 3, 35),
    ('gadara', 3, 36),
    ('gerasa', 3, 37),
    ('salim', 3, 38),
    ('sarepta-zarephath', 3, 39),
    ('sidon', 3, 40),
    ('sychar', 3, 41),
    ('tyre', 3, 42),
    ('babylon', 4, 43),
    ('cyrene', 4, 44),
    ('nineveh', 4, 45),
    ('rome', 4, 46),
    ('sheba', 4, 47),
    ('sodom-and-gomorrah', 4, 48),
    ('brook-kidron', 5, 49),
    ('golgotha', 5, 50),
    ('jacobs-well', 5, 51),
    ('jordan-river', 5, 52),
    ('mount-of-olives', 5, 53),
    ('mount-zion', 5, 54),
    ('pool-of-bethesda', 5, 55),
    ('pool-of-siloam', 5, 56),
    ('sea-of-galilee', 5, 57),
    ('wilderness-of-judea', 5, 58),
    ('bethesda', 6, 59),
    ('gabbatha-the-stone-pavement', 6, 60),
    ('garden-with-a-new-tomb', 6, 61),
    ('gethsemane', 6, 62),
    ('hakeldama-field-of-blood', 6, 63),
    ('herods-palace', 6, 64),
    ('house-of-the-high-priest', 6, 65),
    ('house-of-the-water-carrier', 6, 66),
    ('pinnacle-of-the-temple', 6, 67),
    ('sheep-gate', 6, 68),
    ('solomons-colonnade', 6, 69),
    ('the-potters-field', 6, 70),
    ('the-praetorium', 6, 71),
    ('the-sanhedrin-council-chamber', 6, 72),
    ('the-temple', 6, 73),
    ('the-treasury', 6, 74),
    ('the-upper-room', 6, 75),
    ('tower-of-siloam', 6, 76),
    ('brow-of-the-hill-at-nazareth', 7, 77),
    ('deserted-place-of-the-feeding-of-the-5-000', 7, 78),
    ('fields-around-bethlehem', 7, 79),
    ('house-of-jairus', 7, 80),
    ('house-of-mary-martha-and-lazarus', 7, 81),
    ('house-of-simon-the-leper', 7, 82),
    ('house-of-simon-the-pharisee', 7, 83),
    ('house-of-zacchaeus', 7, 84),
    ('house-visited-by-the-magi', 7, 85),
    ('house-where-the-roof-was-dug-through', 7, 86),
    ('level-place-of-the-sermon-on-the-plain', 7, 87),
    ('matthews-levis-house', 7, 88),
    ('matthews-levis-tax-booth', 7, 89),
    ('mountain-of-the-sermon-on-the-mount', 7, 90),
    ('mountain-of-the-transfiguration', 7, 91),
    ('simon-peters-house', 7, 92),
    ('synagogue-of-capernaum', 7, 93),
    ('synagogue-of-nazareth', 7, 94),
    ('the-inn-guest-room', 7, 95),
    ('the-manger', 7, 96),
    ('the-sycamore-fig-tree', 7, 97),
    ('tomb-of-lazarus', 7, 98),
    ('unnamed-house-in-tyre', 7, 99);

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT logos.id, head.id, 'root',
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM arbor_edges WHERE source_id = logos.id)
FROM evidence AS logos, evidence AS head
WHERE logos.slug = 'the-logos' AND head.slug = 'jerusalem';

WITH card AS (
  SELECT evidence.id, arbor_place_lane.lane, arbor_place_lane.position
  FROM arbor_place_lane
  JOIN evidence ON evidence.slug = arbor_place_lane.slug
),
first_card AS (
  SELECT card.id, card.lane
  FROM card
  WHERE card.position = (SELECT MIN(other.position) FROM card AS other WHERE other.lane = card.lane)
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT head.id, first_card.id, 'leads_to', first_card.lane
FROM first_card, evidence AS head
WHERE head.slug = 'jerusalem';

WITH card AS (
  SELECT evidence.id, arbor_place_lane.lane, arbor_place_lane.position
  FROM arbor_place_lane
  JOIN evidence ON evidence.slug = arbor_place_lane.slug
),
chain AS (
  SELECT id, LEAD(id) OVER (PARTITION BY lane ORDER BY position) AS next_id
  FROM card
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT id, next_id, 'leads_to', 0
FROM chain
WHERE next_id IS NOT NULL;

DROP TABLE arbor_place_lane;
