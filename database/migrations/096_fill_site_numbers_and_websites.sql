-- Need: the published sites have no Israel Antiquities Authority (IAA) or
-- MEGA-Jordan numbers, some have no Pleiades number, and none has a website.
-- Fix: add the numbers from the IAA register, MEGA-Jordan and Pleiades, and link
-- them by slug. The IAA registers some Jerusalem digs only under a wider area, so
-- iaa_location holds the registered name. COALESCE and NOT EXISTS keep any value
-- already entered in the admin and make a second run change nothing.
-- Run: deploy.sh applies it once and records this filename.

DROP TABLE IF EXISTS temp.new_site_numbers;
CREATE TEMP TABLE new_site_numbers (slug TEXT, iaa_number TEXT, iaa_location TEXT, mega_jordan_number TEXT, external_url TEXT);
INSERT INTO new_site_numbers VALUES
    ('al-eizariya', '2977/0', 'El-''Eizariya', NULL, 'https://www.iaa.org.il/product-page/2928'),
    ('banias', '3945/0', 'Banias', NULL, 'https://www.iaa.org.il/product-page/3833'),
    ('bethsaida-el-araj-et-tell', '3842/0', 'Et-Tell', NULL, 'https://www.iaa.org.il/product-page/3736'),
    ('caesarea-maritima', '1338/0', 'Caesarea', NULL, 'https://www.iaa.org.il/product-page/1347'),
    ('capernaum', '3771/0', 'Capernaum', NULL, 'https://www.iaa.org.il/product-page/3667'),
    ('emmaus-nicopolis', '1922/0', '''Imwas', NULL, 'https://www.iaa.org.il/product-page/1914'),
    ('herodium', '2912/0', 'Herodium', NULL, 'https://www.iaa.org.il/product-page/2871'),
    ('hippos', '3892/0', 'Qal''at el-Hisn, Susita', NULL, 'https://www.iaa.org.il/product-page/3783'),
    ('hyrcania', '3210/0', 'El-Mird, Hyrcania', NULL, 'https://www.iaa.org.il/product-page/3140'),
    ('ketef-hinnom-jerusalem', '2871/0', 'Jerusalem, Ketef Hinnom', NULL, 'https://www.iaa.org.il/product-page/2834'),
    ('khirbet-qana', '3091/0', 'Khirbet Qana', NULL, 'https://www.iaa.org.il/product-page/3027'),
    ('magdala', '3589/0', 'Migdal', NULL, 'https://www.iaa.org.il/product-page/3499'),
    ('masada', '3201/0', 'Masada', NULL, 'https://www.iaa.org.il/product-page/3132'),
    ('mount-gerizim', '3008/0', 'Mount Gerizim', NULL, 'https://www.iaa.org.il/product-page/2952'),
    ('mount-zion', '2867/0', 'Jerusalem, Mount Zion', NULL, 'https://www.iaa.org.il/product-page/2830'),
    ('nazareth', '3089/0', 'Nazareth', NULL, 'https://www.iaa.org.il/product-page/3024'),
    ('sebastia', '2757/0', 'Samaria', NULL, 'https://www.iaa.org.il/product-page/2732'),
    ('sepphoris', '3039/0', 'Sepphoris', NULL, 'https://www.iaa.org.il/product-page/2981'),
    ('siloam-pool-and-stepped-street', '2922/0', 'Jerusalem, City of David', NULL, 'https://www.iaa.org.il/product-page/2880'),
    ('gethsemane', '2948/0', 'Jerusalem, Mount of Olives', NULL, 'https://www.iaa.org.il/product-page/2904'),
    ('holy-sepulchre', '2921/0', 'Jerusalem, Old City', NULL, 'https://www.iaa.org.il/product-page/2879'),
    ('pool-of-bethesda', '2921/0', 'Jerusalem, Old City', NULL, 'https://www.iaa.org.il/product-page/2879'),
    ('southern-temple-mount', '2921/0', 'Jerusalem, Old City', NULL, 'https://www.iaa.org.il/product-page/2879'),
    ('gadara', NULL, NULL, '2654', 'http://www.megajordan.org/Reports/SitePrint?maptype=Google+Satellite&gid=106&lang=en'),
    ('pella', NULL, NULL, '2705', 'http://www.megajordan.org/Reports/SitePrint?maptype=Google+Satellite&gid=156&lang=en'),
    ('gerasa', NULL, NULL, '58418', 'http://www.megajordan.org/Reports/SitePrint?maptype=Google+Satellite&gid=11035&lang=en');

INSERT INTO identifiers (iaa_number, iaa_location, mega_jordan_number, external_url, published_draft)
SELECT DISTINCT n.iaa_number, n.iaa_location, n.mega_jordan_number, n.external_url, 1
FROM temp.new_site_numbers n
WHERE EXISTS (SELECT 1 FROM archaeological_sites s WHERE s.slug = n.slug)
  AND NOT EXISTS (
    SELECT 1 FROM identifiers i
    WHERE i.iaa_number = n.iaa_number OR i.mega_jordan_number = n.mega_jordan_number);

INSERT OR IGNORE INTO site_identifiers (site_id, identifier_id, citation_order)
SELECT s.id, i.id,
    (SELECT COALESCE(MAX(j.citation_order) + 1, 0) FROM site_identifiers j WHERE j.site_id = s.id)
FROM temp.new_site_numbers n
JOIN archaeological_sites s ON s.slug = n.slug
JOIN identifiers i ON i.iaa_number = n.iaa_number OR i.mega_jordan_number = n.mega_jordan_number;

DROP TABLE temp.new_site_numbers;

-- This site is two groups of caves, and pleiades_number holds one value only.
INSERT INTO identifiers (pleiades_number, pleiades_name, external_url, published_draft)
SELECT c.number, c.name, 'https://pleiades.stoa.org/places/' || c.number, 1
FROM (SELECT '363078283' AS number, 'Cave of Letters' AS name
      UNION ALL SELECT '852629977', 'Wadi Murabba''at') c
WHERE EXISTS (SELECT 1 FROM archaeological_sites WHERE slug = 'judean-desert-caves-nahal-hever-wadi-murabbaat')
  AND NOT EXISTS (SELECT 1 FROM identifiers i WHERE i.pleiades_number = c.number);

INSERT OR IGNORE INTO site_identifiers (site_id, identifier_id, citation_order)
SELECT s.id, i.id,
    (SELECT COALESCE(MAX(j.citation_order) + 1, 0) FROM site_identifiers j WHERE j.site_id = s.id)
FROM archaeological_sites s JOIN identifiers i ON i.pleiades_number IN ('363078283', '852629977')
WHERE s.slug = 'judean-desert-caves-nahal-hever-wadi-murabbaat';

UPDATE archaeological_sites SET pleiades_number = COALESCE(pleiades_number, '697641') WHERE slug = 'al-maghtas';
UPDATE archaeological_sites SET pleiades_number = COALESCE(pleiades_number, '687923') WHERE slug = 'hyrcania';
UPDATE archaeological_sites SET pleiades_number = COALESCE(pleiades_number, '688011') WHERE slug = 'qumran-and-its-caves';
UPDATE archaeological_sites SET pleiades_number = COALESCE(pleiades_number, '252614720') WHERE slug = 'ketef-hinnom-jerusalem';
UPDATE archaeological_sites SET pleiades_number = COALESCE(pleiades_number, '678147') WHERE slug = 'mount-gerizim';

UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/herodium-park/') WHERE slug = 'herodium';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/mount-gerizim/') WHERE slug = 'mount-gerizim';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/tzipori-national-park/') WHERE slug = 'sepphoris';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/sussita-hippos-national-park/') WHERE slug = 'hippos';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/caesarea-national-park/') WHERE slug = 'caesarea-maritima';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/masada-national-park/') WHERE slug = 'masada';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/banias/') WHERE slug = 'banias';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://en.parks.org.il/reserve-park/qumran-park/') WHERE slug = 'qumran-and-its-caves';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.custodia.org/en/sanctuaries/capernaum/') WHERE slug = 'capernaum';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.custodia.org/en/sanctuaries/gethsemane-basilica-agony/') WHERE slug = 'gethsemane';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.custodia.org/en/sanctuaries/basilica-of-the-holy-sepulchre/') WHERE slug = 'holy-sepulchre';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.custodia.org/en/sanctuaries/bethany/') WHERE slug = 'al-eizariya';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.custodia.org/en/sanctuaries/nazareth-basilica-of-the-annunciation/') WHERE slug = 'nazareth';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://baptismsite.com/') WHERE slug = 'al-maghtas';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.bethsaida-julias.com/') WHERE slug = 'bethsaida-el-araj-et-tell';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.magdala.org/') WHERE slug = 'magdala';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.emmaus-nicopolis.org/english') WHERE slug = 'emmaus-nicopolis';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://cityofdavid.org.il/en/product/entrance-to-siloam-pool/') WHERE slug = 'siloam-pool-and-stepped-street';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://travelrova.co.il/language/en/the-archeological-garden-davidson-center-2/') WHERE slug = 'southern-temple-mount';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://tmsifting.org/en/') WHERE slug = 'temple-mount-sifting-project';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.pugetsound.edu/archaeology/khirbet-qana-project') WHERE slug = 'khirbet-qana';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://oxyrhynchus.site.ox.ac.uk/') WHERE slug = 'oxyrhynchus';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.lib.berkeley.edu/visit/bancroft/tebtunis-papyri') WHERE slug = 'tebtunis';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://lsa.umich.edu/kelsey/research/past-field-projects/karanis-egypt.html') WHERE slug = 'karanis';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://www.sydney.edu.au/arts/our-research/centres-institutes-and-groups/near-eastern-archaeology-foundation/pella-in-jordan.html') WHERE slug = 'pella';
UPDATE archaeological_sites SET website_url = COALESCE(website_url, 'https://jerash.visitjordan.com/en') WHERE slug = 'gerasa';
