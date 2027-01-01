-- Migration 185: Link the redrawn Death of Jesus diagram to its records.
--
-- Need: the close-up draws the ministry, its Passovers and the earthquake, and
-- it draws no crucifixion of AD 33, so that link has no element.
--
-- Fix: give the AD 33 link to the earthquake marker, then link the new elements
-- by slug. A slug with no record adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

UPDATE OR IGNORE diagram_records
SET element_key = 'earthquake',
    evidence_id = COALESCE((SELECT id FROM evidence WHERE slug = 'the-signs-at-the-death-of-jesus'), evidence_id)
WHERE element_key = 'crucifixion-33'
  AND diagram_id = (SELECT id FROM diagrams WHERE slug = 'death-diagram');

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('tiberius', 'tiberius'),
        ('herod-antipas', 'herod-antipas'),
        ('caiaphas', 'caiaphas'),
        ('john-preaches', 'john-the-baptist-and-his-message'),
        ('first-passover', 'the-first-cleansing-of-the-temple'),
        ('second-passover', 'the-feeding-of-the-five-thousand'),
        ('earthquake', 'the-signs-at-the-death-of-jesus')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = 'death-diagram';
