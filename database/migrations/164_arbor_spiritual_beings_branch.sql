-- Migration 164: Add the Spiritual beings branch to the arbor.
--
-- Need: no spiritual being record is on the arbor. The public arbor draws
-- each card chain under a branch head as a lane, top to bottom in the order of
-- the head's links (frontend/assets/js/arbor/arbor-lanes.js), named by
-- BRANCH_SUBHEADINGS (frontend/assets/js/arbor/arbor-subheadings.js).
--
-- Fix: link the Logos to "Angel of the Lord" as the last branch head, link
-- the head to the first record of each of three lanes (angels, Moses and
-- Elijah at the Transfiguration, Satan and unclean spirits), and link each
-- record to the next one in its lane, in the order of the Spiritual beings
-- list (Gospel order). A record is found by its slug, a missing record is
-- stepped over, and a second run changes nothing. Saved card positions are
-- left alone: the public page does not read them (D-328).
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

CREATE TEMP TABLE arbor_spirit_lane (slug TEXT PRIMARY KEY, lane INTEGER NOT NULL, position INTEGER NOT NULL);

INSERT INTO arbor_spirit_lane (slug, lane, position) VALUES
    ('ministering-angels', 0, 0),
    ('angels-referenced-in-teaching-prophecy', 0, 1),
    ('gabriel', 0, 2),
    ('heavenly-host-multitude-of-angels', 0, 3),
    ('strengthening-angel-in-gethsemane', 0, 4),
    ('angels-at-the-empty-tomb', 0, 5),
    ('angel-at-the-pool-of-bethesda', 0, 6),
    ('the-two-men-in-white-robes-at-the-ascension', 0, 7),
    ('elijah', 1, 8),
    ('moses', 1, 9),
    ('satan-the-devil-beelzebul-evil-one', 2, 10),
    ('spirits-causing-muteness-or-blindness', 2, 11),
    ('demon-possessing-the-syrophoenician-womans-daughter', 2, 12),
    ('unclean-spirit-in-the-synagogue-at-capernaum', 2, 13),
    ('legion', 2, 14),
    ('spirit-causing-a-boys-seizures-and-muteness', 2, 15),
    ('seven-demons-cast-out-of-mary-magdalene', 2, 16),
    ('spirit-of-infirmity', 2, 17);

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT logos.id, head.id, 'root',
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM arbor_edges WHERE source_id = logos.id)
FROM evidence AS logos, evidence AS head
WHERE logos.slug = 'the-logos' AND head.slug = 'angel-of-the-lord';

WITH card AS (
  SELECT evidence.id, arbor_spirit_lane.lane, arbor_spirit_lane.position
  FROM arbor_spirit_lane
  JOIN evidence ON evidence.slug = arbor_spirit_lane.slug
),
first_card AS (
  SELECT card.id, card.lane
  FROM card
  WHERE card.position = (SELECT MIN(other.position) FROM card AS other WHERE other.lane = card.lane)
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT head.id, first_card.id, 'leads_to', first_card.lane
FROM first_card, evidence AS head
WHERE head.slug = 'angel-of-the-lord';

WITH card AS (
  SELECT evidence.id, arbor_spirit_lane.lane, arbor_spirit_lane.position
  FROM arbor_spirit_lane
  JOIN evidence ON evidence.slug = arbor_spirit_lane.slug
),
chain AS (
  SELECT id, LEAD(id) OVER (PARTITION BY lane ORDER BY position) AS next_id
  FROM card
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT id, next_id, 'leads_to', 0
FROM chain
WHERE next_id IS NOT NULL;

DROP TABLE arbor_spirit_lane;
