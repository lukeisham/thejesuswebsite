-- Migration 089: Add 88 parables of Jesus as published evidence records.
--
-- Need: the site holds no record in the 'parables' category, and the Parables
-- box on the timeline is empty.
--
-- Fix: add one record for each parable or short comparison in the four Gospels,
-- with its first passage as the primary verse and a parallel as the secondary.
-- The offsets draw the dots inside the box, in five rows and in list order,
-- shared across the five Judean Ministry periods.
--
-- A slug that already exists is skipped, so a second run changes nothing and
-- keeps later edits.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/089_add_parables.sql

.bail on

BEGIN;

WITH parable(title, slug, primary_verse, secondary_verse, timeline_period, x, y) AS (
    VALUES
    ('The sick need a doctor', 'parable-the-sick-need-a-doctor', 'Matthew 9:12', 'Mark 2:17', 'JudeanOutsideJudea', -0.36, -0.16327),
    ('Wedding guests and the bridegroom', 'parable-wedding-guests-and-the-bridegroom', 'Matthew 9:15', 'Mark 2:19-20', 'JudeanOutsideJudea', -0.36, -0.13265),
    ('New patch on an old coat', 'parable-new-patch-on-an-old-coat', 'Matthew 9:16', 'Mark 2:21', 'JudeanOutsideJudea', -0.36, -0.10204),
    ('New wine in old wineskins', 'parable-new-wine-in-old-wineskins', 'Matthew 9:17', 'Mark 2:22', 'JudeanOutsideJudea', -0.36, -0.07143),
    ('Divided kingdom and house', 'parable-divided-kingdom-and-house', 'Matthew 12:25-26', 'Mark 3:23-26', 'JudeanOutsideJudea', -0.36, -0.04082),
    ('Binding the strong man', 'parable-binding-the-strong-man', 'Matthew 12:29', 'Mark 3:27', 'JudeanOutsideJudea', -0.12, -0.16327),
    ('The sower', 'parable-the-sower', 'Matthew 13:3-23', 'Mark 4:3-20', 'JudeanOutsideJudea', -0.12, -0.13265),
    ('Lamp on a stand', 'parable-lamp-on-a-stand', 'Matthew 5:15', 'Mark 4:21', 'JudeanOutsideJudea', -0.12, -0.10204),
    ('Mustard seed', 'parable-mustard-seed', 'Matthew 13:31-32', 'Mark 4:30-32', 'JudeanOutsideJudea', -0.12, -0.07143),
    ('Salt that loses its taste', 'parable-salt-that-loses-its-taste', 'Matthew 5:13', 'Mark 9:50', 'JudeanOutsideJudea', -0.12, -0.04082),
    ('The measure you give', 'parable-the-measure-you-give', 'Matthew 7:2', 'Mark 4:24', 'JudeanOutsideJudea', 0.12, -0.16327),
    ('Yeast of the Pharisees', 'parable-yeast-of-the-pharisees', 'Matthew 16:6', 'Mark 8:15', 'JudeanOutsideJudea', 0.12, -0.13265),
    ('Camel and the eye of a needle', 'parable-camel-and-the-eye-of-a-needle', 'Matthew 19:24', 'Mark 10:25', 'JudeanOutsideJudea', 0.12, -0.10204),
    ('Wicked tenants', 'parable-wicked-tenants', 'Matthew 21:33-46', 'Mark 12:1-12', 'JudeanOutsideJudea', 0.12, -0.07143),
    ('Budding fig tree', 'parable-budding-fig-tree', 'Matthew 24:32-33', 'Mark 13:28-29', 'JudeanOutsideJudea', 0.12, -0.04082),
    ('Settle before you reach court', 'parable-settle-before-you-reach-court', 'Matthew 5:25-26', 'Luke 12:58-59', 'JudeanOutsideJudea', 0.36, -0.16327),
    ('The eye is the lamp of the body', 'parable-the-eye-is-the-lamp-of-the-body', 'Matthew 6:22-23', 'Luke 11:34-36', 'JudeanOutsideJudea', 0.36, -0.13265),
    ('Two masters', 'parable-two-masters', 'Matthew 6:24', 'Luke 16:13', 'JudeanOutsideJudea', 0.36, -0.10204),
    ('Birds and lilies', 'parable-birds-and-lilies', 'Matthew 6:26-30', 'Luke 12:24-28', 'JudeanMissionSeventy', -0.36, -0.16327),
    ('Speck and log', 'parable-speck-and-log', 'Matthew 7:3-5', 'Luke 6:41-42', 'JudeanMissionSeventy', -0.36, -0.13265),
    ('A child asks for bread or fish', 'parable-a-child-asks-for-bread-or-fish', 'Matthew 7:9-11', 'Luke 11:11-13', 'JudeanMissionSeventy', -0.36, -0.10204),
    ('Narrow gate or door', 'parable-narrow-gate-or-door', 'Matthew 7:13-14', 'Luke 13:24-30', 'JudeanMissionSeventy', -0.36, -0.07143),
    ('Tree and its fruit', 'parable-tree-and-its-fruit', 'Matthew 7:16-20', 'Luke 6:43-45', 'JudeanMissionSeventy', -0.36, -0.04082),
    ('Wise and foolish builders', 'parable-wise-and-foolish-builders', 'Matthew 7:24-27', 'Luke 6:47-49', 'JudeanMissionSeventy', -0.12, -0.16327),
    ('Large harvest, few workers', 'parable-large-harvest-few-workers', 'Matthew 9:37-38', 'Luke 10:2', 'JudeanMissionSeventy', -0.12, -0.13265),
    ('Children in the marketplace', 'parable-children-in-the-marketplace', 'Matthew 11:16-19', 'Luke 7:31-35', 'JudeanMissionSeventy', -0.12, -0.10204),
    ('Return of the unclean spirit', 'parable-return-of-the-unclean-spirit', 'Matthew 12:43-45', 'Luke 11:24-26', 'JudeanMissionSeventy', -0.12, -0.07143),
    ('Yeast in the flour', 'parable-yeast-in-the-flour', 'Matthew 13:33', 'Luke 13:20-21', 'JudeanMissionSeventy', -0.12, -0.04082),
    ('Blind leading the blind', 'parable-blind-leading-the-blind', 'Matthew 15:14', 'Luke 6:39', 'JudeanMissionSeventy', 0.12, -0.16327),
    ('Lost sheep', 'parable-lost-sheep', 'Matthew 18:12-14', 'Luke 15:3-7', 'JudeanMissionSeventy', 0.12, -0.13265),
    ('Hen and her chicks', 'parable-hen-and-her-chicks', 'Matthew 23:37', 'Luke 13:34', 'JudeanMissionSeventy', 0.12, -0.10204),
    ('Vultures and the body', 'parable-vultures-and-the-body', 'Matthew 24:28', 'Luke 17:37', 'JudeanMissionSeventy', 0.12, -0.07143),
    ('Inside of the cup', 'parable-inside-of-the-cup', 'Matthew 23:25-26', 'Luke 11:39-40', 'JudeanMissionSeventy', 0.12, -0.04082),
    ('Thief in the night', 'parable-thief-in-the-night', 'Matthew 24:43-44', 'Luke 12:39-40', 'JudeanMissionSeventy', 0.36, -0.16327),
    ('Faithful and wicked servant', 'parable-faithful-and-wicked-servant', 'Matthew 24:45-51', 'Luke 12:42-48', 'JudeanMissionSeventy', 0.36, -0.13265),
    ('Great banquet', 'parable-great-banquet', 'Matthew 22:1-10', 'Luke 14:16-24', 'JudeanMissionSeventy', 0.36, -0.10204),
    ('Talents, or minas', 'parable-talents-or-minas', 'Matthew 25:14-30', 'Luke 19:11-27', 'JudeanTeachingTemple', -0.36, -0.16327),
    ('What goes in and what comes out', 'parable-what-goes-in-and-what-comes-out', 'Matthew 15:10-20', 'Mark 7:14-23', 'JudeanTeachingTemple', -0.36, -0.13265),
    ('Children''s bread and the dogs', 'parable-childrens-bread-and-the-dogs', 'Matthew 15:26-27', 'Mark 7:27-28', 'JudeanTeachingTemple', -0.36, -0.10204),
    ('City on a hill', 'parable-city-on-a-hill', 'Matthew 5:14', NULL, 'JudeanTeachingTemple', -0.36, -0.07143),
    ('Pearls before pigs', 'parable-pearls-before-pigs', 'Matthew 7:6', NULL, 'JudeanTeachingTemple', -0.36, -0.04082),
    ('Wolves in sheep''s clothing', 'parable-wolves-in-sheeps-clothing', 'Matthew 7:15', NULL, 'JudeanTeachingTemple', -0.12, -0.16327),
    ('Wheat and weeds', 'parable-wheat-and-weeds', 'Matthew 13:24-30', 'Matthew 13:36-43', 'JudeanTeachingTemple', -0.12, -0.13265),
    ('Hidden treasure', 'parable-hidden-treasure', 'Matthew 13:44', NULL, 'JudeanTeachingTemple', -0.12, -0.10204),
    ('Pearl of great price', 'parable-pearl-of-great-price', 'Matthew 13:45-46', NULL, 'JudeanTeachingTemple', -0.12, -0.07143),
    ('The net', 'parable-the-net', 'Matthew 13:47-50', NULL, 'JudeanTeachingTemple', -0.12, -0.04082),
    ('Householder with new and old treasures', 'parable-householder-with-new-and-old-treasures', 'Matthew 13:52', NULL, 'JudeanTeachingTemple', 0.12, -0.16327),
    ('Plant that is pulled up', 'parable-plant-that-is-pulled-up', 'Matthew 15:13', NULL, 'JudeanTeachingTemple', 0.12, -0.13265),
    ('Unforgiving servant', 'parable-unforgiving-servant', 'Matthew 18:23-35', NULL, 'JudeanTeachingTemple', 0.12, -0.10204),
    ('Workers in the vineyard', 'parable-workers-in-the-vineyard', 'Matthew 20:1-16', NULL, 'JudeanTeachingTemple', 0.12, -0.07143),
    ('Two sons', 'parable-two-sons', 'Matthew 21:28-32', NULL, 'JudeanTeachingTemple', 0.12, -0.04082),
    ('Wedding garment', 'parable-wedding-garment', 'Matthew 22:11-14', NULL, 'JudeanTeachingTemple', 0.36, -0.16327),
    ('Gnat and camel', 'parable-gnat-and-camel', 'Matthew 23:24', NULL, 'JudeanTeachingTemple', 0.36, -0.13265),
    ('Whitewashed tombs', 'parable-whitewashed-tombs', 'Matthew 23:27', NULL, 'JudeanTeachingTemple', 0.36, -0.10204),
    ('Ten virgins', 'parable-ten-virgins', 'Matthew 25:1-13', NULL, 'JudeanRaisingLazarus', -0.36, -0.16327),
    ('Sheep and goats', 'parable-sheep-and-goats', 'Matthew 25:31-46', NULL, 'JudeanRaisingLazarus', -0.36, -0.13265),
    ('Seed that grows secretly', 'parable-seed-that-grows-secretly', 'Mark 4:26-29', NULL, 'JudeanRaisingLazarus', -0.36, -0.10204),
    ('Doorkeeper who keeps watch', 'parable-doorkeeper-who-keeps-watch', 'Mark 13:34-37', NULL, 'JudeanRaisingLazarus', -0.36, -0.07143),
    ('Physician, heal yourself', 'parable-physician-heal-yourself', 'Luke 4:23', NULL, 'JudeanRaisingLazarus', -0.36, -0.04082),
    ('Two debtors', 'parable-two-debtors', 'Luke 7:41-43', NULL, 'JudeanRaisingLazarus', -0.12, -0.16327),
    ('Hand on the plough', 'parable-hand-on-the-plough', 'Luke 9:62', NULL, 'JudeanRaisingLazarus', -0.12, -0.13265),
    ('Good Samaritan', 'parable-good-samaritan', 'Luke 10:30-37', NULL, 'JudeanRaisingLazarus', -0.12, -0.10204),
    ('Friend at midnight', 'parable-friend-at-midnight', 'Luke 11:5-8', NULL, 'JudeanRaisingLazarus', -0.12, -0.07143),
    ('Rich fool', 'parable-rich-fool', 'Luke 12:16-21', NULL, 'JudeanRaisingLazarus', -0.12, -0.04082),
    ('Watchful servants', 'parable-watchful-servants', 'Luke 12:35-38', NULL, 'JudeanRaisingLazarus', 0.12, -0.16327),
    ('Reading the weather', 'parable-reading-the-weather', 'Luke 12:54-56', NULL, 'JudeanRaisingLazarus', 0.12, -0.13265),
    ('Barren fig tree', 'parable-barren-fig-tree', 'Luke 13:6-9', NULL, 'JudeanRaisingLazarus', 0.12, -0.10204),
    ('Places at a feast', 'parable-places-at-a-feast', 'Luke 14:7-11', NULL, 'JudeanRaisingLazarus', 0.12, -0.07143),
    ('Building a tower', 'parable-building-a-tower', 'Luke 14:28-30', NULL, 'JudeanRaisingLazarus', 0.12, -0.04082),
    ('King going to war', 'parable-king-going-to-war', 'Luke 14:31-32', NULL, 'JudeanRaisingLazarus', 0.36, -0.16327),
    ('Lost coin', 'parable-lost-coin', 'Luke 15:8-10', NULL, 'JudeanRaisingLazarus', 0.36, -0.13265),
    ('Prodigal son', 'parable-prodigal-son', 'Luke 15:11-32', NULL, 'JudeanFinalJourney', -0.36, -0.16327),
    ('Dishonest manager', 'parable-dishonest-manager', 'Luke 16:1-13', NULL, 'JudeanFinalJourney', -0.36, -0.13265),
    ('Rich man and Lazarus', 'parable-rich-man-and-lazarus', 'Luke 16:19-31', NULL, 'JudeanFinalJourney', -0.36, -0.10204),
    ('Unworthy servants', 'parable-unworthy-servants', 'Luke 17:7-10', NULL, 'JudeanFinalJourney', -0.36, -0.07143),
    ('Persistent widow', 'parable-persistent-widow', 'Luke 18:1-8', NULL, 'JudeanFinalJourney', -0.36, -0.04082),
    ('Pharisee and tax collector', 'parable-pharisee-and-tax-collector', 'Luke 18:9-14', NULL, 'JudeanFinalJourney', -0.12, -0.16327),
    ('Green wood and dry', 'parable-green-wood-and-dry', 'Luke 23:31', NULL, 'JudeanFinalJourney', -0.12, -0.13265),
    ('The wind blows where it wishes', 'parable-the-wind-blows-where-it-wishes', 'John 3:8', NULL, 'JudeanFinalJourney', -0.12, -0.10204),
    ('Fields ready for harvest', 'parable-fields-ready-for-harvest', 'John 4:35-38', NULL, 'JudeanFinalJourney', -0.12, -0.07143),
    ('Son who copies his father', 'parable-son-who-copies-his-father', 'John 5:19-20', NULL, 'JudeanFinalJourney', -0.12, -0.04082),
    ('Slave and son in the house', 'parable-slave-and-son-in-the-house', 'John 8:35', NULL, 'JudeanFinalJourney', 0.12, -0.16327),
    ('Walking in daylight', 'parable-walking-in-daylight', 'John 9:4', 'John 11:9-10', 'JudeanFinalJourney', 0.12, -0.13265),
    ('Good shepherd and the gate', 'parable-good-shepherd-and-the-gate', 'John 10:1-18', NULL, 'JudeanFinalJourney', 0.12, -0.10204),
    ('Grain of wheat', 'parable-grain-of-wheat', 'John 12:24', NULL, 'JudeanFinalJourney', 0.12, -0.07143),
    ('Bathed person needs only feet washed', 'parable-bathed-person-needs-only-feet-washed', 'John 13:10', NULL, 'JudeanFinalJourney', 0.12, -0.04082),
    ('Vine and branches', 'parable-vine-and-branches', 'John 15:1-8', NULL, 'JudeanFinalJourney', 0.36, -0.16327),
    ('Woman in labour', 'parable-woman-in-labour', 'John 16:21', NULL, 'JudeanFinalJourney', 0.36, -0.13265)
)
INSERT INTO evidence (title, slug, primary_verse, secondary_verse, gospel_category,
                      timeline_era, timeline_period, timeline_offset_x, timeline_offset_y,
                      published_draft)
SELECT title, slug, primary_verse, secondary_verse, 'parables',
       'JudeanMinistry', timeline_period, x, y, 1
FROM parable
WHERE NOT EXISTS (SELECT 1 FROM evidence WHERE evidence.slug = parable.slug);

COMMIT;
