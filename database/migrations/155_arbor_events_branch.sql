-- Migration 155: Add the Events branch to the arbor.
--
-- Need: no events record is on the arbor. The public arbor draws each card
-- chain under a branch head as a lane, top to bottom in the order of the head's
-- links (frontend/assets/js/arbor/arbor-lanes.js), named by BRANCH_SUBHEADINGS
-- (frontend/assets/js/arbor/arbor-subheadings.js).
--
-- Fix: link the Logos to "Pre-incarnation" (Robertson section 2) as the last
-- branch head, link the head to the first event of each of the nine event
-- groups (D-268), in group order, and link each event to the next one in its
-- group, in the order of the Robertson section in its description. Pentecost
-- and the return of Jesus, which have no section, end the last group. A record
-- is found by its slug, a missing record is stepped over, and a second run
-- changes nothing. Saved card positions are left alone: the public page does
-- not read them (D-328).
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

CREATE TEMP TABLE arbor_event_lane (slug TEXT PRIMARY KEY, lane INTEGER NOT NULL, position INTEGER NOT NULL);

INSERT INTO arbor_event_lane (slug, lane, position) VALUES
    ('the-birth-of-john-the-baptist-announced-to-zacharias', 0, 0),
    ('the-birth-of-jesus-announced-to-mary', 0, 1),
    ('elizabeth-greets-mary', 0, 2),
    ('the-magnificat-of-mary', 0, 3),
    ('the-birth-and-childhood-of-john-the-baptist', 0, 4),
    ('the-birth-of-jesus-announced-to-joseph', 0, 5),
    ('the-birth-of-jesus', 0, 6),
    ('the-angels-and-the-shepherds', 0, 7),
    ('the-circumcision-of-jesus', 0, 8),
    ('the-presentation-in-the-temple', 0, 9),
    ('the-visit-of-the-magi', 0, 10),
    ('the-flight-to-egypt-and-the-slaughter-at-bethlehem', 0, 11),
    ('the-return-from-egypt-to-nazareth', 0, 12),
    ('the-childhood-of-jesus-at-nazareth', 0, 13),
    ('the-boy-jesus-visits-jerusalem', 0, 14),
    ('the-eighteen-years-at-nazareth', 0, 15),
    ('the-time-of-the-beginning', 1, 16),
    ('john-the-baptist-and-his-message', 1, 17),
    ('a-sample-of-johns-preaching', 1, 18),
    ('john-foretells-the-messiah', 1, 19),
    ('the-baptism-of-jesus', 1, 20),
    ('the-temptation-of-jesus', 1, 21),
    ('johns-testimony-to-the-delegation-from-jerusalem', 1, 22),
    ('john-identifies-jesus-as-the-messiah', 1, 23),
    ('the-first-disciples', 1, 24),
    ('the-first-miracle-at-cana', 1, 25),
    ('the-first-stay-at-capernaum', 1, 26),
    ('the-first-cleansing-of-the-temple', 1, 27),
    ('the-interview-with-nicodemus', 1, 28),
    ('the-parallel-ministry-of-jesus-and-john', 1, 29),
    ('jesus-leaves-judea', 1, 30),
    ('the-samaritan-woman-at-jacobs-well', 1, 31),
    ('the-arrival-in-galilee', 1, 32),
    ('teaching-in-galilee', 2, 33),
    ('the-noblemans-son-healed', 2, 34),
    ('the-first-rejection-at-nazareth', 2, 35),
    ('the-new-home-in-capernaum', 2, 36),
    ('the-call-of-the-four-fishermen', 2, 37),
    ('the-demoniac-in-the-synagogue-at-capernaum', 2, 38),
    ('peters-mother-in-law-and-many-others-healed', 2, 39),
    ('the-first-tour-of-galilee', 2, 40),
    ('the-healing-of-a-leper', 2, 41),
    ('the-paralytic-lowered-through-the-roof', 2, 42),
    ('the-call-of-matthew-and-his-feast', 2, 43),
    ('the-question-about-fasting', 2, 44),
    ('the-lame-man-healed-at-a-feast-in-jerusalem', 2, 45),
    ('plucking-grain-on-the-sabbath', 2, 46),
    ('the-withered-hand-healed-on-the-sabbath', 2, 47),
    ('healing-crowds-by-the-sea-of-galilee', 2, 48),
    ('the-choosing-of-the-twelve', 2, 49),
    ('the-sermon-on-the-mount', 2, 50),
    ('the-centurions-servant-healed', 2, 51),
    ('the-widows-son-raised-at-nain', 2, 52),
    ('the-message-from-john-the-baptist', 2, 53),
    ('woes-on-the-unrepentant-cities', 2, 54),
    ('the-anointing-in-the-house-of-simon-the-pharisee', 2, 55),
    ('the-second-tour-of-galilee', 2, 56),
    ('the-charge-of-league-with-beelzebul', 2, 57),
    ('the-demand-for-a-sign', 2, 58),
    ('the-mother-and-brothers-of-jesus', 2, 59),
    ('the-first-great-group-of-parables', 2, 60),
    ('the-stilling-of-the-storm', 2, 61),
    ('the-gerasene-demoniac', 2, 62),
    ('jairuss-daughter-and-the-woman-who-touched-his-garment', 2, 63),
    ('two-blind-men-and-a-mute-demoniac', 2, 64),
    ('the-last-visit-to-nazareth', 2, 65),
    ('the-third-tour-of-galilee-and-the-sending-of-the-twelve', 2, 66),
    ('herods-fears-and-the-death-of-john-the-baptist', 2, 67),
    ('the-feeding-of-the-five-thousand', 3, 68),
    ('jesus-refuses-to-be-made-king', 3, 69),
    ('jesus-walks-on-the-water', 3, 70),
    ('the-reception-at-gennesaret', 3, 71),
    ('the-crisis-at-capernaum-and-the-bread-of-life', 3, 72),
    ('the-dispute-over-handwashing', 3, 73),
    ('the-syrophoenician-womans-daughter', 3, 74),
    ('the-deaf-man-healed-and-the-four-thousand-fed', 3, 75),
    ('the-attack-at-magadan', 3, 76),
    ('the-blind-man-of-bethsaida', 3, 77),
    ('peters-confession-near-caesarea-philippi', 3, 78),
    ('jesus-first-foretells-his-death-and-resurrection', 3, 79),
    ('the-coming-of-the-son-of-man-foretold', 3, 80),
    ('the-transfiguration', 3, 81),
    ('the-question-about-elijah', 3, 82),
    ('the-demon-possessed-boy', 3, 83),
    ('death-and-resurrection-foretold-again-in-galilee', 3, 84),
    ('the-temple-tax', 3, 85),
    ('the-dispute-over-who-is-greatest', 3, 86),
    ('johns-mistaken-zeal-rebuked', 3, 87),
    ('forgiveness-and-the-unmerciful-servant', 3, 88),
    ('the-cost-of-following-jesus', 3, 89),
    ('the-unbelief-of-the-brothers-of-jesus', 3, 90),
    ('the-private-journey-to-jerusalem-through-samaria', 3, 91),
    ('jesus-at-the-feast-of-tabernacles', 4, 92),
    ('the-woman-caught-in-adultery', 4, 93),
    ('the-light-of-the-world', 4, 94),
    ('the-attempt-to-stone-jesus-in-the-temple', 4, 95),
    ('the-man-born-blind', 4, 96),
    ('the-good-shepherd', 4, 97),
    ('the-mission-of-the-seventy', 4, 98),
    ('the-lawyer-and-the-good-samaritan', 4, 99),
    ('jesus-with-martha-and-mary', 4, 100),
    ('teaching-on-prayer', 4, 101),
    ('the-beelzebul-charge-repeated', 4, 102),
    ('woes-at-a-pharisees-table', 4, 103),
    ('teaching-on-hypocrisy-greed-and-watchfulness', 4, 104),
    ('the-call-to-repent-and-the-barren-fig-tree', 4, 105),
    ('the-crippled-woman-healed-on-the-sabbath', 4, 106),
    ('the-feast-of-dedication', 4, 107),
    ('the-withdrawal-beyond-the-jordan', 4, 108),
    ('teaching-in-perea-and-the-warning-about-herod', 4, 109),
    ('dinner-with-a-leading-pharisee', 4, 110),
    ('counting-the-cost-of-discipleship', 4, 111),
    ('the-lost-sheep-lost-coin-and-lost-son', 4, 112),
    ('three-parables-on-stewardship', 4, 113),
    ('the-raising-of-lazarus', 4, 114),
    ('the-aftermath-of-the-raising-of-lazarus', 4, 115),
    ('the-last-journey-to-jerusalem', 4, 116),
    ('two-parables-on-prayer', 4, 117),
    ('teaching-on-divorce', 4, 118),
    ('jesus-and-the-little-children', 4, 119),
    ('the-rich-young-ruler', 4, 120),
    ('the-ambition-of-james-and-john', 4, 121),
    ('blind-bartimaeus-healed', 4, 122),
    ('zacchaeus-and-the-parable-of-the-pounds', 4, 123),
    ('the-arrival-at-bethany', 5, 124),
    ('the-triumphal-entry', 5, 125),
    ('the-fig-tree-cursed-and-the-temple-cleansed-again', 5, 126),
    ('the-greeks-seek-jesus', 5, 127),
    ('the-fig-tree-found-withered', 5, 128),
    ('the-authority-of-jesus-challenged', 5, 129),
    ('paying-tribute-to-caesar', 5, 130),
    ('the-sadducees-question-about-the-resurrection', 5, 131),
    ('the-great-commandment', 5, 132),
    ('the-question-about-davids-son', 5, 133),
    ('woes-on-the-scribes-and-pharisees', 5, 134),
    ('the-widows-offering', 5, 135),
    ('the-olivet-discourse', 6, 136),
    ('jesus-foretells-his-crucifixion', 6, 137),
    ('the-anointing-at-bethany', 6, 138),
    ('judas-agrees-to-betray-jesus', 6, 139),
    ('preparation-for-the-passover', 6, 140),
    ('the-last-passover-meal', 6, 141),
    ('jesus-washes-the-disciples-feet', 6, 142),
    ('the-betrayer-identified', 6, 143),
    ('peters-denial-foretold', 6, 144),
    ('the-institution-of-the-lords-supper', 6, 145),
    ('the-farewell-discourse-in-the-upper-room', 6, 146),
    ('the-discourse-on-the-way-to-gethsemane', 6, 147),
    ('the-high-priestly-prayer', 6, 148),
    ('the-agony-in-gethsemane', 6, 149),
    ('the-betrayal-and-arrest', 7, 150),
    ('the-examination-before-annas', 7, 151),
    ('the-trial-before-caiaphas', 7, 152),
    ('peter-denies-jesus-three-times', 7, 153),
    ('the-sanhedrin-condemns-jesus-at-dawn', 7, 154),
    ('the-remorse-and-death-of-judas', 7, 155),
    ('the-first-appearance-before-pilate', 7, 156),
    ('jesus-before-herod-antipas', 7, 157),
    ('the-second-appearance-before-pilate', 7, 158),
    ('the-soldiers-mock-jesus', 7, 159),
    ('the-way-to-the-cross', 7, 160),
    ('the-first-three-hours-on-the-cross', 7, 161),
    ('the-darkness-and-death-of-jesus', 7, 162),
    ('the-signs-at-the-death-of-jesus', 7, 163),
    ('the-burial-of-jesus', 7, 164),
    ('the-watch-at-the-tomb', 7, 165),
    ('the-women-set-out-for-the-tomb', 8, 166),
    ('the-earthquake-and-the-stone-rolled-away', 8, 167),
    ('the-empty-tomb-announced-by-angels', 8, 168),
    ('peter-and-john-visit-the-tomb', 8, 169),
    ('jesus-appears-to-mary-magdalene', 8, 170),
    ('jesus-appears-to-the-other-women', 8, 171),
    ('the-guards-report-to-the-jewish-rulers', 8, 172),
    ('the-road-to-emmaus', 8, 173),
    ('the-report-of-the-two-disciples', 8, 174),
    ('jesus-appears-to-the-disciples-without-thomas', 8, 175),
    ('jesus-appears-to-thomas', 8, 176),
    ('jesus-appears-by-the-sea-of-galilee', 8, 177),
    ('the-appearance-to-five-hundred-and-the-great-commission', 8, 178),
    ('jesus-appears-to-james', 8, 179),
    ('the-final-commission', 8, 180),
    ('the-ascension-event', 8, 181),
    ('pentecost', 8, 182),
    ('the-return-of-jesus', 8, 183);

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT logos.id, head.id, 'root',
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM arbor_edges WHERE source_id = logos.id)
FROM evidence AS logos, evidence AS head
WHERE logos.slug = 'the-logos' AND head.slug = 'the-pre-incarnation';

WITH card AS (
  SELECT evidence.id, arbor_event_lane.lane, arbor_event_lane.position
  FROM arbor_event_lane
  JOIN evidence ON evidence.slug = arbor_event_lane.slug
),
first_card AS (
  SELECT card.id, card.lane
  FROM card
  WHERE card.position = (SELECT MIN(other.position) FROM card AS other WHERE other.lane = card.lane)
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT head.id, first_card.id, 'leads_to', first_card.lane
FROM first_card, evidence AS head
WHERE head.slug = 'the-pre-incarnation';

WITH card AS (
  SELECT evidence.id, arbor_event_lane.lane, arbor_event_lane.position
  FROM arbor_event_lane
  JOIN evidence ON evidence.slug = arbor_event_lane.slug
),
chain AS (
  SELECT id, LEAD(id) OVER (PARTITION BY lane ORDER BY position) AS next_id
  FROM card
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT id, next_id, 'leads_to', 0
FROM chain
WHERE next_id IS NOT NULL;

DROP TABLE arbor_event_lane;
