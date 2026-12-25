-- Need: the record that pairs Isaiah 53:9 with 1 Peter 2:22 is titled after the
-- rich man's tomb, but the New Testament verse quotes "no deceit in his mouth".
-- Fix: retitle it. The resources_evidence_sync trigger copies the title to the
-- list rows. The slug stays, so the public address does not break. A title that
-- was edited since is left alone.
-- Run: deploy.sh applies numbered migrations and records this filename.

.bail on

UPDATE evidence
SET title = 'No deceit in his mouth'
WHERE slug = 'buried-in-a-rich-mans-tomb'
  AND title = 'Buried in a rich man''s tomb';
