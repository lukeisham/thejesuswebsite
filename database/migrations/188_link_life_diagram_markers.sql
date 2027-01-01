-- Migration 188: Link the remaining Biblical markers of the Life of Jesus diagram.
--
-- Need: these markers have an evidence record and open nothing.
--
-- Fix: link each by slug. A slug with no record adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('mark-zechariah', 'the-birth-of-john-the-baptist-announced-to-zacharias'),
        ('mark-gabriel', 'the-birth-of-jesus-announced-to-mary'),
        ('mark-caiaphas', 'caiaphas'),
        ('mark-pilate', 'pontius-pilate'),
        ('mark-lysanias', 'lysanias'),
        ('mark-thirty', 'the-baptism-of-jesus'),
        ('mark-johndies', 'herods-fears-and-the-death-of-john-the-baptist')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = 'dating-diagram';
