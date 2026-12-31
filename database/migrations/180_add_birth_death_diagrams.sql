-- Migration 180: Add the birth and death diagrams.
--
-- Need: the dating diagram is now three diagrams, and the two new pages have
-- no row, so they get no class and no record link.
--
-- Fix: add birth-diagram and death-diagram and link their elements to evidence
-- records by slug. A slug with no record adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagrams (slug, title, diagram_class) VALUES
    ('birth-diagram', 'Dating the Birth of Jesus', 'data'),
    ('death-diagram', 'Dating the Death of Jesus', 'data');

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS diagram, column2 AS element_key, column3 AS slug FROM (VALUES
        ('birth-diagram', 'herod-the-great', 'herod-the-great'),
        ('birth-diagram', 'archelaus', 'archelaus'),
        ('birth-diagram', 'quirinius', 'quirinius'),
        ('birth-diagram', 'birth', 'the-birth-of-jesus'),
        ('death-diagram', 'pontius-pilate', 'pontius-pilate'),
        ('death-diagram', 'baptism', 'the-baptism-of-jesus'),
        ('death-diagram', 'temple-46-years', 'the-first-cleansing-of-the-temple'),
        ('death-diagram', 'crucifixion-30', 'the-darkness-and-death-of-jesus'),
        ('death-diagram', 'crucifixion-33', 'the-darkness-and-death-of-jesus')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = l.diagram;
