-- Need: the Ginosar boat has no official number. It is one object, so it has an
-- Israel Antiquities Authority (IAA) object number as well as the site number of
-- the place where it was found.
-- Fix: add one identifier for each and link them by slug. iaa_number holds site
-- numbers only, so the object number is a title, which the site page lists under
-- "Identifiers". NOT EXISTS and OR IGNORE make a second run change nothing.
-- Run: deploy.sh applies it once and records this filename.

INSERT INTO identifiers (iaa_number, iaa_location, external_url, published_draft)
SELECT '3622/0', 'Nahal Zalmon Estuary', 'https://www.iaa.org.il/product-page/3531', 1
WHERE EXISTS (SELECT 1 FROM archaeological_sites WHERE slug = 'ginosar-boat')
  AND NOT EXISTS (SELECT 1 FROM identifiers WHERE iaa_number = '3622/0');

INSERT INTO identifiers (title, external_url, published_draft)
SELECT 'IAA object 198819', 'https://www.iaa.org.il/product-page/37521', 1
WHERE EXISTS (SELECT 1 FROM archaeological_sites WHERE slug = 'ginosar-boat')
  AND NOT EXISTS (SELECT 1 FROM identifiers WHERE title = 'IAA object 198819');

INSERT OR IGNORE INTO site_identifiers (site_id, identifier_id, citation_order)
SELECT s.id, i.id,
    (SELECT COALESCE(MAX(j.citation_order) + 1, 0) FROM site_identifiers j WHERE j.site_id = s.id)
FROM archaeological_sites s JOIN identifiers i ON i.iaa_number = '3622/0'
WHERE s.slug = 'ginosar-boat';

INSERT OR IGNORE INTO site_identifiers (site_id, identifier_id, citation_order)
SELECT s.id, i.id,
    (SELECT COALESCE(MAX(j.citation_order) + 1, 0) FROM site_identifiers j WHERE j.site_id = s.id)
FROM archaeological_sites s JOIN identifiers i ON i.title = 'IAA object 198819'
WHERE s.slug = 'ginosar-boat';
