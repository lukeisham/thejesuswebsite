-- Migration 113: File each parable with no picture as an aphorism.
--
-- Need: the Parables category, list and timeline box hold only the parables
-- that have a picture.
--
-- Fix: move each parable with no image to 'aphorisms', and its list row to the
-- Sermons & Sayings list. Move its dot under the Parables box to the event rows
-- above the spine, and pack the other parable dots into three rows, so that the
-- box can be lower (--timeline-parables-height) and narrower (PARABLES_PERIODS
-- in timeline-render.js).
--
-- A dot that was moved by hand holds another offset and is left alone. A second
-- run changes nothing.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/113_file_unpictured_parables_as_aphorisms.sql

.bail on

BEGIN;

-- The records are named, because a new database holds no pictures, so there
-- "no picture" alone would match every parable.
CREATE TEMP TABLE unpictured AS
WITH named(slug) AS (
    VALUES
    ('parable-the-sick-need-a-doctor'),
    ('parable-wedding-guests-and-the-bridegroom'),
    ('parable-new-patch-on-an-old-coat'),
    ('parable-new-wine-in-old-wineskins'),
    ('parable-divided-kingdom-and-house'),
    ('parable-binding-the-strong-man'),
    ('parable-lamp-on-a-stand'),
    ('parable-salt-that-loses-its-taste'),
    ('parable-the-measure-you-give'),
    ('parable-yeast-of-the-pharisees'),
    ('parable-camel-and-the-eye-of-a-needle'),
    ('parable-budding-fig-tree'),
    ('parable-settle-before-you-reach-court'),
    ('parable-the-eye-is-the-lamp-of-the-body'),
    ('parable-two-masters'),
    ('parable-birds-and-lilies'),
    ('parable-speck-and-log'),
    ('parable-a-child-asks-for-bread-or-fish'),
    ('parable-narrow-gate-or-door'),
    ('parable-tree-and-its-fruit'),
    ('parable-large-harvest-few-workers'),
    ('parable-children-in-the-marketplace'),
    ('parable-return-of-the-unclean-spirit'),
    ('parable-blind-leading-the-blind'),
    ('parable-hen-and-her-chicks'),
    ('parable-vultures-and-the-body'),
    ('parable-inside-of-the-cup'),
    ('parable-thief-in-the-night'),
    ('parable-what-goes-in-and-what-comes-out'),
    ('parable-childrens-bread-and-the-dogs'),
    ('parable-city-on-a-hill'),
    ('parable-pearls-before-pigs'),
    ('parable-wolves-in-sheeps-clothing'),
    ('parable-householder-with-new-and-old-treasures'),
    ('parable-plant-that-is-pulled-up'),
    ('parable-gnat-and-camel'),
    ('parable-whitewashed-tombs'),
    ('parable-sheep-and-goats'),
    ('parable-doorkeeper-who-keeps-watch'),
    ('parable-physician-heal-yourself'),
    ('parable-hand-on-the-plough'),
    ('parable-friend-at-midnight'),
    ('parable-watchful-servants'),
    ('parable-reading-the-weather'),
    ('parable-building-a-tower'),
    ('parable-king-going-to-war'),
    ('parable-unworthy-servants'),
    ('parable-persistent-widow'),
    ('parable-green-wood-and-dry'),
    ('parable-the-wind-blows-where-it-wishes'),
    ('parable-fields-ready-for-harvest'),
    ('parable-son-who-copies-his-father'),
    ('parable-slave-and-son-in-the-house'),
    ('parable-walking-in-daylight'),
    ('parable-grain-of-wheat'),
    ('parable-bathed-person-needs-only-feet-washed'),
    ('parable-vine-and-branches'),
    ('parable-woman-in-labour')
)
SELECT e.id
FROM evidence e
JOIN named ON named.slug = e.slug
WHERE e.gospel_category = 'parables'
  AND COALESCE(e.image, '') = '';

WITH listed AS (
    SELECT r.id, ROW_NUMBER() OVER (ORDER BY r.sort_order, r.id) AS place
    FROM resources r
    WHERE r.list_key = 'parables'
      AND r.evidence_id IN (SELECT id FROM unpictured)
)
UPDATE resources
SET list_key = 'sermons-and-sayings',
    sort_order = (SELECT COALESCE(MAX(sort_order), -1) FROM resources WHERE list_key = 'sermons-and-sayings') + listed.place
FROM listed
WHERE resources.id = listed.id;

UPDATE evidence
SET gospel_category = 'aphorisms'
WHERE id IN (SELECT id FROM unpictured);

DROP TABLE unpictured;

WITH moved(slug, category, old_x, old_y, x, y) AS (
    VALUES
    ('parable-the-sick-need-a-doctor', 'aphorisms', -0.12, -0.23469, 0.28, -0.1071),
    ('parable-wedding-guests-and-the-bridegroom', 'aphorisms', -0.12, -0.20408, -0.42, -0.1071),
    ('parable-new-patch-on-an-old-coat', 'aphorisms', -0.12, -0.17347, 0.42, -0.1071),
    ('parable-new-wine-in-old-wineskins', 'aphorisms', -0.12, -0.14286, -0.56, -0.1071),
    ('parable-divided-kingdom-and-house', 'aphorisms', -0.24, -0.20408, -0.28, -0.1071),
    ('parable-binding-the-strong-man', 'aphorisms', -0.24, -0.17347, 0.28, -0.1071),
    ('parable-lamp-on-a-stand', 'aphorisms', -0.24, -0.20408, -0.56, -0.0429),
    ('parable-salt-that-loses-its-taste', 'aphorisms', -0.24, -0.26531, 0.56, -0.0429),
    ('parable-the-measure-you-give', 'aphorisms', 0, -0.20408, -0.7, -0.0429),
    ('parable-yeast-of-the-pharisees', 'aphorisms', -0.12, -0.14286, -0.56, -0.0429),
    ('parable-camel-and-the-eye-of-a-needle', 'aphorisms', 0, -0.20408, -0.56, -0.0429),
    ('parable-budding-fig-tree', 'aphorisms', -0.36, -0.23469, 0.14, -0.0429),
    ('parable-settle-before-you-reach-court', 'aphorisms', -0.24, -0.17347, 0.7, -0.0429),
    ('parable-the-eye-is-the-lamp-of-the-body', 'aphorisms', -0.24, -0.14286, -0.28, -0.075),
    ('parable-two-masters', 'aphorisms', 0, -0.26531, 0.28, -0.075),
    ('parable-birds-and-lilies', 'aphorisms', 0, -0.23469, -0.42, -0.075),
    ('parable-speck-and-log', 'aphorisms', 0, -0.17347, 0.42, -0.075),
    ('parable-a-child-asks-for-bread-or-fish', 'aphorisms', 0.24, -0.26531, -0.56, -0.075),
    ('parable-narrow-gate-or-door', 'aphorisms', 0.24, -0.23469, 0.56, -0.075),
    ('parable-tree-and-its-fruit', 'aphorisms', 0.24, -0.17347, -0.7, -0.075),
    ('parable-large-harvest-few-workers', 'aphorisms', 0.12, -0.26531, 0.56, -0.1071),
    ('parable-children-in-the-marketplace', 'aphorisms', -0.24, -0.26531, -0.42, -0.1071),
    ('parable-return-of-the-unclean-spirit', 'aphorisms', -0.24, -0.14286, 0.42, -0.1071),
    ('parable-blind-leading-the-blind', 'aphorisms', -0.12, -0.20408, 0.56, -0.0429),
    ('parable-hen-and-her-chicks', 'aphorisms', -0.36, -0.20408, -0.28, -0.0429),
    ('parable-vultures-and-the-body', 'aphorisms', -0.36, -0.17347, 0.28, -0.0429),
    ('parable-inside-of-the-cup', 'aphorisms', -0.36, -0.14286, -0.42, -0.0429),
    ('parable-thief-in-the-night', 'aphorisms', -0.12, -0.26531, 0.42, -0.0429),
    ('parable-what-goes-in-and-what-comes-out', 'aphorisms', -0.12, -0.26531, -0.7, -0.0429),
    ('parable-childrens-bread-and-the-dogs', 'aphorisms', -0.12, -0.17347, 0.7, -0.0429),
    ('parable-city-on-a-hill', 'aphorisms', -0.24, -0.23469, 0.7, -0.075),
    ('parable-pearls-before-pigs', 'aphorisms', 0, -0.14286, 0.0, -0.1071),
    ('parable-wolves-in-sheeps-clothing', 'aphorisms', 0.24, -0.20408, -0.14, -0.1071),
    ('parable-householder-with-new-and-old-treasures', 'aphorisms', 0.24, -0.17347, -0.56, -0.1071),
    ('parable-plant-that-is-pulled-up', 'aphorisms', -0.12, -0.23469, 0.0, -0.075),
    ('parable-gnat-and-camel', 'aphorisms', 0.12, -0.23469, -0.56, -0.0429),
    ('parable-whitewashed-tombs', 'aphorisms', 0.12, -0.20408, 0.56, -0.0429),
    ('parable-sheep-and-goats', 'aphorisms', 0.12, -0.14286, -0.7, -0.0429),
    ('parable-doorkeeper-who-keeps-watch', 'aphorisms', 0.36, -0.26531, 0.7, -0.0429),
    ('parable-physician-heal-yourself', 'aphorisms', -0.12, -0.26531, -0.7, -0.1071),
    ('parable-hand-on-the-plough', 'aphorisms', -0.12, -0.26531, -0.56, -0.0429),
    ('parable-friend-at-midnight', 'aphorisms', -0.12, -0.20408, 0.56, -0.0429),
    ('parable-watchful-servants', 'aphorisms', -0.12, -0.14286, -0.7, -0.0429),
    ('parable-reading-the-weather', 'aphorisms', 0.12, -0.26531, 0.7, -0.0429),
    ('parable-building-a-tower', 'aphorisms', -0.12, -0.20408, -0.28, -0.0429),
    ('parable-king-going-to-war', 'aphorisms', -0.12, -0.17347, 0.28, -0.0429),
    ('parable-unworthy-servants', 'aphorisms', 0.12, -0.17347, -0.42, -0.0429),
    ('parable-persistent-widow', 'aphorisms', 0, -0.26531, 0.56, -0.0429),
    ('parable-green-wood-and-dry', 'aphorisms', 0, -0.26531, -0.56, -0.0429),
    ('parable-the-wind-blows-where-it-wishes', 'aphorisms', 0, -0.26531, 0.28, -0.0429),
    ('parable-fields-ready-for-harvest', 'aphorisms', -0.12, -0.26531, 0.42, -0.0429),
    ('parable-son-who-copies-his-father', 'aphorisms', 0, -0.23469, -0.42, -0.0429),
    ('parable-slave-and-son-in-the-house', 'aphorisms', 0, -0.20408, 0.42, -0.0429),
    ('parable-walking-in-daylight', 'aphorisms', 0, -0.17347, -0.56, -0.0429),
    ('parable-grain-of-wheat', 'aphorisms', 0, -0.26531, 0.14, -0.0429),
    ('parable-bathed-person-needs-only-feet-washed', 'aphorisms', 0, -0.26531, 0.0, -0.0429),
    ('parable-vine-and-branches', 'aphorisms', 0, -0.23469, -0.14, -0.0429),
    ('parable-woman-in-labour', 'aphorisms', 0, -0.20408, 0.14, -0.0429),
    ('parable-the-sower', 'parables', 0, -0.26531, -0.12, -0.26531),
    ('parable-mustard-seed', 'parables', 0, -0.17347, -0.12, -0.23469),
    ('parable-wicked-tenants', 'parables', -0.36, -0.26531, -0.12, -0.26531),
    ('parable-wise-and-foolish-builders', 'parables', 0.24, -0.14286, 0.0, -0.26531),
    ('parable-yeast-in-the-flour', 'parables', 0, -0.14286, -0.12, -0.20408),
    ('parable-lost-sheep', 'parables', 0.12, -0.26531, 0.0, -0.26531),
    ('parable-talents-or-minas', 'parables', -0.12, -0.17347, 0.0, -0.26531),
    ('parable-wheat-and-weeds', 'parables', 0, -0.20408, 0.0, -0.26531),
    ('parable-hidden-treasure', 'parables', 0.24, -0.26531, 0.0, -0.23469),
    ('parable-pearl-of-great-price', 'parables', 0.24, -0.23469, 0.0, -0.20408),
    ('parable-the-net', 'parables', 0.24, -0.20408, 0.12, -0.26531),
    ('parable-unforgiving-servant', 'parables', 0.12, -0.23469, 0.0, -0.23469),
    ('parable-workers-in-the-vineyard', 'parables', 0, -0.17347, 0.0, -0.26531),
    ('parable-two-sons', 'parables', -0.12, -0.14286, 0.0, -0.23469),
    ('parable-wedding-garment', 'parables', 0.12, -0.26531, 0.0, -0.20408),
    ('parable-ten-virgins', 'parables', 0.12, -0.17347, 0.12, -0.26531),
    ('parable-seed-that-grows-secretly', 'parables', 0, -0.23469, 0.12, -0.23469),
    ('parable-two-debtors', 'parables', -0.24, -0.23469, 0.12, -0.20408),
    ('parable-good-samaritan', 'parables', -0.12, -0.23469, 0.0, -0.26531),
    ('parable-rich-fool', 'parables', -0.12, -0.17347, 0.0, -0.23469),
    ('parable-barren-fig-tree', 'parables', 0.12, -0.23469, 0.0, -0.20408),
    ('parable-places-at-a-feast', 'parables', -0.12, -0.23469, -0.06, -0.26531),
    ('parable-lost-coin', 'parables', -0.12, -0.14286, -0.06, -0.23469),
    ('parable-prodigal-son', 'parables', 0.12, -0.26531, -0.06, -0.20408),
    ('parable-dishonest-manager', 'parables', 0.12, -0.23469, 0.06, -0.26531),
    ('parable-rich-man-and-lazarus', 'parables', 0.12, -0.20408, 0.06, -0.23469),
    ('parable-good-shepherd-and-the-gate', 'parables', 0, -0.14286, 0.0, -0.26531)
)
UPDATE evidence
SET timeline_offset_x = moved.x,
    timeline_offset_y = moved.y
FROM moved
WHERE evidence.slug = moved.slug
  AND evidence.gospel_category = moved.category
  AND evidence.timeline_offset_x = moved.old_x
  AND evidence.timeline_offset_y = moved.old_y;

COMMIT;
