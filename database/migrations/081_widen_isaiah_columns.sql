-- Migration 081: More room between the Isaiah dots, and a place for two of them.
--
-- Need: the Isaiah chapter columns are 24 px apart and their dots touch, so one
-- dot is hard to pick out. Isaiah 40:3 and 53:1 have no stored offset, so they
-- wait in the default column among the others.
--
-- Fix: columns 40 px apart (0.4 per column) and dots 18 px apart up a column
-- (3600/78400 in stored units). Isaiah 40:3 goes in the free centre column,
-- between chapters 28 and 42. Isaiah 53:1 goes at the foot of the chapter 53
-- column, and the rest of that column moves up one place.
--
-- A dot moves only while it still has the column named here, so a dot that an
-- admin has dragged stays, and a second run changes nothing. The period must be
-- wide enough for the outer columns (MIN_PERIOD_PX in period-layout.js).
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/081_widen_isaiah_columns.sql

.bail on

BEGIN;

WITH isaiah_column(chapter, old_x, new_x) AS (
    VALUES (7, -1.68, -2.8), (8, -1.44, -2.4), (9, -1.2, -2.0), (11, -0.96, -1.6),
           (26, -0.72, -1.2), (27, -0.48, -0.8), (28, -0.24, -0.4), (42, 0.24, 0.4),
           (53, 0.48, 0.8), (55, 0.72, 1.2), (58, 0.96, 1.6), (59, 1.2, 2.0),
           (61, 1.44, 2.4), (62, 1.68, 2.8)
)
UPDATE evidence
SET timeline_offset_x = isaiah_column.new_x,
    timeline_offset_y = (
        ROUND(timeline_offset_y * 78400 / 2400)
        -- Chapter 53 makes room for 53:1 below it.
        - (isaiah_column.chapter = 53 AND EXISTS (
              SELECT 1 FROM evidence AS unplaced
              WHERE unplaced.primary_verse = 'Isaiah 53:1' AND unplaced.timeline_offset_x IS NULL
          ))
    ) * 3600.0 / 78400
FROM isaiah_column
WHERE evidence.timeline_period = 'OldTestamentIsaiah'
  AND evidence.primary_verse LIKE 'Isaiah %'
  AND CAST(substr(evidence.primary_verse, 8) AS INTEGER) = isaiah_column.chapter
  AND ABS(evidence.timeline_offset_x - isaiah_column.old_x) < 0.001;

UPDATE evidence
SET timeline_offset_x = CASE primary_verse WHEN 'Isaiah 40:3' THEN 0 ELSE 0.8 END,
    timeline_offset_y = -3600.0 / 78400
WHERE timeline_period = 'OldTestamentIsaiah'
  AND primary_verse IN ('Isaiah 40:3', 'Isaiah 53:1')
  AND timeline_offset_x IS NULL
  AND timeline_offset_y IS NULL;

COMMIT;
