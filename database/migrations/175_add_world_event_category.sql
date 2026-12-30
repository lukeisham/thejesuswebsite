-- Need: readers narrow the World Events list by subject.
-- Fix: give each event one of five categories. An event may have none.
-- Run: deploy.sh applies numbered migrations and records this filename.

ALTER TABLE world_events ADD COLUMN category TEXT CHECK (category IN ('war', 'empire', 'religion', 'thought', 'society'));
