-- Migration 071: Drop the unused map coordinates on evidence.
--
-- Need: no page or map reads evidence.map_x or evidence.map_y. A map
-- places its pins from map_pins, so the two admin inputs that filled
-- these columns had no effect.
--
-- Fix: drop both columns. No index, trigger or full-text index names them.
-- Stored values are lost and cannot be restored from the database itself.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot
-- guard DROP COLUMN with IF EXISTS, so only that runner may apply it:
-- deploy.sh records the filename in schema_migrations and applies it once.

ALTER TABLE evidence DROP COLUMN map_x;
ALTER TABLE evidence DROP COLUMN map_y;
