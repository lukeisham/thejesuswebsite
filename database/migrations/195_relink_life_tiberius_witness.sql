-- Migration 195: Link the Life diagram's "Tiberius rules" line to Tacitus.
--
-- Need: the line dates the sole rule of Tiberius to AD 14, and it linked to the
-- Velleius page, which supports counting from AD 12.
--
-- Fix: point the link at the Tacitus page. With no such witness, nothing changes.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

UPDATE diagram_witnesses
SET witness_id = (SELECT id FROM witnesses WHERE slug = 'annals-1-5-7')
WHERE element_key = 'source-tiberius'
  AND diagram_id = (SELECT id FROM diagrams WHERE slug = 'life-diagram')
  AND EXISTS (SELECT 1 FROM witnesses WHERE slug = 'annals-1-5-7');
