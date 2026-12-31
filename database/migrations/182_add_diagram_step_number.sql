-- Migration 182: Give a diagram part a place in the highlight sequence.
--
-- Need: a data diagram could mark parts, but not show them one at a time in an
-- order that the admin chooses.
--
-- Fix: add diagram_parts.step_number. NULL leaves the part out of the sequence.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- records the file name, so it runs once; SQLite has no ADD COLUMN IF NOT
-- EXISTS).

ALTER TABLE diagram_parts ADD COLUMN step_number INTEGER CHECK (step_number >= 1);
