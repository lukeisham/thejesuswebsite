-- Need: the Judean Desert caves page has Pleiades numbers but no Israel
-- Antiquities Authority (IAA) site number.
-- Fix: add the IAA number for Nahal Hever and link it by slug. The IAA registers
-- the wadi under its Arabic name, Wadi Khabra, and one number covers all its
-- caves. No IAA number was found for Wadi Murabba'at, so iaa_location names the
-- half of the page that the number identifies. NOT EXISTS and OR IGNORE make a
-- second run change nothing.
-- Run: deploy.sh applies it once and records this filename.

INSERT INTO identifiers (iaa_number, iaa_location, external_url, published_draft)
SELECT '3183/0', 'Wadi Khabra, Nahal Hever', 'https://www.iaa.org.il/product-page/3115', 1
WHERE EXISTS (SELECT 1 FROM archaeological_sites WHERE slug = 'judean-desert-caves-nahal-hever-wadi-murabbaat')
  AND NOT EXISTS (SELECT 1 FROM identifiers WHERE iaa_number = '3183/0');

INSERT OR IGNORE INTO site_identifiers (site_id, identifier_id, citation_order)
SELECT s.id, i.id,
    (SELECT COALESCE(MAX(j.citation_order) + 1, 0) FROM site_identifiers j WHERE j.site_id = s.id)
FROM archaeological_sites s JOIN identifiers i ON i.iaa_number = '3183/0'
WHERE s.slug = 'judean-desert-caves-nahal-hever-wadi-murabbaat';
