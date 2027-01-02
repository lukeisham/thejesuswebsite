-- Migration 194: Link the coins of Antioch on the Death diagram to their witness page.
--
-- Need: a reader must be able to open the page for the coins.
--
-- Fix: link by witness slug. A slug with no target adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, 'source-antioch-coins', s.id
FROM witnesses s
JOIN diagrams d ON d.slug = 'death-diagram'
WHERE s.slug = 'coins-of-antioch-in-the-time-of-tiberius';
