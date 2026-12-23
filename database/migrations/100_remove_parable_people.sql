-- Migration 100: Remove the two parable characters from the people records.
--
-- Need: Lazarus the beggar and the rich man exist only in a parable
-- (Luke 16:19-31), and the People list holds no parable character.
--
-- Fix: delete both records. The foreign keys remove their People list rows,
-- so foreign_keys must be on: the sqlite3 CLI leaves it off. The next
-- `npm run pages` removes their static pages. A second run changes nothing.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

PRAGMA foreign_keys = ON;

DELETE FROM evidence
WHERE gospel_category = 'people'
  AND slug IN ('lazarus-the-beggar', 'unnamed-rich-man-at-whose-gate-lazarus-lay');
