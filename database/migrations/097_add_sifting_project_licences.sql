-- Need: the Temple Mount Sifting Project page gives no official number.
-- Fix: add its excavation licence numbers to the description, and link the
-- journal report that states them. A licence permits a dig and does not identify
-- a place, so iaa_number stays empty. The description shows as plain text, so the
-- report is an identifier, which the page shows as a link. The WHERE clauses keep
-- a description edited in the admin and make a second run change nothing.
-- Run: deploy.sh applies it once and records this filename.

UPDATE archaeological_sites
SET description = 'Jerusalem. Israel Antiquities Authority excavation licences for 2018–2019: G-12/2018 and G-42/2019.'
WHERE slug = 'temple-mount-sifting-project'
  AND COALESCE(description, '') IN ('', 'Jerusalem.');

INSERT INTO identifiers (title, external_url, published_draft)
SELECT 'Preliminary report, Hadashot Arkheologiyot 133 (2021)',
       'https://hadashot.iaa.org.il/Report_Detail_Eng.aspx?id=25963', 1
WHERE EXISTS (SELECT 1 FROM archaeological_sites WHERE slug = 'temple-mount-sifting-project')
  AND NOT EXISTS (
    SELECT 1 FROM identifiers
    WHERE external_url = 'https://hadashot.iaa.org.il/Report_Detail_Eng.aspx?id=25963');

INSERT OR IGNORE INTO site_identifiers (site_id, identifier_id, citation_order)
SELECT s.id, i.id,
    (SELECT COALESCE(MAX(j.citation_order) + 1, 0) FROM site_identifiers j WHERE j.site_id = s.id)
FROM archaeological_sites s
JOIN identifiers i ON i.external_url = 'https://hadashot.iaa.org.il/Report_Detail_Eng.aspx?id=25963'
WHERE s.slug = 'temple-mount-sifting-project';
