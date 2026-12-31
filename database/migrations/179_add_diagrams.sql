-- Migration 179: Classify the diagrams and link their records.
--
-- Need: a diagram's class (data or visual) and the records its elements open
-- have no place in the database.
--
-- Fix: add diagrams and diagram_records, give the two picture diagrams their
-- class, and link the dating diagram's elements to evidence records by slug. A
-- slug with no record adds no link. A link that exists is left alone.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

CREATE TABLE IF NOT EXISTS diagrams (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    slug          TEXT UNIQUE NOT NULL,
    title         TEXT NOT NULL,
    diagram_class TEXT NOT NULL CHECK (diagram_class IN ('data', 'visual'))
);

-- element_key is the data-record value of an element in the page's drawing.
CREATE TABLE IF NOT EXISTS diagram_records (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    element_key TEXT NOT NULL,
    evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    PRIMARY KEY (diagram_id, element_key)
);
CREATE INDEX IF NOT EXISTS idx_diagram_records_evidence ON diagram_records (evidence_id);

INSERT OR IGNORE INTO diagrams (slug, title, diagram_class) VALUES
    ('dating-diagram', 'Dating the Life of Jesus', 'data'),
    ('jerusalem-diagram', 'Jerusalem in the Time of Jesus', 'visual');

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('augustus', 'augustus'),
        ('tiberius', 'tiberius'),
        ('quirinius', 'quirinius'),
        ('herod-the-great', 'herod-the-great'),
        ('archelaus', 'archelaus'),
        ('herod-antipas', 'herod-antipas'),
        ('pontius-pilate', 'pontius-pilate'),
        ('caiaphas', 'caiaphas'),
        ('annas', 'annas'),
        ('birth', 'the-birth-of-jesus'),
        ('temple-46-years', 'the-first-cleansing-of-the-temple'),
        ('john-preaches', 'john-the-baptist-and-his-message'),
        ('baptism', 'the-baptism-of-jesus'),
        ('crucifixion-30', 'the-darkness-and-death-of-jesus'),
        ('crucifixion-33', 'the-darkness-and-death-of-jesus')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = 'dating-diagram';
