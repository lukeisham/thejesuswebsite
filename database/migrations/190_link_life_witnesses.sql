-- Migration 190: Link the external evidence of the Life of Jesus diagram.
--
-- Need: the manuscripts, inscriptions, coin and other evidence open no source.
--
-- Fix: link each to its witness by slug, in the table of migration 189. A slug
-- with no witness adds no link.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('source-eclipse', 'antiquities-of-the-jews'),
        ('source-archelaus', 'antiquities-of-the-jews'),
        ('source-temple', 'antiquities-of-the-jews'),
        ('source-judas', 'antiquities-of-the-jews'),
        ('source-caiaphas', 'antiquities-of-the-jews'),
        ('source-agrippa', 'antiquities-of-the-jews'),
        ('source-josephus-john', 'antiquities-of-the-jews'),
        ('source-tertullian', 'apologeticus-against-marcion-and-on-the-flesh-of-christ'),
        ('source-hanshu', 'han-shu-book-of-han'),
        ('source-tiberius', 'roman-history-velleius-paterculus'),
        ('source-tacitus', 'annals-15-44'),
        ('source-suetonius', 'the-twelve-caesars-life-of-claudius'),
        ('source-resgestae', 'res-gestae-divi-augusti'),
        ('source-coin', 'coin-of-herod-antipas-year-43'),
        ('source-sediment', 'an-early-first-century-earthquake-in-the-dead-sea'),
        ('source-gallio', 'gallio-inscription'),
        ('source-nasa', 'five-millennium-catalog-of-lunar-eclipses'),
        ('source-lysanias', 'abila-inscription-of-lysanias')
    )
) l
JOIN witnesses s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'dating-diagram';
