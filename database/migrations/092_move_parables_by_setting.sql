-- Migration 092: Move the parable dots to the era in which each parable is told.
--
-- Need: migration 089 filed all 88 parables under the Judean Ministry. Many are
-- told in Galilee or in Passion Week, and the Parables box on the timeline now
-- reaches into both.
--
-- Fix: take the era from the Gospel setting of each parable's first passage
-- (Matthew 5-18, Mark 1-9 and Luke 4-9:50 are Galilee; Matthew 21-25 and John
-- from 12:12 are Passion Week). The Judean ones are shared evenly across the five
-- Judean periods, and each period's dots are packed in columns of five.
--
-- A record that no longer holds the period and offsets of migration 089 was
-- moved by hand and is left alone, so a second run changes nothing.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/092_move_parables_by_setting.sql

.bail on

BEGIN;

WITH moved(slug, old_period, old_x, old_y, era, period, x, y) AS (
    VALUES
    ('parable-salt-that-loses-its-taste', 'JudeanOutsideJudea', -0.12, -0.04082, 'GalileeMinistry', 'GalileeMiraclesSea', -0.48, -0.16327),
    ('parable-city-on-a-hill', 'JudeanTeachingTemple', -0.36, -0.07143, 'GalileeMinistry', 'GalileeMiraclesSea', -0.48, -0.13265),
    ('parable-lamp-on-a-stand', 'JudeanOutsideJudea', -0.12, -0.10204, 'GalileeMinistry', 'GalileeMiraclesSea', -0.48, -0.10204),
    ('parable-settle-before-you-reach-court', 'JudeanOutsideJudea', 0.36, -0.16327, 'GalileeMinistry', 'GalileeMiraclesSea', -0.48, -0.07143),
    ('parable-the-eye-is-the-lamp-of-the-body', 'JudeanOutsideJudea', 0.36, -0.13265, 'GalileeMinistry', 'GalileeMiraclesSea', -0.48, -0.04082),
    ('parable-two-masters', 'JudeanOutsideJudea', 0.36, -0.10204, 'GalileeMinistry', 'GalileeMiraclesSea', -0.24, -0.16327),
    ('parable-birds-and-lilies', 'JudeanMissionSeventy', -0.36, -0.16327, 'GalileeMinistry', 'GalileeMiraclesSea', -0.24, -0.13265),
    ('parable-the-measure-you-give', 'JudeanOutsideJudea', 0.12, -0.16327, 'GalileeMinistry', 'GalileeMiraclesSea', -0.24, -0.10204),
    ('parable-speck-and-log', 'JudeanMissionSeventy', -0.36, -0.13265, 'GalileeMinistry', 'GalileeMiraclesSea', -0.24, -0.07143),
    ('parable-pearls-before-pigs', 'JudeanTeachingTemple', -0.36, -0.04082, 'GalileeMinistry', 'GalileeMiraclesSea', -0.24, -0.04082),
    ('parable-a-child-asks-for-bread-or-fish', 'JudeanMissionSeventy', -0.36, -0.10204, 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.16327),
    ('parable-narrow-gate-or-door', 'JudeanMissionSeventy', -0.36, -0.07143, 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.13265),
    ('parable-wolves-in-sheeps-clothing', 'JudeanTeachingTemple', -0.12, -0.16327, 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.10204),
    ('parable-tree-and-its-fruit', 'JudeanMissionSeventy', -0.36, -0.04082, 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.07143),
    ('parable-wise-and-foolish-builders', 'JudeanMissionSeventy', -0.12, -0.16327, 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.04082),
    ('parable-the-sick-need-a-doctor', 'JudeanOutsideJudea', -0.36, -0.16327, 'GalileeMinistry', 'GalileeMiraclesSea', 0.24, -0.16327),
    ('parable-wedding-guests-and-the-bridegroom', 'JudeanOutsideJudea', -0.36, -0.13265, 'GalileeMinistry', 'GalileeMiraclesSea', 0.24, -0.13265),
    ('parable-new-patch-on-an-old-coat', 'JudeanOutsideJudea', -0.36, -0.10204, 'GalileeMinistry', 'GalileeMiraclesSea', 0.24, -0.10204),
    ('parable-new-wine-in-old-wineskins', 'JudeanOutsideJudea', -0.36, -0.07143, 'GalileeMinistry', 'GalileeMiraclesSea', 0.24, -0.07143),
    ('parable-large-harvest-few-workers', 'JudeanMissionSeventy', -0.12, -0.13265, 'GalileeMinistry', 'GalileeMiraclesSea', 0.24, -0.04082),
    ('parable-children-in-the-marketplace', 'JudeanMissionSeventy', -0.12, -0.10204, 'GalileeMinistry', 'GalileeMiraclesSea', 0.48, -0.16327),
    ('parable-divided-kingdom-and-house', 'JudeanOutsideJudea', -0.36, -0.04082, 'GalileeMinistry', 'GalileeTransfiguration', -0.48, -0.16327),
    ('parable-binding-the-strong-man', 'JudeanOutsideJudea', -0.12, -0.16327, 'GalileeMinistry', 'GalileeTransfiguration', -0.48, -0.13265),
    ('parable-return-of-the-unclean-spirit', 'JudeanMissionSeventy', -0.12, -0.07143, 'GalileeMinistry', 'GalileeTransfiguration', -0.48, -0.10204),
    ('parable-the-sower', 'JudeanOutsideJudea', -0.12, -0.13265, 'GalileeMinistry', 'GalileeTransfiguration', -0.48, -0.07143),
    ('parable-wheat-and-weeds', 'JudeanTeachingTemple', -0.12, -0.13265, 'GalileeMinistry', 'GalileeTransfiguration', -0.48, -0.04082),
    ('parable-mustard-seed', 'JudeanOutsideJudea', -0.12, -0.07143, 'GalileeMinistry', 'GalileeTransfiguration', -0.24, -0.16327),
    ('parable-yeast-in-the-flour', 'JudeanMissionSeventy', -0.12, -0.04082, 'GalileeMinistry', 'GalileeTransfiguration', -0.24, -0.13265),
    ('parable-hidden-treasure', 'JudeanTeachingTemple', -0.12, -0.10204, 'GalileeMinistry', 'GalileeTransfiguration', -0.24, -0.10204),
    ('parable-pearl-of-great-price', 'JudeanTeachingTemple', -0.12, -0.07143, 'GalileeMinistry', 'GalileeTransfiguration', -0.24, -0.07143),
    ('parable-the-net', 'JudeanTeachingTemple', -0.12, -0.04082, 'GalileeMinistry', 'GalileeTransfiguration', -0.24, -0.04082),
    ('parable-householder-with-new-and-old-treasures', 'JudeanTeachingTemple', 0.12, -0.16327, 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.16327),
    ('parable-what-goes-in-and-what-comes-out', 'JudeanTeachingTemple', -0.36, -0.13265, 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.13265),
    ('parable-plant-that-is-pulled-up', 'JudeanTeachingTemple', 0.12, -0.13265, 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.10204),
    ('parable-blind-leading-the-blind', 'JudeanMissionSeventy', 0.12, -0.16327, 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.07143),
    ('parable-childrens-bread-and-the-dogs', 'JudeanTeachingTemple', -0.36, -0.10204, 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.04082),
    ('parable-yeast-of-the-pharisees', 'JudeanOutsideJudea', 0.12, -0.13265, 'GalileeMinistry', 'GalileeTransfiguration', 0.24, -0.16327),
    ('parable-lost-sheep', 'JudeanMissionSeventy', 0.12, -0.13265, 'GalileeMinistry', 'GalileeTransfiguration', 0.24, -0.13265),
    ('parable-unforgiving-servant', 'JudeanTeachingTemple', 0.12, -0.10204, 'GalileeMinistry', 'GalileeTransfiguration', 0.24, -0.10204),
    ('parable-seed-that-grows-secretly', 'JudeanRaisingLazarus', -0.36, -0.10204, 'GalileeMinistry', 'GalileeTransfiguration', 0.24, -0.07143),
    ('parable-physician-heal-yourself', 'JudeanRaisingLazarus', -0.36, -0.04082, 'GalileeMinistry', 'GalileeTransfiguration', 0.24, -0.04082),
    ('parable-two-debtors', 'JudeanRaisingLazarus', -0.12, -0.16327, 'GalileeMinistry', 'GalileeTransfiguration', 0.48, -0.16327),
    ('parable-camel-and-the-eye-of-a-needle', 'JudeanOutsideJudea', 0.12, -0.10204, 'JudeanMinistry', 'JudeanOutsideJudea', 0.0, -0.16327),
    ('parable-workers-in-the-vineyard', 'JudeanTeachingTemple', 0.12, -0.07143, 'JudeanMinistry', 'JudeanOutsideJudea', 0.0, -0.13265),
    ('parable-hand-on-the-plough', 'JudeanRaisingLazarus', -0.12, -0.13265, 'JudeanMinistry', 'JudeanOutsideJudea', 0.0, -0.10204),
    ('parable-good-samaritan', 'JudeanRaisingLazarus', -0.12, -0.10204, 'JudeanMinistry', 'JudeanOutsideJudea', 0.0, -0.07143),
    ('parable-friend-at-midnight', 'JudeanRaisingLazarus', -0.12, -0.07143, 'JudeanMinistry', 'JudeanOutsideJudea', 0.0, -0.04082),
    ('parable-rich-fool', 'JudeanRaisingLazarus', -0.12, -0.04082, 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.16327),
    ('parable-watchful-servants', 'JudeanRaisingLazarus', 0.12, -0.16327, 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.13265),
    ('parable-reading-the-weather', 'JudeanRaisingLazarus', 0.12, -0.13265, 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.10204),
    ('parable-barren-fig-tree', 'JudeanRaisingLazarus', 0.12, -0.10204, 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.07143),
    ('parable-places-at-a-feast', 'JudeanRaisingLazarus', 0.12, -0.07143, 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.04082),
    ('parable-building-a-tower', 'JudeanRaisingLazarus', 0.12, -0.04082, 'JudeanMinistry', 'JudeanTeachingTemple', 0.0, -0.16327),
    ('parable-king-going-to-war', 'JudeanRaisingLazarus', 0.36, -0.16327, 'JudeanMinistry', 'JudeanTeachingTemple', 0.0, -0.13265),
    ('parable-lost-coin', 'JudeanRaisingLazarus', 0.36, -0.13265, 'JudeanMinistry', 'JudeanTeachingTemple', 0.0, -0.10204),
    ('parable-prodigal-son', 'JudeanFinalJourney', -0.36, -0.16327, 'JudeanMinistry', 'JudeanTeachingTemple', 0.0, -0.07143),
    ('parable-dishonest-manager', 'JudeanFinalJourney', -0.36, -0.13265, 'JudeanMinistry', 'JudeanTeachingTemple', 0.0, -0.04082),
    ('parable-rich-man-and-lazarus', 'JudeanFinalJourney', -0.36, -0.10204, 'JudeanMinistry', 'JudeanRaisingLazarus', 0.0, -0.16327),
    ('parable-unworthy-servants', 'JudeanFinalJourney', -0.36, -0.07143, 'JudeanMinistry', 'JudeanRaisingLazarus', 0.0, -0.13265),
    ('parable-persistent-widow', 'JudeanFinalJourney', -0.36, -0.04082, 'JudeanMinistry', 'JudeanRaisingLazarus', 0.0, -0.10204),
    ('parable-pharisee-and-tax-collector', 'JudeanFinalJourney', -0.12, -0.16327, 'JudeanMinistry', 'JudeanRaisingLazarus', 0.0, -0.07143),
    ('parable-the-wind-blows-where-it-wishes', 'JudeanFinalJourney', -0.12, -0.10204, 'JudeanMinistry', 'JudeanRaisingLazarus', 0.0, -0.04082),
    ('parable-fields-ready-for-harvest', 'JudeanFinalJourney', -0.12, -0.07143, 'JudeanMinistry', 'JudeanFinalJourney', 0.0, -0.16327),
    ('parable-son-who-copies-his-father', 'JudeanFinalJourney', -0.12, -0.04082, 'JudeanMinistry', 'JudeanFinalJourney', 0.0, -0.13265),
    ('parable-slave-and-son-in-the-house', 'JudeanFinalJourney', 0.12, -0.16327, 'JudeanMinistry', 'JudeanFinalJourney', 0.0, -0.10204),
    ('parable-walking-in-daylight', 'JudeanFinalJourney', 0.12, -0.13265, 'JudeanMinistry', 'JudeanFinalJourney', 0.0, -0.07143),
    ('parable-good-shepherd-and-the-gate', 'JudeanFinalJourney', 0.12, -0.10204, 'JudeanMinistry', 'JudeanFinalJourney', 0.0, -0.04082),
    ('parable-wicked-tenants', 'JudeanOutsideJudea', 0.12, -0.07143, 'PassionWeek', 'PassionTuesdayTeaching', -0.36, -0.16327),
    ('parable-budding-fig-tree', 'JudeanOutsideJudea', 0.12, -0.04082, 'PassionWeek', 'PassionTuesdayTeaching', -0.36, -0.13265),
    ('parable-hen-and-her-chicks', 'JudeanMissionSeventy', 0.12, -0.10204, 'PassionWeek', 'PassionTuesdayTeaching', -0.36, -0.10204),
    ('parable-vultures-and-the-body', 'JudeanMissionSeventy', 0.12, -0.07143, 'PassionWeek', 'PassionTuesdayTeaching', -0.36, -0.07143),
    ('parable-inside-of-the-cup', 'JudeanMissionSeventy', 0.12, -0.04082, 'PassionWeek', 'PassionTuesdayTeaching', -0.36, -0.04082),
    ('parable-thief-in-the-night', 'JudeanMissionSeventy', 0.36, -0.16327, 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.16327),
    ('parable-faithful-and-wicked-servant', 'JudeanMissionSeventy', 0.36, -0.13265, 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.13265),
    ('parable-great-banquet', 'JudeanMissionSeventy', 0.36, -0.10204, 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.10204),
    ('parable-talents-or-minas', 'JudeanTeachingTemple', -0.36, -0.16327, 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.07143),
    ('parable-two-sons', 'JudeanTeachingTemple', 0.12, -0.04082, 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.04082),
    ('parable-wedding-garment', 'JudeanTeachingTemple', 0.36, -0.16327, 'PassionWeek', 'PassionTuesdayTeaching', 0.12, -0.16327),
    ('parable-gnat-and-camel', 'JudeanTeachingTemple', 0.36, -0.13265, 'PassionWeek', 'PassionTuesdayTeaching', 0.12, -0.13265),
    ('parable-whitewashed-tombs', 'JudeanTeachingTemple', 0.36, -0.10204, 'PassionWeek', 'PassionTuesdayTeaching', 0.12, -0.10204),
    ('parable-ten-virgins', 'JudeanRaisingLazarus', -0.36, -0.16327, 'PassionWeek', 'PassionTuesdayTeaching', 0.12, -0.07143),
    ('parable-sheep-and-goats', 'JudeanRaisingLazarus', -0.36, -0.13265, 'PassionWeek', 'PassionTuesdayTeaching', 0.12, -0.04082),
    ('parable-doorkeeper-who-keeps-watch', 'JudeanRaisingLazarus', -0.36, -0.07143, 'PassionWeek', 'PassionTuesdayTeaching', 0.36, -0.16327),
    ('parable-green-wood-and-dry', 'JudeanFinalJourney', -0.12, -0.13265, 'PassionWeek', 'PassionTuesdayTeaching', 0.36, -0.13265),
    ('parable-bathed-person-needs-only-feet-washed', 'JudeanFinalJourney', 0.12, -0.04082, 'PassionWeek', 'PassionTuesdayTeaching', 0.36, -0.10204),
    ('parable-vine-and-branches', 'JudeanFinalJourney', 0.36, -0.16327, 'PassionWeek', 'PassionTuesdayTeaching', 0.36, -0.07143),
    ('parable-woman-in-labour', 'JudeanFinalJourney', 0.36, -0.13265, 'PassionWeek', 'PassionTuesdayTeaching', 0.36, -0.04082),
    ('parable-grain-of-wheat', 'JudeanFinalJourney', 0.12, -0.07143, 'PassionWeek', 'PassionPalmSunday', 0.0, -0.16327)
)
UPDATE evidence
SET timeline_era = moved.era,
    timeline_period = moved.period,
    timeline_offset_x = moved.x,
    timeline_offset_y = moved.y
FROM moved
WHERE evidence.slug = moved.slug
  AND evidence.timeline_period = moved.old_period
  AND evidence.timeline_offset_x = moved.old_x
  AND evidence.timeline_offset_y = moved.old_y;

COMMIT;
