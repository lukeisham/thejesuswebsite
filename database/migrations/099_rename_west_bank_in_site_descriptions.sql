-- Need: site descriptions name the territory "West Bank" on its own. The site
-- calls it "Judea-Samaria (West Bank)".
-- Fix: replace each whole description, matched exactly, so a description edited
-- since is left alone and a second run changes nothing. "Judea" and "Samaria"
-- before the old name fold into the new one.
-- Run: deploy.sh applies it once and records this filename.

UPDATE archaeological_sites SET description = 'Judea-Samaria (West Bank)'
WHERE description IN ('Judea, West Bank.', 'Samaria, West Bank.', 'West Bank.');

UPDATE archaeological_sites SET description = 'Israel and Judea-Samaria (West Bank).'
WHERE description = 'Israel and the West Bank.';
