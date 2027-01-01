-- Migration 187: Link the Philip the Tetrarch bar to its record.
--
-- Need: the Life of Jesus and Death of Jesus diagrams draw a bar for Philip the
-- Tetrarch, and the bar opens no record.
--
-- Fix: link the element by slug. A slug with no record adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, 'philip-the-tetrarch', e.id
FROM evidence e
JOIN diagrams d ON d.slug IN ('dating-diagram', 'death-diagram')
WHERE e.slug = 'philip-the-tetrarch';
