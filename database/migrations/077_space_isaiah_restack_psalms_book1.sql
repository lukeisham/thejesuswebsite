-- Migration 077: Room between the Isaiah columns, one column for Psalms 1-41.
--
-- Need: the Isaiah chapter columns are 12 px apart, too close to pick out, and
-- Psalms 1-41 stands as two columns side by side above the line.
--
-- Fix: move each Isaiah dot twice as far from the period centre, so columns are
-- 24 px apart. Put the Psalms Book 1 dots in one column below the line, in the
-- same reading order (left column top to bottom, then the right one), at the
-- same 18 px spacing (3600/78400 in stored units).
--
-- Each row moves only while it still has the offsets named here, so a dot that
-- an admin has dragged stays, and a second run changes nothing.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/077_space_isaiah_restack_psalms_book1.sql

.bail on

BEGIN;

WITH isaiah_column(chapter, old_x) AS (
    VALUES (7, -0.84), (8, -0.72), (9, -0.6), (11, -0.48), (26, -0.36),
           (27, -0.24), (28, -0.12), (42, 0.12), (53, 0.24), (55, 0.36),
           (58, 0.48), (59, 0.6), (61, 0.72), (62, 0.84)
)
UPDATE evidence
SET timeline_offset_x = timeline_offset_x * 2
WHERE timeline_period = 'OldTestamentIsaiah'
  AND primary_verse LIKE 'Isaiah %'
  AND EXISTS (
      SELECT 1 FROM isaiah_column
      WHERE chapter = CAST(substr(evidence.primary_verse, 8) AS INTEGER)
        AND ABS(evidence.timeline_offset_x - old_x) < 0.001
  );

-- A dot's old height is 1 to 7 steps above the line. The left column (x = 0)
-- takes places 1-7 downwards, the right one (x = 0.12) places 8-14.
UPDATE evidence
SET timeline_offset_y =
        (8 - ROUND(-timeline_offset_y * 78400 / 3600)
           + CASE WHEN timeline_offset_x > 0.06 THEN 7 ELSE 0 END) * 3600.0 / 78400,
    timeline_offset_x = 0
WHERE timeline_period = 'OldTestamentPsalmsBook1'
  AND (ABS(timeline_offset_x) < 0.001 OR ABS(timeline_offset_x - 0.12) < 0.001)
  AND timeline_offset_y BETWEEN -0.33 AND -0.04
  AND ABS(-timeline_offset_y * 78400 / 3600 - ROUND(-timeline_offset_y * 78400 / 3600)) < 0.1;

COMMIT;
