-- Migration 193: Link the flags of the Birth and Death diagrams to witness pages.
--
-- Need: each flag names a source that argues for another date, and a reader
-- must be able to open it.
--
-- Fix: link both flags by witness slug. A slug with no target adds no link, and
-- a draft witness shows its link only once it is published.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS diagram_slug, column2 AS element_key, column3 AS slug FROM (VALUES
        ('birth-diagram', 'source-eclipse-1bc', 'lunar-eclipse-of-10-january-1-bc'),
        ('death-diagram', 'source-suetonius', 'the-twelve-caesars-life-of-tiberius')
    )
) l
JOIN witnesses s ON s.slug = l.slug
JOIN diagrams d ON d.slug = l.diagram_slug;
