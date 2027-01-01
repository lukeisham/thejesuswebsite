-- Migration 191: Link every data point of the Birth of Jesus diagram.
--
-- Need: the external evidence opens no source, and the death of Herod and
-- the reckoning of two years open no record.
--
-- Fix: link both kinds by slug. A slug with no target adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('death-of-herod', 'herod-the-great'),
        ('reckoning', 'the-flight-to-egypt-and-the-slaughter-at-bethlehem')
    )
) l
JOIN evidence s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'birth-diagram';

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('source-resgestae', 'res-gestae-divi-augusti'),
        ('source-hanshu', 'han-shu-book-of-han'),
        ('source-coin', 'coin-of-herod-antipas-year-43'),
        ('source-tiburtinus', 'lapis-tiburtinus'),
        ('source-ils', 'pisidian-antioch-inscription-of-quirinius'),
        ('source-war', 'annals-3-48'),
        ('source-adviser', 'annals-3-48'),
        ('source-census', 'antiquities-of-the-jews'),
        ('source-favour', 'antiquities-of-the-jews'),
        ('source-sons', 'antiquities-of-the-jews'),
        ('source-prophecy', 'antiquities-of-the-jews'),
        ('source-antipater', 'antiquities-of-the-jews'),
        ('source-teacher', 'antiquities-of-the-jews'),
        ('source-hippodrome', 'antiquities-of-the-jews'),
        ('source-spring', 'antiquities-of-the-jews'),
        ('source-exile', 'antiquities-of-the-jews')
    )
) l
JOIN witnesses s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'birth-diagram';
