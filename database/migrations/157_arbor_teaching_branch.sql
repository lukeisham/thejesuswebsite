-- Migration 157: Add the Teaching branch to the arbor.
--
-- Need: no parable, sermon, discourse or aphorism is on the arbor. The public
-- arbor draws each card chain under a branch head as a lane, top to bottom in
-- the order of the head's links (frontend/assets/js/arbor/arbor-lanes.js),
-- named by BRANCH_SUBHEADINGS (frontend/assets/js/arbor/arbor-subheadings.js).
--
-- Fix: link the Logos to "The Nazareth Synagogue Sermon" as the last branch
-- head, link the head to the first record of each of four lanes (parables,
-- sermons, discourses, aphorisms), and link each record to the next one in its
-- lane, in the order of the Parables and Sermons & Sayings lists (Matthew,
-- Mark, Luke, then John). A record is found by its slug, a missing record is
-- stepped over, and a second run changes nothing. Saved card positions are
-- left alone: the public page does not read them (D-328).
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

CREATE TEMP TABLE arbor_teaching_lane (slug TEXT PRIMARY KEY, lane INTEGER NOT NULL, position INTEGER NOT NULL);

INSERT INTO arbor_teaching_lane (slug, lane, position) VALUES
    ('parable-wise-and-foolish-builders', 0, 0),
    ('parable-the-sower', 0, 1),
    ('parable-wheat-and-weeds', 0, 2),
    ('parable-mustard-seed', 0, 3),
    ('parable-yeast-in-the-flour', 0, 4),
    ('parable-hidden-treasure', 0, 5),
    ('parable-pearl-of-great-price', 0, 6),
    ('parable-the-net', 0, 7),
    ('parable-lost-sheep', 0, 8),
    ('parable-unforgiving-servant', 0, 9),
    ('parable-workers-in-the-vineyard', 0, 10),
    ('parable-two-sons', 0, 11),
    ('parable-wicked-tenants', 0, 12),
    ('parable-great-banquet', 0, 13),
    ('parable-wedding-garment', 0, 14),
    ('parable-faithful-and-wicked-servant', 0, 15),
    ('parable-ten-virgins', 0, 16),
    ('parable-talents-or-minas', 0, 17),
    ('parable-seed-that-grows-secretly', 0, 18),
    ('parable-two-debtors', 0, 19),
    ('parable-good-samaritan', 0, 20),
    ('parable-rich-fool', 0, 21),
    ('parable-barren-fig-tree', 0, 22),
    ('parable-places-at-a-feast', 0, 23),
    ('parable-lost-coin', 0, 24),
    ('parable-prodigal-son', 0, 25),
    ('parable-dishonest-manager', 0, 26),
    ('parable-rich-man-and-lazarus', 0, 27),
    ('parable-persistent-widow', 0, 28),
    ('parable-pharisee-and-tax-collector', 0, 29),
    ('parable-good-shepherd-and-the-gate', 0, 30),
    ('sermon-on-the-mount', 1, 31),
    ('sermon-missionary-apostolic', 1, 32),
    ('sermon-testimony-about-john-the-baptist', 1, 33),
    ('sermon-community-church', 1, 34),
    ('sermon-woes-against-scribes-and-pharisees', 1, 35),
    ('sermon-olivet-discourse', 1, 36),
    ('sermon-on-the-plain', 1, 37),
    ('sermon-post-resurrection-ascension-charge', 1, 38),
    ('sermon-good-shepherd', 1, 39),
    ('sermon-farewell-address', 1, 40),
    ('discourse-beelzebul-strong-man', 2, 41),
    ('discourse-marriage-divorce-celibacy-and-wealth', 2, 42),
    ('discourse-true-greatness-servant-leadership', 2, 43),
    ('discourse-defilement-clean-and-unclean', 2, 44),
    ('discourse-teaching-on-prayer-and-persistence', 2, 45),
    ('discourse-luke-12-teaching-block', 2, 46),
    ('discourse-table-talk-banquet-and-counting-the-cost', 2, 47),
    ('discourse-coming-of-the-kingdom', 2, 48),
    ('discourse-nicodemus', 2, 49),
    ('discourse-samaritan-woman', 2, 50),
    ('discourse-on-the-son-divine-authority', 2, 51),
    ('discourse-bread-of-life', 2, 52),
    ('discourse-light-of-the-world-truth-and-freedom', 2, 53),
    ('discourse-hour-has-come-glorification', 2, 54),
    ('parable-the-sick-need-a-doctor', 3, 55),
    ('parable-wedding-guests-and-the-bridegroom', 3, 56),
    ('parable-new-patch-on-an-old-coat', 3, 57),
    ('parable-new-wine-in-old-wineskins', 3, 58),
    ('parable-large-harvest-few-workers', 3, 59),
    ('parable-return-of-the-unclean-spirit', 3, 60),
    ('parable-householder-with-new-and-old-treasures', 3, 61),
    ('parable-childrens-bread-and-the-dogs', 3, 62),
    ('parable-yeast-of-the-pharisees', 3, 63),
    ('parable-hand-on-the-plough', 3, 64),
    ('parable-unworthy-servants', 3, 65),
    ('parable-green-wood-and-dry', 3, 66),
    ('parable-fields-ready-for-harvest', 3, 67),
    ('parable-walking-in-daylight', 3, 68),
    ('parable-bathed-person-needs-only-feet-washed', 3, 69);

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT logos.id, head.id, 'root',
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM arbor_edges WHERE source_id = logos.id)
FROM evidence AS logos, evidence AS head
WHERE logos.slug = 'the-logos' AND head.slug = 'sermon-nazareth-synagogue';

WITH card AS (
  SELECT evidence.id, arbor_teaching_lane.lane, arbor_teaching_lane.position
  FROM arbor_teaching_lane
  JOIN evidence ON evidence.slug = arbor_teaching_lane.slug
),
first_card AS (
  SELECT card.id, card.lane
  FROM card
  WHERE card.position = (SELECT MIN(other.position) FROM card AS other WHERE other.lane = card.lane)
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT head.id, first_card.id, 'leads_to', first_card.lane
FROM first_card, evidence AS head
WHERE head.slug = 'sermon-nazareth-synagogue';

WITH card AS (
  SELECT evidence.id, arbor_teaching_lane.lane, arbor_teaching_lane.position
  FROM arbor_teaching_lane
  JOIN evidence ON evidence.slug = arbor_teaching_lane.slug
),
chain AS (
  SELECT id, LEAD(id) OVER (PARTITION BY lane ORDER BY position) AS next_id
  FROM card
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT id, next_id, 'leads_to', 0
FROM chain
WHERE next_id IS NOT NULL;

DROP TABLE arbor_teaching_lane;
