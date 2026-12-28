-- Migration 165: Add the five people from Acts 1 and 2 to the arbor's People
-- lanes.
--
-- Need: five people records added on 2026-12-26 have no arbor links, so the
-- public arbor leaves them out: The Women Praying with the Apostles and The
-- Company of about 120 Believers (The Twelve and followers), and The Crowd,
-- The Mockers and The Three Thousand Baptised at Pentecost (Children and
-- others he met).
--
-- Fix: link each one after the last card of its lane, in the order of Acts:
-- Theophilus, then the women, then the company; the poor widow at the temple
-- treasury, then the crowd, the mockers and the three thousand. A link is
-- added only where its source has no other outgoing link, so no lane forks.
-- A record is found by its slug, a missing record is stepped over, and a
-- second run changes nothing.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

WITH pair (source_slug, target_slug) AS (
  VALUES
    ('theophilus', 'the-women-praying-with-the-apostles'),
    ('the-women-praying-with-the-apostles', 'the-company-of-about-120-believers'),
    ('unnamed-poor-widow-at-the-temple-treasury', 'the-crowd-at-pentecost'),
    ('the-crowd-at-pentecost', 'the-mockers-at-pentecost'),
    ('the-mockers-at-pentecost', 'the-three-thousand-baptised-at-pentecost')
)
INSERT OR IGNORE INTO arbor_edges (source_id, target_id, relationship_type, sort_order)
SELECT source.id, target.id, 'leads_to', 0
FROM pair
JOIN evidence AS source ON source.slug = pair.source_slug
JOIN evidence AS target ON target.slug = pair.target_slug
WHERE NOT EXISTS (
  SELECT 1 FROM arbor_edges AS other
  WHERE other.source_id = source.id AND other.target_id <> target.id
);
