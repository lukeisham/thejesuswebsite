-- Migration 158: Add the Miracles branch to the arbor.
--
-- Need: no miracle record is on the arbor. The public arbor draws each card
-- chain under a branch head as a lane, top to bottom in the order of the head's
-- links (frontend/assets/js/arbor/arbor-lanes.js), named by BRANCH_SUBHEADINGS
-- (frontend/assets/js/arbor/arbor-subheadings.js).
--
-- Fix: link the Logos to "Resurrection of Jesus" as the last branch head,
-- link the head to the first record of each of five lanes (healings,
-- exorcisms, raisings of the dead, power over nature, the ascension and
-- Pentecost), and link each record to the next one in its lane, in the order
-- of the Miracles list (Matthew, Mark, Luke, John, then Acts). A record is
-- found by its slug, a missing record is stepped over, and a second run
-- changes nothing. Saved card positions are left alone: the public page does
-- not read them (D-328).
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

CREATE TEMP TABLE arbor_miracle_lane (slug TEXT PRIMARY KEY, lane INTEGER NOT NULL, position INTEGER NOT NULL);

INSERT INTO arbor_miracle_lane (slug, lane, position) VALUES
    ('man-with-leprosy', 0, 0),
    ('centurions-servant', 0, 1),
    ('peters-mother-in-law', 0, 2),
    ('paralytic-let-down-through-the-roof', 0, 3),
    ('woman-with-chronic-bleeding', 0, 4),
    ('two-blind-men', 0, 5),
    ('man-with-a-shriveled-hand', 0, 6),
    ('canaanite-syrophoenician-womans-daughter', 0, 7),
    ('blind-bartimaeus-and-companion', 0, 8),
    ('deaf-and-mute-man', 0, 9),
    ('blind-man-at-bethsaida', 0, 10),
    ('crippled-woman-bent-over-18-years', 0, 11),
    ('man-with-dropsy-edema', 0, 12),
    ('ten-men-with-leprosy', 0, 13),
    ('restoring-the-high-priests-servants-ear', 0, 14),
    ('royal-officials-son-at-capernaum', 0, 15),
    ('invalid-at-the-pool-of-bethesda', 0, 16),
    ('man-born-blind', 0, 17),
    ('demon-possessed-men-at-gadara', 1, 18),
    ('demon-possessed-mute-man', 1, 19),
    ('blind-and-mute-demoniac', 1, 20),
    ('boy-with-an-unclean-spirit', 1, 21),
    ('man-in-the-synagogue-at-capernaum', 1, 22),
    ('jairuss-daughter', 2, 23),
    ('widows-son-at-nain', 2, 24),
    ('lazarus', 2, 25),
    ('calming-the-storm', 3, 26),
    ('feeding-the-5000', 3, 27),
    ('walking-on-water', 3, 28),
    ('feeding-the-4000', 3, 29),
    ('coin-in-the-fishs-mouth', 3, 30),
    ('withering-the-fig-tree', 3, 31),
    ('first-miraculous-catch-of-fish', 3, 32),
    ('turning-water-into-wine-at-cana', 3, 33),
    ('second-miraculous-catch-of-fish', 3, 34),
    ('the-ascension', 4, 35),
    ('the-outpouring-of-the-holy-spirit-at-pentecost', 4, 36);

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT logos.id, head.id, 'root',
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM arbor_edges WHERE source_id = logos.id)
FROM evidence AS logos, evidence AS head
WHERE logos.slug = 'the-logos' AND head.slug = 'jesuss-own-resurrection';

WITH card AS (
  SELECT evidence.id, arbor_miracle_lane.lane, arbor_miracle_lane.position
  FROM arbor_miracle_lane
  JOIN evidence ON evidence.slug = arbor_miracle_lane.slug
),
first_card AS (
  SELECT card.id, card.lane
  FROM card
  WHERE card.position = (SELECT MIN(other.position) FROM card AS other WHERE other.lane = card.lane)
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT head.id, first_card.id, 'leads_to', first_card.lane
FROM first_card, evidence AS head
WHERE head.slug = 'jesuss-own-resurrection';

WITH card AS (
  SELECT evidence.id, arbor_miracle_lane.lane, arbor_miracle_lane.position
  FROM arbor_miracle_lane
  JOIN evidence ON evidence.slug = arbor_miracle_lane.slug
),
chain AS (
  SELECT id, LEAD(id) OVER (PARTITION BY lane ORDER BY position) AS next_id
  FROM card
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT id, next_id, 'leads_to', 0
FROM chain
WHERE next_id IS NOT NULL;

DROP TABLE arbor_miracle_lane;
