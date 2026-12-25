-- Migration 118: merge the record Thaddaeus into Judas, son of James.
--
-- Need: the two are considered to be one person (Mark 3:18, Luke 6:16), and
-- the people records hold each person once.
--
-- Fix: Judas, son of James takes a comment that says so, the Bauckham book as a
-- source, any map pin or collection place of Thaddaeus, and Thaddaeus's arbor
-- card among the Twelve. The cards under its old arbor card move up one row and
-- its two neighbours there are linked. Then Thaddaeus is deleted. The foreign
-- keys remove its other rows, so foreign_keys must be on: the sqlite3 CLI
-- leaves it off. The next `npm run pages` removes the static page. Each step
-- needs the Thaddaeus record, so a second run changes nothing.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

PRAGMA foreign_keys = ON;

CREATE TEMP TABLE merge AS
SELECT old.id AS old_id, kept.id AS kept_id
FROM evidence AS old, evidence AS kept
WHERE old.slug = 'thaddaeus' AND old.gospel_category = 'people'
  AND kept.slug = 'judas-son-of-james' AND kept.gospel_category = 'people';

UPDATE evidence
SET description = json_insert(
        description,
        '$.blocks[#]',
        json('{"type":"paragraph","content":[{"type":"text","text":"Thaddaeus (Matthew 10:3, Mark 3:18) and Judas, son of James (Luke 6:16, Acts 1:13) are considered to be the same person."}]}')
    ),
    description_plain = description_plain || char(10, 10) || 'Thaddaeus (Matthew 10:3, Mark 3:18) and Judas, son of James (Luke 6:16, Acts 1:13) are considered to be the same person.'
WHERE id IN (SELECT kept_id FROM merge);

INSERT INTO mla_sources (mla_book_author, mla_book_title, mla_book_place_of_publication,
                         mla_book_publisher, mla_book_date, published_draft)
SELECT 'Bauckham, Richard', 'Jesus and the Eyewitnesses: The Gospels as Eyewitness Testimony',
       'Grand Rapids', 'Eerdmans', '2006', 1
FROM merge
WHERE NOT EXISTS (
    SELECT 1 FROM mla_sources
    WHERE mla_book_title = 'Jesus and the Eyewitnesses: The Gospels as Eyewitness Testimony'
);

INSERT OR IGNORE INTO evidence_mla_sources (evidence_id, mla_source_id, citation_order)
SELECT merge.kept_id, MIN(mla_sources.id), 0
FROM merge, mla_sources
WHERE mla_sources.mla_book_title = 'Jesus and the Eyewitnesses: The Gospels as Eyewitness Testimony'
GROUP BY merge.kept_id;

UPDATE OR IGNORE place_pins
SET evidence_id = (SELECT kept_id FROM merge)
WHERE evidence_id IN (SELECT old_id FROM merge);

UPDATE OR IGNORE collection_evidence
SET evidence_id = (SELECT kept_id FROM merge)
WHERE evidence_id IN (SELECT old_id FROM merge);

-- Close the gap the kept card leaves: join its neighbours and move the column up.
CREATE TEMP TABLE old_place AS
SELECT arbor_nodes.x, arbor_nodes.y
FROM arbor_nodes JOIN merge ON arbor_nodes.evidence_id = merge.kept_id;

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type)
SELECT above.source_id, below.target_id, 'leads_to'
FROM merge
JOIN arbor_edges AS above ON above.target_id = merge.kept_id
JOIN arbor_edges AS below ON below.source_id = merge.kept_id;

DELETE FROM arbor_edges
WHERE source_id IN (SELECT kept_id FROM merge)
   OR target_id IN (SELECT kept_id FROM merge);

UPDATE arbor_nodes
SET x = (SELECT card.x FROM arbor_nodes AS card JOIN merge ON card.evidence_id = merge.old_id),
    y = (SELECT card.y FROM arbor_nodes AS card JOIN merge ON card.evidence_id = merge.old_id)
WHERE evidence_id IN (
    SELECT kept_id FROM merge
    WHERE old_id IN (SELECT evidence_id FROM arbor_nodes)
);

UPDATE arbor_nodes
SET y = y - 130
WHERE EXISTS (
    SELECT 1 FROM old_place
    WHERE old_place.x = arbor_nodes.x AND arbor_nodes.y > old_place.y
)
AND EXISTS (SELECT 1 FROM merge WHERE old_id IN (SELECT evidence_id FROM arbor_nodes));

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT edge.source_id, merge.kept_id, edge.relationship_type, edge.sort_order
FROM merge JOIN arbor_edges AS edge ON edge.target_id = merge.old_id;

INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT merge.kept_id, edge.target_id, edge.relationship_type, edge.sort_order
FROM merge JOIN arbor_edges AS edge ON edge.source_id = merge.old_id;

DELETE FROM evidence WHERE id IN (SELECT old_id FROM merge);

DROP TABLE old_place;
DROP TABLE merge;
