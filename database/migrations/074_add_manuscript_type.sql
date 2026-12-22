-- Need: the Manuscripts page colours each name by type, and no field holds the type.
-- Fix: add identifiers.manuscript_type and set it on the manuscripts in the
-- registry, matched by technical name. Judaean Desert finds are
-- 'dead-sea-scroll'. A papyrus codex is 'papyrus'. A row not named here stays
-- empty; the admin sets it in the Manuscripts editor.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the column from database/schema.sql.

ALTER TABLE identifiers ADD COLUMN manuscript_type TEXT
    CHECK (manuscript_type IS NULL OR manuscript_type IN ('codex', 'dead-sea-scroll', 'papyrus'));

UPDATE identifiers SET manuscript_type = 'codex'
WHERE manuscript_type IS NULL AND manuscript_number IN (
  'Add MS 43725',
  'Firkovich B 19 A',
  'Firkovich B 3',
  'Keter Aram Tsova',
  'Royal MS 1 D V-VIII',
  'Vat. gr. 1209'
);

UPDATE identifiers SET manuscript_type = 'papyrus'
WHERE manuscript_type IS NULL AND manuscript_number IN (
  'P. Bodmer II',
  'P. Bodmer XIV-XV',
  'P. Ryl. Gk. 457',
  'Rahlfs 2110',
  'Rahlfs 848',
  'Rahlfs 911',
  'Rahlfs 961',
  'Rahlfs 967',
  'Rahlfs W'
);

UPDATE identifiers SET manuscript_type = 'dead-sea-scroll'
WHERE manuscript_type IS NULL AND manuscript_number IN (
  '11Q1',
  '11Q5',
  '11Q7',
  '11Q8',
  '1QIsa-a',
  '1QpHab',
  '4Q11',
  '4Q14',
  '4Q174',
  '4Q252',
  '4Q29',
  '4Q36',
  '4Q44',
  '4Q51',
  '4Q80',
  '4Q81',
  '4Q83',
  '4Q84',
  '4Q85',
  '4Q94',
  '5/6HevPs',
  'Mur 88',
  'Rahlfs 943'
);
