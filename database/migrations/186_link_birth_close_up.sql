-- Migration 186: Link the redrawn Birth of Jesus diagram to its records.
--
-- Need: the close-up draws the Magi, the broom star, the emperors, Antipas and
-- the other events of the birth, and those elements have no record link.
--
-- Fix: link each new element by slug. A slug with no record adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('augustus', 'augustus'),
        ('tiberius', 'tiberius'),
        ('herod-antipas', 'herod-antipas'),
        ('magi', 'the-visit-of-the-magi'),
        ('star', 'star'),
        ('boys', 'the-flight-to-egypt-and-the-slaughter-at-bethlehem'),
        ('presentation', 'the-presentation-in-the-temple'),
        ('return-home', 'the-return-from-egypt-to-nazareth')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = 'birth-diagram';
