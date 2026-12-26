-- Migration 124: Name the source of the parable pictures.
--
-- Need: the parable illustrations show no source line.
--
-- Fix: give their registered pictures the source as credit, where they have no
-- credit of their own. The details take it too, because the Pictures page
-- rebuilds the credit from them. A second run changes nothing.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

BEGIN;

UPDATE pictures
SET credit = 'Source: Gemini image generation.',
    details = CASE WHEN json_valid(details)
        THEN json_set(details, '$.holder', 'Source: Gemini image generation.')
        ELSE details END
WHERE trim(COALESCE(credit, '')) = ''
  AND (caption LIKE '%Illustration in a folk-story style.'
       OR image_path IN (SELECT image FROM evidence
                         WHERE image_caption LIKE '%Illustration in a folk-story style.'));

COMMIT;
