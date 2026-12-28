-- Migration 163: Add the Objects branch to the arbor.
--
-- Need: no object record is on the arbor. The public arbor draws each card
-- chain under a branch head as a lane, top to bottom in the order of the head's
-- links (frontend/assets/js/arbor/arbor-lanes.js), named by BRANCH_SUBHEADINGS
-- (frontend/assets/js/arbor/arbor-subheadings.js).
--
-- Fix: link the Logos to "Cross" as the last branch head, link the head to
-- the first record of each of seven lanes (clothing and cloth, food and
-- drink, money and treasure, worship, anointing and burial, home and daily
-- life, weapons, bonds and the Passion, outdoors and at sea), and link each
-- record to the next one in its lane, in the order of the Objects list
-- (Gospel order). A record is found by its slug, a missing record is stepped
-- over, and a second run changes nothing. Saved card positions are left
-- alone: the public page does not read them (D-328).
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

CREATE TEMP TABLE arbor_object_lane (slug TEXT PRIMARY KEY, lane INTEGER NOT NULL, position INTEGER NOT NULL);

INSERT INTO arbor_object_lane (slug, lane, position) VALUES
    ('camel-hair-garment', 0, 0),
    ('leather-belt', 0, 1),
    ('fringe-of-garment', 0, 2),
    ('garment-cloak', 0, 3),
    ('robe-scarlet-purple', 0, 4),
    ('linen-cloth', 0, 5),
    ('robe-white', 0, 6),
    ('swaddling-cloths', 0, 7),
    ('robe-splendid', 0, 8),
    ('burial-cloth-strips', 0, 9),
    ('face-cloth', 0, 10),
    ('towel', 0, 11),
    ('seamless-tunic', 0, 12),
    ('honey', 1, 13),
    ('locusts-as-food', 1, 14),
    ('water', 1, 15),
    ('heads-of-grain', 1, 16),
    ('bread', 1, 17),
    ('fish-as-food', 1, 18),
    ('wine', 1, 19),
    ('gall', 1, 20),
    ('sour-wine-vinegar', 1, 21),
    ('honeycomb', 1, 22),
    ('gold', 2, 23),
    ('treasures', 2, 24),
    ('denarius', 2, 25),
    ('inscription', 2, 26),
    ('silver-coins', 2, 27),
    ('treasury-offering-box', 2, 28),
    ('lepton', 2, 29),
    ('coins', 2, 30),
    ('moneybag', 2, 31),
    ('frankincense', 3, 32),
    ('myrrh', 3, 33),
    ('alabaster-jar', 3, 34),
    ('ointment', 3, 35),
    ('temple-curtain', 3, 36),
    ('oil', 3, 37),
    ('spices', 3, 38),
    ('incense', 3, 39),
    ('altar-of-incense', 3, 40),
    ('scroll', 3, 41),
    ('aloes', 3, 42),
    ('bed-mat', 4, 43),
    ('flute', 4, 44),
    ('platter', 4, 45),
    ('basket', 4, 46),
    ('large-basket', 4, 47),
    ('seat', 4, 48),
    ('table', 4, 49),
    ('dish', 4, 50),
    ('cup', 4, 51),
    ('door', 4, 52),
    ('roof', 4, 53),
    ('cushion', 4, 54),
    ('jar-pitcher', 4, 55),
    ('gate', 4, 56),
    ('writing-tablet', 4, 57),
    ('manger', 4, 58),
    ('roof-tiles', 4, 59),
    ('bier', 4, 60),
    ('basin', 4, 61),
    ('lantern', 4, 62),
    ('torch', 4, 63),
    ('charcoal-fire', 4, 64),
    ('club', 5, 65),
    ('sword', 5, 66),
    ('crown-of-thorns', 5, 67),
    ('reed', 5, 68),
    ('lots', 5, 69),
    ('sponge', 5, 70),
    ('chain', 5, 71),
    ('fetters', 5, 72),
    ('whip-of-cords', 5, 73),
    ('sheath', 5, 74),
    ('hyssop-stalk', 5, 75),
    ('spear', 5, 76),
    ('star', 6, 77),
    ('stone', 6, 78),
    ('net', 6, 79),
    ('boat', 6, 80),
    ('branches', 6, 81),
    ('leaves', 6, 82),
    ('rock', 6, 83),
    ('dust', 6, 84),
    ('mud', 6, 85);

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT logos.id, head.id, 'root',
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM arbor_edges WHERE source_id = logos.id)
FROM evidence AS logos, evidence AS head
WHERE logos.slug = 'the-logos' AND head.slug = 'cross';

WITH card AS (
  SELECT evidence.id, arbor_object_lane.lane, arbor_object_lane.position
  FROM arbor_object_lane
  JOIN evidence ON evidence.slug = arbor_object_lane.slug
),
first_card AS (
  SELECT card.id, card.lane
  FROM card
  WHERE card.position = (SELECT MIN(other.position) FROM card AS other WHERE other.lane = card.lane)
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT head.id, first_card.id, 'leads_to', first_card.lane
FROM first_card, evidence AS head
WHERE head.slug = 'cross';

WITH card AS (
  SELECT evidence.id, arbor_object_lane.lane, arbor_object_lane.position
  FROM arbor_object_lane
  JOIN evidence ON evidence.slug = arbor_object_lane.slug
),
chain AS (
  SELECT id, LEAD(id) OVER (PARTITION BY lane ORDER BY position) AS next_id
  FROM card
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT id, next_id, 'leads_to', 0
FROM chain
WHERE next_id IS NOT NULL;

DROP TABLE arbor_object_lane;
