-- Migration 104: Make room on the arbor for the People sub-headings.
--
-- Need: the nine sub-headings of the People branch (frontend/assets/js/arbor/
-- arbor-subheadings.js) each head a column, and the saved card positions left
-- no space for the columns.
--
-- Fix: put each People card in the column of its sub-heading, move the Place
-- branch right, and centre the root. A card is found by the slug of its
-- evidence record, and each position is absolute, so a second run changes
-- nothing.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

WITH place (slug, x, y) AS (
  VALUES
    ('the-logos', 5065, 40),
    ('the-sceptre-of-judah', 7140, 230),
    ('offspring-of-abraham', 5890, 500),
    ('shepherd-of-my-people-israel', 6140, 500),
    ('son-of-david', 6140, 630),
    ('gods-faithful-love-promised-to-david', 6140, 760),
    ('i-will-declare-your-name-to-my-brothers', 6640, 500),
    ('i-will-put-my-trust-in-him', 6640, 630),
    ('i-and-the-children-god-has-given-me', 6640, 760),
    ('singing-to-gods-name-among-the-gentiles', 7390, 500),
    ('the-root-of-jesse-ruling-the-gentiles', 7390, 630),
    ('praise-from-childrens-mouths', 7640, 500),
    ('nations-raging-against-the-lords-anointed', 7890, 500),
    ('hated-without-a-cause-more-than-the-hairs-of-my-head', 7890, 630),
    ('his-feet-on-the-mount-of-olives', 9340, 230),
    ('zeal-for-gods-house', 8840, 390),
    ('blessed-is-he-who-comes-in-the-name-of-the-lord', 9090, 390),
    ('fear-not-your-god-will-come', 9090, 520),
    ('your-salvation-comes', 9090, 650),
    ('the-king-enters-jerusalem-on-a-donkey', 9090, 780),
    ('called-out-of-egypt', 9340, 390),
    ('a-great-light-in-galilee', 9590, 390),
    ('prepare-the-way-of-the-lord', 9590, 520),
    ('the-messenger-sent-ahead', 9590, 650),
    ('bethlehem-ephrathah', 9840, 390)
)
UPDATE arbor_nodes SET x = place.x, y = place.y
FROM place JOIN evidence ON evidence.slug = place.slug
WHERE arbor_nodes.evidence_id = evidence.id;
