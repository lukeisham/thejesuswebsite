-- Migration 189: Link every data point of the Death of Jesus diagram.
--
-- Need: the manuscripts and the sediment open no source, and some Biblical
-- points open no record. A diagram could only link to evidence records.
--
-- Fix: add diagram_witnesses, then link both kinds by slug. A slug with no
-- target adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

-- A link from a part of a diagram to a witness, the source behind a data point.
CREATE TABLE IF NOT EXISTS diagram_witnesses (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    element_key TEXT NOT NULL,
    witness_id  INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    PRIMARY KEY (diagram_id, element_key)
);
CREATE INDEX IF NOT EXISTS idx_diagram_witnesses_witness ON diagram_witnesses (witness_id);

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('thirty', 'the-baptism-of-jesus'),
        ('caesar-flag', 'the-second-appearance-before-pilate'),
        ('ministry-pass1', 'the-first-cleansing-of-the-temple'),
        ('ministry-pass2', 'the-feeding-of-the-five-thousand'),
        ('ministry-death', 'the-darkness-and-death-of-jesus')
    )
) l
JOIN evidence s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'death-diagram';

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('source-temple', 'antiquities-of-the-jews'),
        ('source-tiberius', 'annals-1-5-7'),
        ('source-josephus-pilate', 'antiquities-of-the-jews'),
        ('source-caiaphas', 'antiquities-of-the-jews'),
        ('source-tacitus', 'annals-15-44'),
        ('source-sediment', 'an-early-first-century-earthquake-in-the-dead-sea')
    )
) l
JOIN witnesses s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'death-diagram';
