-- Migration 109: Remove Zechariah, son of Barachiah, from the people records.
--
-- Need: he is named in Matthew 23:35 but lived long before Jesus, and the
-- people records hold contemporaries of Jesus. His arbor card heads the
-- "Rulers, priests and the trial" column.
--
-- Fix: delete the record. The foreign keys remove its People list row, arbor
-- card and links, so foreign_keys must be on: the sqlite3 CLI leaves it off.
-- Then move the other cards of the column up one row and link the first of them
-- to the card above. The next `npm run pages` removes the static page. A second
-- run changes nothing.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

PRAGMA foreign_keys = ON;

DELETE FROM evidence
WHERE gospel_category = 'people'
  AND slug = 'zechariah-son-of-barachiah';

WITH place (slug, y) AS (
  VALUES
    ('augustus', 890),
    ('quirinius', 1020),
    ('unnamed-priests-and-scribes-whom-herod-asked', 1150),
    ('herod-the-great', 1280),
    ('archelaus', 1410),
    ('tiberius', 1540),
    ('philip-the-tetrarch', 1670),
    ('lysanias', 1800),
    ('simon-the-pharisee', 1930),
    ('herod-antipas', 2060),
    ('herodias', 2190),
    ('unnamed-daughter-of-herodias', 2320),
    ('unnamed-executioner-of-john-the-baptist', 2450),
    ('herod-philip-first-husband-of-herodias', 2580),
    ('unnamed-leading-pharisee-who-hosted-jesus', 2710),
    ('unnamed-lawyer-who-tested-jesus', 2840),
    ('unnamed-synagogue-ruler-who-objected-to-a-sabbath-healing', 2970),
    ('caiaphas', 3100),
    ('unnamed-owners-of-the-colt', 3230),
    ('unnamed-scribe-who-asked-about-the-first-commandment', 3360),
    ('unnamed-man-with-a-water-jar-in-jerusalem', 3490),
    ('unnamed-master-of-the-house-of-the-upper-room', 3620),
    ('unnamed-young-man-who-fled-naked', 3750),
    ('malchus', 3880),
    ('annas', 4010),
    ('unnamed-relative-of-malchus', 4140),
    ('unnamed-servant-girl-who-challenged-peter', 4270),
    ('unnamed-second-servant-girl-who-challenged-peter', 4400),
    ('unnamed-bystanders-who-challenged-peter', 4530),
    ('unnamed-false-witnesses-at-the-trial-of-jesus', 4660),
    ('unnamed-officer-who-struck-jesus', 4790),
    ('pontius-pilate', 4920),
    ('unnamed-wife-of-pilate', 5050),
    ('barabbas', 5180),
    ('unnamed-rebels-held-with-barabbas', 5310),
    ('simon-of-cyrene', 5440),
    ('alexander-son-of-simon-of-cyrene', 5570),
    ('rufus-son-of-simon-of-cyrene', 5700),
    ('unnamed-women-of-jerusalem', 5830),
    ('unnamed-two-criminals-crucified-with-jesus', 5960),
    ('unnamed-repentant-criminal', 6090),
    ('unnamed-soldiers-who-cast-lots', 6220),
    ('unnamed-man-who-offered-sour-wine', 6350),
    ('unnamed-centurion-at-the-cross', 6480),
    ('unnamed-soldier-who-pierced-the-side-of-jesus', 6610),
    ('unnamed-guards-at-the-tomb', 6740),
    ('unnamed-saints-raised-at-jerusalem', 6870)
)
UPDATE arbor_nodes SET y = place.y
FROM place JOIN evidence ON evidence.slug = place.slug
WHERE arbor_nodes.evidence_id = evidence.id;

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type)
SELECT source.id, target.id, 'leads_to'
FROM evidence AS source
JOIN evidence AS target ON target.slug = 'augustus'
WHERE source.slug = 'hated-without-a-cause-more-than-the-hairs-of-my-head';
