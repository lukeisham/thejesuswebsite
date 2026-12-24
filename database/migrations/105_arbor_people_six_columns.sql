-- Migration 105: Put one card chain under each People sub-heading.
--
-- Need: the People branch has six sub-headings, one for each of its card
-- chains (frontend/assets/js/arbor/arbor-subheadings.js).
--
-- Fix: put each chain in the column of its sub-heading, move the Place branch
-- left into the space that frees, and centre the root. A card is found by the
-- slug of its evidence record, and each position is absolute, so a second run
-- changes nothing.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

WITH place (slug, x, y) AS (
  VALUES
    ('the-logos', 4440, 40),
    ('the-sceptre-of-judah', 6515, 230),
    ('shepherd-of-my-people-israel', 5890, 500),
    ('son-of-david', 5890, 630),
    ('gods-faithful-love-promised-to-david', 5890, 760),
    ('i-will-declare-your-name-to-my-brothers', 6140, 500),
    ('i-will-put-my-trust-in-him', 6140, 630),
    ('i-and-the-children-god-has-given-me', 6140, 760),
    ('offspring-of-abraham', 6390, 500),
    ('singing-to-gods-name-among-the-gentiles', 6640, 500),
    ('the-root-of-jesse-ruling-the-gentiles', 6640, 630),
    ('praise-from-childrens-mouths', 6890, 500),
    ('nations-raging-against-the-lords-anointed', 7140, 500),
    ('hated-without-a-cause-more-than-the-hairs-of-my-head', 7140, 630),
    ('his-feet-on-the-mount-of-olives', 8090, 230),
    ('zeal-for-gods-house', 7590, 390),
    ('blessed-is-he-who-comes-in-the-name-of-the-lord', 7840, 390),
    ('fear-not-your-god-will-come', 7840, 520),
    ('your-salvation-comes', 7840, 650),
    ('the-king-enters-jerusalem-on-a-donkey', 7840, 780),
    ('called-out-of-egypt', 8090, 390),
    ('a-great-light-in-galilee', 8340, 390),
    ('prepare-the-way-of-the-lord', 8340, 520),
    ('the-messenger-sent-ahead', 8340, 650),
    ('bethlehem-ephrathah', 8590, 390)
)
UPDATE arbor_nodes SET x = place.x, y = place.y
FROM place JOIN evidence ON evidence.slug = place.slug
WHERE arbor_nodes.evidence_id = evidence.id;
