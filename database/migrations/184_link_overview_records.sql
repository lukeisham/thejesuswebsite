-- Migration 184: Link the redrawn Life of Jesus diagram to its records.
--
-- Need: the overview draws Biblical markers that open no record, and it draws
-- no crucifixion of AD 33, so that link has no element.
--
-- Fix: give the AD 33 link to the earthquake marker, then link the new markers
-- by slug. A slug with no record adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

UPDATE OR IGNORE diagram_records
SET element_key = 'earthquake',
    evidence_id = COALESCE((SELECT id FROM evidence WHERE slug = 'the-signs-at-the-death-of-jesus'), evidence_id)
WHERE element_key = 'crucifixion-33'
  AND diagram_id = (SELECT id FROM diagrams WHERE slug = 'dating-diagram');

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('census-journey', 'the-birth-of-jesus'),
        ('magi', 'the-visit-of-the-magi'),
        ('star', 'star'),
        ('boys', 'the-flight-to-egypt-and-the-slaughter-at-bethlehem'),
        ('presentation', 'the-presentation-in-the-temple'),
        ('death-of-herod', 'herod-the-great'),
        ('return-home', 'the-return-from-egypt-to-nazareth'),
        ('boy-in-temple', 'the-boy-jesus-visits-jerusalem'),
        ('first-passover', 'the-first-cleansing-of-the-temple'),
        ('second-passover', 'the-feeding-of-the-five-thousand'),
        ('earthquake', 'the-signs-at-the-death-of-jesus')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = 'dating-diagram';
