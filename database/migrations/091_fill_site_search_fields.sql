-- Need: the published sites have no location, country, periods or finds, so
-- the search on the Sites page finds nothing.
-- Fix: fill them, with the Pleiades numbers that were confirmed. COALESCE keeps
-- any value already entered in the admin.
-- Run: deploy.sh applies it once and records this filename.

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Bethany'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,byzantine'),
    find_types = COALESCE(find_types, 'artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '156668177')
WHERE slug = 'al-eizariya';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'East bank of the Jordan'),
    country = COALESCE(country, 'Jordan'),
    periods = COALESCE(periods, 'early-roman,byzantine'),
    find_types = COALESCE(find_types, 'buildings')
WHERE slug = 'al-maghtas';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Golan Heights'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678324')
WHERE slug = 'banias';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'North shore of the Sea of Galilee'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'iron-age,hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678065')
WHERE slug = 'bethsaida-el-araj-et-tell';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Coast'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678401')
WHERE slug = 'caesarea-maritima';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Galilee'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678231')
WHERE slug = 'capernaum';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Ayalon Valley'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,buildings'),
    pleiades_number = COALESCE(pleiades_number, '687891')
WHERE slug = 'emmaus-nicopolis';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Umm Qais'),
    country = COALESCE(country, 'Jordan'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678142')
WHERE slug = 'gadara';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerash'),
    country = COALESCE(country, 'Jordan'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678158')
WHERE slug = 'gerasa';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Mount of Olives, Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,byzantine'),
    find_types = COALESCE(find_types, 'buildings')
WHERE slug = 'gethsemane';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Ginosar, Sea of Galilee'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman'),
    find_types = COALESCE(find_types, 'artefacts')
WHERE slug = 'ginosar-boat';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'South of Bethlehem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,byzantine'),
    find_types = COALESCE(find_types, 'artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '687916')
WHERE slug = 'herodium';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'East of the Sea of Galilee (Golan Heights)'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678185')
WHERE slug = 'hippos';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'buildings')
WHERE slug = 'holy-sepulchre';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Judean Desert'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,byzantine'),
    find_types = COALESCE(find_types, 'manuscripts,inscriptions,buildings')
WHERE slug = 'hyrcania';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jericho'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman'),
    find_types = COALESCE(find_types, 'artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '687917')
WHERE slug = 'jericho-palaces';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Judean Desert'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,late-roman'),
    find_types = COALESCE(find_types, 'manuscripts,artefacts')
WHERE slug = 'judean-desert-caves-nahal-hever-wadi-murabbaat';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Faiyum'),
    country = COALESCE(country, 'Egypt'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman'),
    find_types = COALESCE(find_types, 'manuscripts,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '736932')
WHERE slug = 'karanis';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'iron-age,persian,byzantine'),
    find_types = COALESCE(find_types, 'manuscripts,inscriptions,artefacts,buildings')
WHERE slug = 'ketef-hinnom-jerusalem';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Galilee'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'artefacts,buildings')
WHERE slug = 'khirbet-qana';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'East of the Dead Sea'),
    country = COALESCE(country, 'Jordan'),
    periods = COALESCE(periods, 'hellenistic,early-roman'),
    find_types = COALESCE(find_types, 'buildings'),
    pleiades_number = COALESCE(pleiades_number, '697700')
WHERE slug = 'machaerus';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Sea of Galilee'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678272')
WHERE slug = 'magdala';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Judean Desert, by the Dead Sea'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,byzantine'),
    find_types = COALESCE(find_types, 'manuscripts,inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '687968')
WHERE slug = 'masada';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Samaria'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'persian,hellenistic,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,buildings')
WHERE slug = 'mount-gerizim';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'iron-age,early-roman,byzantine'),
    find_types = COALESCE(find_types, 'artefacts,buildings')
WHERE slug = 'mount-zion';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Galilee'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'iron-age,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678299')
WHERE slug = 'nazareth';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'El-Bahnasa'),
    country = COALESCE(country, 'Egypt'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'manuscripts,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '736983')
WHERE slug = 'oxyrhynchus';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jordan Valley'),
    country = COALESCE(country, 'Jordan'),
    periods = COALESCE(periods, 'bronze-age,iron-age,hellenistic,early-roman,byzantine'),
    find_types = COALESCE(find_types, 'artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678326')
WHERE slug = 'pella';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'buildings')
WHERE slug = 'pool-of-bethesda';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'North-west shore of the Dead Sea'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'iron-age,hellenistic,early-roman'),
    find_types = COALESCE(find_types, 'manuscripts,inscriptions,artefacts,buildings')
WHERE slug = 'qumran-and-its-caves';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Sarafand'),
    country = COALESCE(country, 'Lebanon'),
    periods = COALESCE(periods, 'bronze-age,iron-age'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678374')
WHERE slug = 'sarepta';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Samaria'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'iron-age,persian,hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678370')
WHERE slug = 'sebastia';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Galilee'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678387')
WHERE slug = 'sepphoris';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Coast'),
    country = COALESCE(country, 'Lebanon'),
    periods = COALESCE(periods, 'bronze-age,iron-age,persian,hellenistic,early-roman'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '678393')
WHERE slug = 'sidon';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'early-roman,byzantine'),
    find_types = COALESCE(find_types, 'buildings')
WHERE slug = 'siloam-pool-and-stepped-street';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'iron-age,early-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts,buildings')
WHERE slug = 'southern-temple-mount';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Faiyum'),
    country = COALESCE(country, 'Egypt'),
    periods = COALESCE(periods, 'hellenistic,early-roman'),
    find_types = COALESCE(find_types, 'manuscripts,buildings'),
    pleiades_number = COALESCE(pleiades_number, '737072')
WHERE slug = 'tebtunis';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Jerusalem'),
    country = COALESCE(country, 'Israel'),
    periods = COALESCE(periods, 'bronze-age,iron-age,persian,hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'inscriptions,artefacts')
WHERE slug = 'temple-mount-sifting-project';

UPDATE archaeological_sites SET
    location = COALESCE(location, 'Coast'),
    country = COALESCE(country, 'Lebanon'),
    periods = COALESCE(periods, 'bronze-age,iron-age,persian,hellenistic,early-roman,late-roman,byzantine'),
    find_types = COALESCE(find_types, 'buildings'),
    pleiades_number = COALESCE(pleiades_number, '678437')
WHERE slug = 'tyre';
