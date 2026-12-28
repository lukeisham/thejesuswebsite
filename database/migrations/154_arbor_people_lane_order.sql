-- Migration 154: Order the People branch's links to match its lane names.
--
-- Need: the public arbor draws the chains under a branch head as lanes, top to
-- bottom, in the order of the head's links (frontend/assets/js/arbor/arbor-lanes.js),
-- and names them in the order of BRANCH_SUBHEADINGS
-- (frontend/assets/js/arbor/arbor-subheadings.js). The six links from "The
-- sceptre of Judah" all have sort order 0, so they come in the order they were
-- made, which is not the order of the names.
--
-- Fix: give each of the six links the sort order of its lane name. A record is
-- found by its slug, a missing record changes nothing, and a second run changes
-- nothing.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

WITH lane (slug, sort_order) AS (
  VALUES
    ('shepherd-of-my-people-israel', 0),
    ('i-will-declare-your-name-to-my-brothers', 1),
    ('offspring-of-abraham', 2),
    ('singing-to-gods-name-among-the-gentiles', 3),
    ('praise-from-childrens-mouths', 4),
    ('nations-raging-against-the-lords-anointed', 5)
)
UPDATE arbor_edges
SET sort_order = (
  SELECT lane.sort_order
  FROM lane
  JOIN evidence AS target ON target.slug = lane.slug
  WHERE target.id = arbor_edges.target_id
)
WHERE source_id = (SELECT id FROM evidence WHERE slug = 'the-sceptre-of-judah')
  AND target_id IN (
    SELECT target.id FROM lane JOIN evidence AS target ON target.slug = lane.slug
  );
