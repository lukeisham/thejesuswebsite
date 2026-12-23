-- Migration 093: File each parable in the timeline period in which it is told.
--
-- Need: migration 092 gave each parable the right era, but it spread the dots
-- over a few periods of that era to fit the Parables box. The Sermon on the Mount
-- parables, for example, sat in the period of the miracles by the sea.
--
-- Fix: take the period from the Gospel setting of the first passage. The box now
-- reaches from the calling of the Twelve to the crucifixion
-- (PARABLES_PERIODS in timeline-render.js), so every period here is under it.
-- Each period's dots are packed in columns of five, in the order they are told.
-- The eras do not change, and a dot that is already in place is not listed.
--
-- A record that no longer holds the period and offsets of migration 092 was
-- moved by hand and is left alone, so a second run changes nothing.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/093_file_parables_by_period.sql

.bail on

BEGIN;

WITH moved(slug, old_period, old_x, old_y, period, x, y) AS (
    VALUES
    ('parable-physician-heal-yourself', 'GalileeTransfiguration', 0.24, -0.04082, 'GalileeCallingTwelve', -0.12, -0.16327),
    ('parable-the-sick-need-a-doctor', 'GalileeMiraclesSea', 0.24, -0.16327, 'GalileeCallingTwelve', -0.12, -0.13265),
    ('parable-wedding-guests-and-the-bridegroom', 'GalileeMiraclesSea', 0.24, -0.13265, 'GalileeCallingTwelve', -0.12, -0.10204),
    ('parable-new-patch-on-an-old-coat', 'GalileeMiraclesSea', 0.24, -0.10204, 'GalileeCallingTwelve', -0.12, -0.07143),
    ('parable-new-wine-in-old-wineskins', 'GalileeMiraclesSea', 0.24, -0.07143, 'GalileeCallingTwelve', -0.12, -0.04082),
    ('parable-large-harvest-few-workers', 'GalileeMiraclesSea', 0.24, -0.04082, 'GalileeCallingTwelve', 0.12, -0.16327),
    ('parable-salt-that-loses-its-taste', 'GalileeMiraclesSea', -0.48, -0.16327, 'GalileeSermonMount', -0.24, -0.16327),
    ('parable-city-on-a-hill', 'GalileeMiraclesSea', -0.48, -0.13265, 'GalileeSermonMount', -0.24, -0.13265),
    ('parable-lamp-on-a-stand', 'GalileeMiraclesSea', -0.48, -0.10204, 'GalileeSermonMount', -0.24, -0.10204),
    ('parable-settle-before-you-reach-court', 'GalileeMiraclesSea', -0.48, -0.07143, 'GalileeSermonMount', -0.24, -0.07143),
    ('parable-the-eye-is-the-lamp-of-the-body', 'GalileeMiraclesSea', -0.48, -0.04082, 'GalileeSermonMount', -0.24, -0.04082),
    ('parable-two-masters', 'GalileeMiraclesSea', -0.24, -0.16327, 'GalileeSermonMount', 0.0, -0.16327),
    ('parable-birds-and-lilies', 'GalileeMiraclesSea', -0.24, -0.13265, 'GalileeSermonMount', 0.0, -0.13265),
    ('parable-the-measure-you-give', 'GalileeMiraclesSea', -0.24, -0.10204, 'GalileeSermonMount', 0.0, -0.10204),
    ('parable-speck-and-log', 'GalileeMiraclesSea', -0.24, -0.07143, 'GalileeSermonMount', 0.0, -0.07143),
    ('parable-pearls-before-pigs', 'GalileeMiraclesSea', -0.24, -0.04082, 'GalileeSermonMount', 0.0, -0.04082),
    ('parable-a-child-asks-for-bread-or-fish', 'GalileeMiraclesSea', 0.0, -0.16327, 'GalileeSermonMount', 0.24, -0.16327),
    ('parable-narrow-gate-or-door', 'GalileeMiraclesSea', 0.0, -0.13265, 'GalileeSermonMount', 0.24, -0.13265),
    ('parable-wolves-in-sheeps-clothing', 'GalileeMiraclesSea', 0.0, -0.10204, 'GalileeSermonMount', 0.24, -0.10204),
    ('parable-tree-and-its-fruit', 'GalileeMiraclesSea', 0.0, -0.07143, 'GalileeSermonMount', 0.24, -0.07143),
    ('parable-wise-and-foolish-builders', 'GalileeMiraclesSea', 0.0, -0.04082, 'GalileeSermonMount', 0.24, -0.04082),
    ('parable-children-in-the-marketplace', 'GalileeMiraclesSea', 0.48, -0.16327, 'GalileeMiraclesSea', -0.24, -0.16327),
    ('parable-two-debtors', 'GalileeTransfiguration', 0.48, -0.16327, 'GalileeMiraclesSea', -0.24, -0.13265),
    ('parable-divided-kingdom-and-house', 'GalileeTransfiguration', -0.48, -0.16327, 'GalileeMiraclesSea', -0.24, -0.10204),
    ('parable-binding-the-strong-man', 'GalileeTransfiguration', -0.48, -0.13265, 'GalileeMiraclesSea', -0.24, -0.07143),
    ('parable-return-of-the-unclean-spirit', 'GalileeTransfiguration', -0.48, -0.10204, 'GalileeMiraclesSea', -0.24, -0.04082),
    ('parable-the-sower', 'GalileeTransfiguration', -0.48, -0.07143, 'GalileeMiraclesSea', 0.0, -0.16327),
    ('parable-seed-that-grows-secretly', 'GalileeTransfiguration', 0.24, -0.07143, 'GalileeMiraclesSea', 0.0, -0.13265),
    ('parable-wheat-and-weeds', 'GalileeTransfiguration', -0.48, -0.04082, 'GalileeMiraclesSea', 0.0, -0.10204),
    ('parable-mustard-seed', 'GalileeTransfiguration', -0.24, -0.16327, 'GalileeMiraclesSea', 0.0, -0.07143),
    ('parable-yeast-in-the-flour', 'GalileeTransfiguration', -0.24, -0.13265, 'GalileeMiraclesSea', 0.0, -0.04082),
    ('parable-hidden-treasure', 'GalileeTransfiguration', -0.24, -0.10204, 'GalileeMiraclesSea', 0.24, -0.16327),
    ('parable-pearl-of-great-price', 'GalileeTransfiguration', -0.24, -0.07143, 'GalileeMiraclesSea', 0.24, -0.13265),
    ('parable-the-net', 'GalileeTransfiguration', -0.24, -0.04082, 'GalileeMiraclesSea', 0.24, -0.10204),
    ('parable-householder-with-new-and-old-treasures', 'GalileeTransfiguration', 0.0, -0.16327, 'GalileeMiraclesSea', 0.24, -0.07143),
    ('parable-what-goes-in-and-what-comes-out', 'GalileeTransfiguration', 0.0, -0.13265, 'GalileeTransfiguration', -0.12, -0.16327),
    ('parable-plant-that-is-pulled-up', 'GalileeTransfiguration', 0.0, -0.10204, 'GalileeTransfiguration', -0.12, -0.13265),
    ('parable-blind-leading-the-blind', 'GalileeTransfiguration', 0.0, -0.07143, 'GalileeTransfiguration', -0.12, -0.10204),
    ('parable-childrens-bread-and-the-dogs', 'GalileeTransfiguration', 0.0, -0.04082, 'GalileeTransfiguration', -0.12, -0.07143),
    ('parable-yeast-of-the-pharisees', 'GalileeTransfiguration', 0.24, -0.16327, 'GalileeTransfiguration', -0.12, -0.04082),
    ('parable-lost-sheep', 'GalileeTransfiguration', 0.24, -0.13265, 'GalileeTransfiguration', 0.12, -0.16327),
    ('parable-unforgiving-servant', 'GalileeTransfiguration', 0.24, -0.10204, 'GalileeTransfiguration', 0.12, -0.13265),
    ('parable-fields-ready-for-harvest', 'JudeanFinalJourney', 0.0, -0.16327, 'JudeanOutsideJudea', -0.12, -0.16327),
    ('parable-places-at-a-feast', 'JudeanMissionSeventy', 0.0, -0.04082, 'JudeanOutsideJudea', -0.12, -0.13265),
    ('parable-building-a-tower', 'JudeanTeachingTemple', 0.0, -0.16327, 'JudeanOutsideJudea', -0.12, -0.10204),
    ('parable-king-going-to-war', 'JudeanTeachingTemple', 0.0, -0.13265, 'JudeanOutsideJudea', -0.12, -0.07143),
    ('parable-lost-coin', 'JudeanTeachingTemple', 0.0, -0.10204, 'JudeanOutsideJudea', -0.12, -0.04082),
    ('parable-prodigal-son', 'JudeanTeachingTemple', 0.0, -0.07143, 'JudeanOutsideJudea', 0.12, -0.16327),
    ('parable-dishonest-manager', 'JudeanTeachingTemple', 0.0, -0.04082, 'JudeanOutsideJudea', 0.12, -0.13265),
    ('parable-rich-man-and-lazarus', 'JudeanRaisingLazarus', 0.0, -0.16327, 'JudeanOutsideJudea', 0.12, -0.10204),
    ('parable-unworthy-servants', 'JudeanRaisingLazarus', 0.0, -0.13265, 'JudeanOutsideJudea', 0.12, -0.07143),
    ('parable-hand-on-the-plough', 'JudeanOutsideJudea', 0.0, -0.10204, 'JudeanMissionSeventy', -0.12, -0.16327),
    ('parable-good-samaritan', 'JudeanOutsideJudea', 0.0, -0.07143, 'JudeanMissionSeventy', -0.12, -0.13265),
    ('parable-friend-at-midnight', 'JudeanOutsideJudea', 0.0, -0.04082, 'JudeanMissionSeventy', -0.12, -0.10204),
    ('parable-rich-fool', 'JudeanMissionSeventy', 0.0, -0.16327, 'JudeanMissionSeventy', -0.12, -0.07143),
    ('parable-watchful-servants', 'JudeanMissionSeventy', 0.0, -0.13265, 'JudeanMissionSeventy', -0.12, -0.04082),
    ('parable-reading-the-weather', 'JudeanMissionSeventy', 0.0, -0.10204, 'JudeanMissionSeventy', 0.12, -0.16327),
    ('parable-barren-fig-tree', 'JudeanMissionSeventy', 0.0, -0.07143, 'JudeanMissionSeventy', 0.12, -0.13265),
    ('parable-the-wind-blows-where-it-wishes', 'JudeanRaisingLazarus', 0.0, -0.04082, 'JudeanTeachingTemple', 0.0, -0.16327),
    ('parable-son-who-copies-his-father', 'JudeanFinalJourney', 0.0, -0.13265, 'JudeanTeachingTemple', 0.0, -0.13265),
    ('parable-slave-and-son-in-the-house', 'JudeanFinalJourney', 0.0, -0.10204, 'JudeanTeachingTemple', 0.0, -0.10204),
    ('parable-walking-in-daylight', 'JudeanFinalJourney', 0.0, -0.07143, 'JudeanTeachingTemple', 0.0, -0.07143),
    ('parable-good-shepherd-and-the-gate', 'JudeanFinalJourney', 0.0, -0.04082, 'JudeanTeachingTemple', 0.0, -0.04082),
    ('parable-persistent-widow', 'JudeanRaisingLazarus', 0.0, -0.10204, 'JudeanFinalJourney', 0.0, -0.16327),
    ('parable-pharisee-and-tax-collector', 'JudeanRaisingLazarus', 0.0, -0.07143, 'JudeanFinalJourney', 0.0, -0.13265),
    ('parable-camel-and-the-eye-of-a-needle', 'JudeanOutsideJudea', 0.0, -0.16327, 'JudeanFinalJourney', 0.0, -0.10204),
    ('parable-workers-in-the-vineyard', 'JudeanOutsideJudea', 0.0, -0.13265, 'JudeanFinalJourney', 0.0, -0.07143),
    ('parable-bathed-person-needs-only-feet-washed', 'PassionTuesdayTeaching', 0.36, -0.10204, 'PassionMaundyLastSupper', 0.0, -0.16327),
    ('parable-vine-and-branches', 'PassionTuesdayTeaching', 0.36, -0.07143, 'PassionMaundyLastSupper', 0.0, -0.13265),
    ('parable-woman-in-labour', 'PassionTuesdayTeaching', 0.36, -0.04082, 'PassionMaundyLastSupper', 0.0, -0.10204),
    ('parable-green-wood-and-dry', 'PassionTuesdayTeaching', 0.36, -0.13265, 'PassionFridayCrucifixionBegins', 0.0, -0.16327)
)
UPDATE evidence
SET timeline_period = moved.period,
    timeline_offset_x = moved.x,
    timeline_offset_y = moved.y
FROM moved
WHERE evidence.slug = moved.slug
  AND evidence.timeline_period = moved.old_period
  AND evidence.timeline_offset_x = moved.old_x
  AND evidence.timeline_offset_y = moved.old_y;

COMMIT;
