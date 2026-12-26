-- Need: every ISBN, DOI and Pleiades number must live in the shared identifiers table.
-- Fix: copy each value into identifiers, link it to its record, then drop the old columns.
-- The guard table stops the whole migration if any value has no home, so no value is lost.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases get the same structure from database/schema.sql.

ALTER TABLE identifiers ADD COLUMN doi TEXT;

CREATE TABLE IF NOT EXISTS map_label_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    map_label_id   INTEGER NOT NULL REFERENCES map_labels(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (map_label_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_map_label_identifiers_identifier ON map_label_identifiers (identifier_id);

-- Every value to move: its column, and the record it belongs to (NULL link for
-- a list row that names no record).
CREATE TEMP TABLE moved (kind TEXT, link TEXT, owner INTEGER, value TEXT);
INSERT INTO moved SELECT 'doi', 'response', id, trim(doi) FROM responses WHERE trim(COALESCE(doi, '')) <> '';
INSERT INTO moved SELECT 'doi', 'context_essay', id, trim(doi) FROM context_essays WHERE trim(COALESCE(doi, '')) <> '';
INSERT INTO moved SELECT 'doi', 'historiography', id, trim(doi) FROM historiography WHERE trim(COALESCE(doi, '')) <> '';
INSERT INTO moved SELECT 'isbn', 'apologetic', id, trim(isbn) FROM apologetics WHERE trim(COALESCE(isbn, '')) <> '';
INSERT INTO moved SELECT 'pleiades_number', 'site', id, trim(pleiades_number) FROM archaeological_sites WHERE trim(COALESCE(pleiades_number, '')) <> '';
INSERT INTO moved SELECT 'pleiades_number', 'map_label', id, trim(pleiades_number) FROM map_labels WHERE trim(COALESCE(pleiades_number, '')) <> '';
INSERT INTO moved SELECT 'pleiades_number', CASE WHEN evidence_id IS NULL THEN NULL ELSE 'evidence' END, evidence_id, trim(pleiades_number) FROM resources WHERE trim(COALESCE(pleiades_number, '')) <> '';

-- One published row for each value that no row already holds.
INSERT INTO identifiers (doi, published_draft)
    SELECT DISTINCT value, 1 FROM moved WHERE kind = 'doi';
INSERT INTO identifiers (isbn, published_draft)
    SELECT DISTINCT value, 1 FROM moved WHERE kind = 'isbn'
    AND value NOT IN (SELECT trim(isbn) FROM identifiers WHERE isbn IS NOT NULL);
INSERT INTO identifiers (pleiades_number, published_draft)
    SELECT DISTINCT value, 1 FROM moved WHERE kind = 'pleiades_number'
    AND value NOT IN (SELECT trim(pleiades_number) FROM identifiers WHERE pleiades_number IS NOT NULL);

-- Order -1 puts the record's own number before any other row it cites.
INSERT OR IGNORE INTO response_identifiers (response_id, identifier_id, citation_order)
    SELECT owner, (SELECT MIN(id) FROM identifiers WHERE doi = value), -1 FROM moved WHERE link = 'response';
INSERT OR IGNORE INTO context_essay_identifiers (context_essay_id, identifier_id, citation_order)
    SELECT owner, (SELECT MIN(id) FROM identifiers WHERE doi = value), -1 FROM moved WHERE link = 'context_essay';
INSERT OR IGNORE INTO historiography_identifiers (historiography_id, identifier_id, citation_order)
    SELECT owner, (SELECT MIN(id) FROM identifiers WHERE doi = value), -1 FROM moved WHERE link = 'historiography';
INSERT OR IGNORE INTO apologetic_identifiers (apologetic_id, identifier_id, citation_order)
    SELECT owner, (SELECT MIN(id) FROM identifiers WHERE trim(isbn) = value), -1 FROM moved WHERE link = 'apologetic'
    AND NOT EXISTS (SELECT 1 FROM apologetic_identifiers j JOIN identifiers i ON i.id = j.identifier_id
                    WHERE j.apologetic_id = owner AND trim(i.isbn) = value);
INSERT OR IGNORE INTO site_identifiers (site_id, identifier_id, citation_order)
    SELECT owner, (SELECT MIN(id) FROM identifiers WHERE trim(pleiades_number) = value), -1 FROM moved WHERE link = 'site'
    AND NOT EXISTS (SELECT 1 FROM site_identifiers j JOIN identifiers i ON i.id = j.identifier_id
                    WHERE j.site_id = owner AND trim(i.pleiades_number) = value);
INSERT OR IGNORE INTO map_label_identifiers (map_label_id, identifier_id, citation_order)
    SELECT owner, (SELECT MIN(id) FROM identifiers WHERE trim(pleiades_number) = value), -1 FROM moved WHERE link = 'map_label';
INSERT OR IGNORE INTO evidence_identifiers (evidence_id, identifier_id)
    SELECT owner, (SELECT MIN(id) FROM identifiers WHERE trim(pleiades_number) = value) FROM moved WHERE link = 'evidence'
    AND NOT EXISTS (SELECT 1 FROM evidence_identifiers j JOIN identifiers i ON i.id = j.identifier_id
                    WHERE j.evidence_id = owner AND trim(i.pleiades_number) = value);

-- Each moved value must now be readable from identifiers, or the CHECK fails.
CREATE TEMP TABLE guard (missing INTEGER CHECK (missing = 0));
INSERT INTO guard
    SELECT COUNT(*) FROM moved m WHERE NOT EXISTS (
        SELECT 1 FROM identifiers i
        WHERE (m.kind = 'doi' AND i.doi = m.value)
           OR (m.kind = 'isbn' AND trim(i.isbn) = m.value
               AND EXISTS (SELECT 1 FROM apologetic_identifiers j WHERE j.apologetic_id = m.owner AND j.identifier_id = i.id))
           OR (m.kind = 'pleiades_number' AND trim(i.pleiades_number) = m.value AND (
                  m.link IS NULL
               OR (m.link = 'site' AND EXISTS (SELECT 1 FROM site_identifiers j WHERE j.site_id = m.owner AND j.identifier_id = i.id))
               OR (m.link = 'map_label' AND EXISTS (SELECT 1 FROM map_label_identifiers j WHERE j.map_label_id = m.owner AND j.identifier_id = i.id))
               OR (m.link = 'evidence' AND EXISTS (SELECT 1 FROM evidence_identifiers j WHERE j.evidence_id = m.owner AND j.identifier_id = i.id)))));
DROP TABLE guard;
DROP TABLE moved;

DROP INDEX IF EXISTS idx_apologetics_isbn;
ALTER TABLE responses DROP COLUMN doi;
ALTER TABLE context_essays DROP COLUMN doi;
ALTER TABLE historiography DROP COLUMN doi;
ALTER TABLE apologetics DROP COLUMN isbn;
ALTER TABLE apologetics DROP COLUMN isbn_key;
ALTER TABLE archaeological_sites DROP COLUMN pleiades_number;
ALTER TABLE map_labels DROP COLUMN pleiades_number;
ALTER TABLE resources DROP COLUMN pleiades_number;
