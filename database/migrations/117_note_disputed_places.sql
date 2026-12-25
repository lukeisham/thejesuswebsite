-- Need: the records for the Gerasene, Caesarea Philippi and Machaerus scenes
-- do not say why the site places each scene where it does, and the sources
-- name no place or name a disputed one.
-- Fix: append one paragraph block to each record's description JSON, and the
-- same text after a blank line to description_plain, as a save leaves them.
-- Each record is keyed on slug. A row that already holds the paragraph is
-- skipped, so running this file twice changes nothing.
-- Run: deploy.sh applies it once and records this filename.

UPDATE evidence
SET description = json_insert(
        description,
        '$.blocks[#]',
        json('{"type":"paragraph","content":[{"type":"text","text":"Mark 5:1 reads Gerasenes and Matthew 8:28 reads Gadarenes, and some manuscripts read Gergesenes. The site places the scene at Gergesa."}]}')
    ),
    description_plain = description_plain || char(10, 10) || 'Mark 5:1 reads Gerasenes and Matthew 8:28 reads Gadarenes, and some manuscripts read Gergesenes. The site places the scene at Gergesa.'
WHERE slug IN ('unnamed-demoniac-of-the-gerasenes', 'unnamed-second-demoniac-of-the-gadarenes')
  AND instr(description, 'The site places the scene at Gergesa.') = 0;

UPDATE evidence
SET description = json_insert(
        description,
        '$.blocks[#]',
        json('{"type":"paragraph","content":[{"type":"text","text":"Mark 9:17 does not name a place. The site places the scene at Caesarea Philippi, following the Robertson harmony of the Gospels."}]}')
    ),
    description_plain = description_plain || char(10, 10) || 'Mark 9:17 does not name a place. The site places the scene at Caesarea Philippi, following the Robertson harmony of the Gospels.'
WHERE slug IN ('unnamed-boy-with-an-unclean-spirit', 'unnamed-father-of-the-boy-with-an-unclean-spirit')
  AND instr(description, 'Mark 9:17 does not name a place.') = 0;

UPDATE evidence
SET description = json_insert(
        description,
        '$.blocks[#]',
        json('{"type":"paragraph","content":[{"type":"text","text":"Mark 6:14-29 does not name a place. The site places the scene at Machaerus, following Josephus, Jewish Antiquities 18.5.2."}]}')
    ),
    description_plain = description_plain || char(10, 10) || 'Mark 6:14-29 does not name a place. The site places the scene at Machaerus, following Josephus, Jewish Antiquities 18.5.2.'
WHERE slug IN ('herodias', 'unnamed-daughter-of-herodias', 'unnamed-executioner-of-john-the-baptist')
  AND instr(description, 'Mark 6:14-29 does not name a place.') = 0;
