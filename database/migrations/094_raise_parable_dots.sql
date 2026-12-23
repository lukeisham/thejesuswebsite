-- Migration 094: Move the parable dots up with the Parables box.
--
-- Need: the Parables box on the timeline sat just above the spine. The box now
-- starts 40px higher (.timeline-parables in pages/timeline.css), and its dots
-- are placed by stored offsets, so they must rise by the same distance.
--
-- Fix: lower each of the five row offsets of migration 093 by 0.10204, which is
-- 40px (offset x 392 = pixels from the spine).
--
-- A dot that was moved by hand holds another offset and is left alone. No new
-- offset is an old one, so a second run changes nothing.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/094_raise_parable_dots.sql

.bail on

BEGIN;

WITH raised(old_y, y) AS (
    VALUES
    (-0.16327, -0.26531),
    (-0.13265, -0.23469),
    (-0.10204, -0.20408),
    (-0.07143, -0.17347),
    (-0.04082, -0.14286)
)
UPDATE evidence
SET timeline_offset_y = raised.y
FROM raised
WHERE evidence.slug LIKE 'parable-%'
  AND evidence.timeline_offset_y = raised.old_y;

COMMIT;
