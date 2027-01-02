-- SQLite schema for thejesuswebsite
-- The authoritative schema. deploy.sh builds a fresh database from it, and
-- api/tests/helpers/db.js builds each test database from it. A migration that
-- changes the structure changes this file in the same commit (MIG-4).
-- api/config.js turns foreign keys on for every connection (SQL-8).
--
-- To change the structure:
--   1. Add the next numbered file in database/migrations/.
--   2. Make the same change here. A new database runs no migration, so add here
--      each row and each changed value that the migration writes, too.
--   3. Add a new table to the Exposes list in setup/ARCHITECTURE/database.md,
--      or in the guide of the module that lets another module use it.
--   4. Run `npm test` in api/. guide-database.test.js compares the two routes.
--   5. After the deploy, run `node api/scripts/check-schema.js` on the server.
--
-- A new table keeps its indexes and triggers beside it, as the sites and
-- witnesses tables do. The indexes of the older tables are under INDEXES, after
-- COLLECTIONS JUNCTION. The full text search triggers come last among the
-- triggers, and the seed rows that use them come after.

-- =====================
-- MAIN TABLES
-- =====================

CREATE TABLE evidence (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,

    -- Core Content
    title               TEXT NOT NULL,
    slug                TEXT UNIQUE NOT NULL,
    description         TEXT,
    description_plain   TEXT,
    primary_verse       TEXT,
    secondary_verse     TEXT,
    image               TEXT,
    image_alt           TEXT,
    image_caption       TEXT,
    image_width         INTEGER,
    image_height        INTEGER,
    image_display_path  TEXT,
    thumbnail_path      TEXT,

    -- Categorization
    gospel_category     TEXT CHECK (gospel_category IN ('theme', 'events', 'parables', 'sermons', 'aphorisms', 'discourses', 'people', 'objects', 'places', 'miracles', 'ot-predictions', 'spiritual-entities')),

    -- api/models/evidence.model.js sets is_god whenever trinity_person is set,
    -- and the second CHECK of is_god refuses a row that breaks the pair. It sits
    -- on the column, so that DROP COLUMN is_god takes it too.
    trinity_person      TEXT CHECK (trinity_person IN ('father', 'son', 'holy-spirit')),
    is_god              INTEGER NOT NULL DEFAULT 0 CHECK (is_god IN (0, 1))
                                                   CHECK (trinity_person IS NULL OR is_god = 1),

    timeline_era        TEXT CHECK (timeline_era IN ('PreIncarnation', 'OldTestament', 'EarlyLife', 'Life', 'GalileeMinistry', 'JudeanMinistry', 'PassionWeek', 'Post-Passion')),

    timeline_period     TEXT CHECK (timeline_period IN (
                            'PreIncarnation',
                            'OldTestamentLaw', 'OldTestamentHistory', 'OldTestamentPsalmsBook1',
                            'OldTestamentPsalmsBook2', 'OldTestamentPsalmsBook3', 'OldTestamentPsalmsBook4',
                            'OldTestamentPsalmsBook5', 'OldTestamentIsaiah',
                            'OldTestamentMajorProphets', 'OldTestamentMinorProphets',
                            'EarlyLifeUnborn', 'EarlyLifeBirth', 'EarlyLifeInfancy', 'EarlyLifeChildhood',
                            'LifeTradie', 'LifeBaptism', 'LifeTemptation',
                            'GalileeCallingTwelve', 'GalileeSermonMount', 'GalileeMiraclesSea',
                            'GalileeTransfiguration',
                            'JudeanOutsideJudea', 'JudeanMissionSeventy', 'JudeanTeachingTemple',
                            'JudeanRaisingLazarus', 'JudeanFinalJourney',
                            'PassionPalmSunday', 'PassionMondayCleansing', 'PassionTuesdayTeaching',
                            'PassionWednesdaySilent', 'PassionMaundyThursday', 'PassionMaundyLastSupper',
                            'PassionMaundyGethsemane', 'PassionMaundyBetrayal',
                            'PassionFridaySanhedrin', 'PassionFridayCivilTrials',
                            'PassionFridayCrucifixionBegins', 'PassionFridayDarkness',
                            'PassionFridayDeath', 'PassionFridayBurial', 'PassionSaturdayWatch',
                            'PassionSundayResurrection', 'PostResurrectionAppearances',
                            'Ascension', 'OurResponse', 'ReturnOfJesus'
                        )),

    map_location        TEXT,

    timeline_offset_x   REAL,
    timeline_offset_y   REAL,

    -- Relationships & Metadata
    metadata_keywords   TEXT,
    -- Comma-separated keys of api/lib/ai-uses.js; NULL shows no AI declaration.
    ai_uses             TEXT DEFAULT 'search,spelling,analysis,generation',

    -- Publishing & Versioning
    published_draft     INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    version_update      INTEGER DEFAULT 1,

    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP,

    -- The People list heading of a person (api/lib/people-groups.js). Last, as
    -- migration 119 adds it to an upgraded database.
    people_group        TEXT CHECK (people_group IN ('family-and-birth', 'twelve-and-followers', 'healed', 'gentiles-and-samaritans', 'children-and-others', 'rulers-priests-and-trial')),

    -- The subcategory of an events record (api/lib/event-groups.js). Last, as
    -- migration 128 adds it to an upgraded database.
    event_group         TEXT CHECK (event_group IN ('birth-and-childhood', 'beginnings-of-ministry', 'great-galilean-ministry', 'training-of-the-twelve', 'later-judean-and-perean', 'last-ministry-in-jerusalem', 'in-the-shadow', 'arrest-trial-and-crucifixion', 'resurrection-and-ascension')),

    -- Which lists of the record had AI help (api/lib/ai-uses.js). Last, as
    -- migration 139 adds it to an upgraded database.
    ai_parts            TEXT
);

CREATE TABLE identifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    isbn TEXT,
    isbn_book_title TEXT,
    isbn_book_author TEXT,
    iaa_number TEXT,
    iaa_location TEXT,
    pleiades_number TEXT,
    pleiades_name TEXT,
    event_name TEXT,
    event_date TEXT,
    event_location TEXT,
    source_title TEXT,
    source_location TEXT,
    source_author TEXT,
    source_date TEXT,
    individual TEXT,
    individual_location TEXT,
    manuscript_number TEXT,
    manuscript_title TEXT,
    manuscript_location TEXT,
    -- Manuscript registry fields. Display date and start
    -- year come together, so a dated manuscript can never sort as undated;
    -- years are signed (BC negative) and never 0.
    manuscript_date_display TEXT
        CHECK (manuscript_date_display IS NULL OR trim(manuscript_date_display) <> ''),
    manuscript_date_start_year INTEGER
        CHECK (manuscript_date_start_year IS NULL
               OR (manuscript_date_start_year BETWEEN -3000 AND 2100
                   AND manuscript_date_start_year <> 0)),
    manuscript_date_end_year INTEGER
        CHECK (manuscript_date_end_year IS NULL
               OR (manuscript_date_end_year BETWEEN -3000 AND 2100
                   AND manuscript_date_end_year <> 0)),
    manuscript_description TEXT,
    manuscript_type TEXT
        CHECK (manuscript_type IS NULL OR manuscript_type IN ('codex', 'dead-sea-scroll', 'papyrus', 'commentary', 'scroll')),
    -- Normalised technical name, maintained by the models on every write;
    -- the partial unique index below makes duplicates impossible.
    manuscript_number_key TEXT,
    title TEXT,
    external_url TEXT,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    mega_jordan_number TEXT,
    eamena_number TEXT,
    viaf_number TEXT,
    chinese_historical_number TEXT,
    trismegistos_number TEXT,
    orcid_id TEXT,
    wikidata_id TEXT,
    trismegistos_person_number TEXT,
    lgpn_id TEXT,
    pir_reference TEXT,
    doi TEXT,
    -- Record IDs in the two image libraries. frontend/assets/js/utils/rich-text.js
    -- builds each address, and api/routes/manuscripts.js checks each shape.
    manuscript_csntm_id TEXT,
    manuscript_dss_id TEXT,
    -- Gregory-Aland number, stored as api/routes/manuscripts.js writes it (P52,
    -- 01, 33, L5), so the unique index below compares like with like.
    manuscript_ga_number TEXT,
    -- Numbers of inscriptions, papyri, coin types and Greek manuscripts.
    edh_id TEXT,
    edcs_id TEXT,
    phi_number TEXT,
    edr_id TEXT,
    edb_number TEXT,
    cil_reference TEXT,
    ig_reference TEXT,
    seg_reference TEXT,
    ae_reference TEXT,
    ldab_number TEXT,
    hgv_number TEXT,
    ddbdp_id TEXT,
    rpc_number TEXT,
    ric_reference TEXT,
    diktyon_id TEXT,
    CHECK ((manuscript_date_display IS NULL) = (manuscript_date_start_year IS NULL)),
    CHECK (manuscript_date_end_year IS NULL OR manuscript_date_start_year IS NOT NULL),
    CHECK (manuscript_date_end_year IS NULL
           OR manuscript_date_end_year >= manuscript_date_start_year)
);

-- Labelled webpage links for a manuscript, in the order the admin set.
-- external_url stays for non-manuscript identifiers.
CREATE TABLE identifier_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(identifier_id, url)
);

CREATE TABLE challenges (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                   TEXT UNIQUE NOT NULL,
    academic_popular       TEXT CHECK (academic_popular IN ('academic', 'popular')),
    challenge_title        TEXT,
    challenge_summary      TEXT,
    challenge_summary_plain  TEXT,
    challenge_body         TEXT,
    challenge_body_plain   TEXT,
    challenge_picture      TEXT,
    challenge_picture_alt     TEXT,
    challenge_picture_caption TEXT,
    challenge_rank_number  INTEGER,
    challenge_rank_pluses  INTEGER,
    challenge_rank_minuses INTEGER,
    published_draft        INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords      TEXT
);

CREATE TABLE responses (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    slug               TEXT UNIQUE NOT NULL,
    challenge_id       INTEGER REFERENCES challenges(id) ON DELETE CASCADE,
    response_title     TEXT,
    response_content   TEXT,
    response_content_plain  TEXT,
    response_author    TEXT,
    response_date      TEXT,
    response_publisher TEXT,
    response_headings  TEXT,
    published_draft    INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords  TEXT,
    two_column         INTEGER DEFAULT 0 CHECK (two_column IN (0, 1)),
    author_bio         TEXT,
    abstract           TEXT,
    strength           INTEGER CHECK (strength IS NULL OR strength BETWEEN 1 AND 5),
    response_thumbnail     TEXT,
    response_thumbnail_alt TEXT,
    ai_uses TEXT,
    ai_parts TEXT,
    created_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
    CHECK (published_draft = 0 OR challenge_id IS NOT NULL)
);

CREATE TABLE context_essays (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    slug             TEXT UNIQUE NOT NULL,
    essay_title      TEXT,
    essay_content    TEXT,
    essay_content_plain  TEXT,
    essay_author     TEXT,
    essay_date       TEXT,
    essay_publisher  TEXT,
    essay_headings   TEXT,
    published_draft  INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords TEXT,
    two_column       INTEGER DEFAULT 0 CHECK (two_column IN (0, 1)),
    author_bio       TEXT,
    abstract         TEXT,
    essay_thumbnail     TEXT,
    essay_thumbnail_alt TEXT,
    ai_uses TEXT,
    ai_parts TEXT,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE blog_posts (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                 TEXT UNIQUE NOT NULL,
    blog_title           TEXT,
    blog_date            TEXT,
    blog_content         TEXT,
    blog_content_plain   TEXT,
    hero_image           TEXT,
    hero_image_alt       TEXT,
    blog_thumbnail       TEXT,
    blog_thumbnail_alt   TEXT,
    -- No admin page writes it and no query reads it. It stays because
    -- existing rows hold values.
    landing_page_display INTEGER DEFAULT 0,
    published_draft      INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords    TEXT,
    ai_uses TEXT,
    ai_parts TEXT,
    created_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at           DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE historiography (
    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                  TEXT UNIQUE NOT NULL,
    essay_title           TEXT,
    essay_content         TEXT,
    essay_content_plain   TEXT,
    essay_author          TEXT,
    essay_date            TEXT,
    essay_publisher       TEXT,
    essay_headings        TEXT,
    published_draft       INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords     TEXT,
    two_column            INTEGER DEFAULT 0 CHECK (two_column IN (0, 1)),
    author_bio            TEXT,
    abstract              TEXT,
    historiography_period TEXT CHECK (historiography_period IN (
                              'early-church',
                              'medieval',
                              'reformation-early-modern',
                              'enlightenment-old-quest',
                              'no-quest-period-of-silence',
                              'second-quest-new-quest',
                              'third-quest',
                              'contemporary'
                          )),
    period_sort_order     INTEGER DEFAULT 0,
    historiography_thumbnail     TEXT,
    historiography_thumbnail_alt TEXT,
    created_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE mla_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mla_website_title TEXT,
    mla_website_url TEXT,
    mla_website_date TEXT,
    mla_website_author TEXT,
    mla_website_publisher TEXT,
    mla_book_title TEXT,
    mla_book_author TEXT,
    mla_book_place_of_publication TEXT,
    mla_book_publisher TEXT,
    mla_book_date TEXT,
    mla_book_page_reference TEXT,
    mla_journal_article_author TEXT,
    mla_journal_article_title TEXT,
    mla_journal_title TEXT,
    mla_journal_volume TEXT,
    mla_journal_issue TEXT,
    mla_journal_date TEXT,
    mla_journal_page_reference TEXT
);

CREATE TABLE news_articles (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                   TEXT UNIQUE NOT NULL,
    news_article_title     TEXT,
    news_article_url       TEXT,
    news_article_date      TEXT,
    news_article_author    TEXT,
    news_article_publisher TEXT,
    news_article_thumbnail TEXT,
    news_article_thumbnail_alt TEXT,
    landing_page_display   INTEGER DEFAULT 0,
    published_draft        INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords      TEXT,
    news_article_archive_url TEXT
);

CREATE TABLE wikipedia_articles (
    id                                     INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                                   TEXT UNIQUE NOT NULL,
    wikipedia_article_title                TEXT,
    wikipedia_article_url                  TEXT,
    -- The URL the scoring import last matched this row on. Set on insert and filled for
    -- legacy rows. Never written by the admin, so an edited wikipedia_article_url
    -- does not make the next import insert a duplicate or purge the row.
    wikipedia_import_url                   TEXT,
    wikipedia_article_latest_revision_date TEXT,
    wikipedia_article_rank_number          INTEGER,
    wikipedia_rank_pluses                  INTEGER,
    wikipedia_rank_minuses                 INTEGER,
    published_draft                        INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    metadata_keywords                      TEXT,
    -- When the row was uploaded to this website (NOT the Wikipedia article's own
    -- revision date). Set once at creation, never touched again.
    created_at                             DATETIME DEFAULT CURRENT_TIMESTAMP,
    -- When this row's signal contributions were last (re-)imported from
    -- scoring-export.json. Set on both insert and update by the scoring
    -- importer — unlike created_at, this changes every time scores are
    -- refreshed. Drives the "Scores last updated" line on the public list.
    scored_at                              DATETIME
);

-- One row per (article, signal). `signal_key`
-- matches keys in the static SIGNAL_DICTIONARY (frontend/assets/js/utils/wikipedia-signals.js).
-- `contribution` is points earned (negative for negative signals); `cap` is that
-- signal's max magnitude for this article (also negative for negative signals).
CREATE TABLE wikipedia_article_signals (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    wikipedia_article_id INTEGER NOT NULL REFERENCES wikipedia_articles(id) ON DELETE CASCADE,
    signal_key           TEXT NOT NULL,
    contribution         INTEGER NOT NULL DEFAULT 0,
    cap                  INTEGER NOT NULL,
    UNIQUE(wikipedia_article_id, signal_key)
);

CREATE TABLE collections (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    slug            TEXT UNIQUE NOT NULL,
    title           TEXT NOT NULL,
    description     TEXT,
    -- description is a rich-text document; the shadow holds its words.
    description_plain  TEXT,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    kind            TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('page', 'slideshow')),
    -- The words on the contents card and in the MCP list.
    summary         TEXT
);

-- Singleton table (CHECK (id = 1)) holding global site-branding metadata:
-- title, description, and default OG image fallback. Read by page-generator.js
-- and the frontend site-meta.js patcher; written from admin/settings.
CREATE TABLE site_settings (
    id          INTEGER PRIMARY KEY CHECK (id = 1),
    title       TEXT NOT NULL DEFAULT 'The Jesus Website',
    description TEXT NOT NULL DEFAULT 'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting about 300 historical data points from the four gospels.',
    og_image    TEXT
);

-- Seed the singleton row so a fresh database (deploy.sh applying schema.sql)
-- always has a row for site-settings.model.js to read — deploy.sh marks
-- migration files as already-applied on a fresh DB without running them.
INSERT INTO site_settings (id, title, description, og_image)
VALUES (
    1,
    'The Jesus Website',
    'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting 747 historical data points from the four gospels and the book of Acts.',
    'https://thejesuswebsite.org/assets/images/jesus_walking_on_water.jpg'
);

CREATE TABLE resources (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    list_key             TEXT NOT NULL CHECK (list_key IN (
                             'sermons-and-sayings', 'parables', 'objects', 'people', 'sites',
                             'ot-verses', 'ot-predictions', 'internal-witnesses', 'external-witnesses', 'places',
                             'world-events', 'miracles', 'events', 'apologetics',
                             'manuscripts', 'sources', 'spiritual-entities'
                         )),
    resource_title       TEXT NOT NULL,
    resource_url         TEXT,
    resource_description TEXT,
    -- No write path sets these three: the Places list takes its number and maps
    -- from the place record. resource.model.js selects them by name, so they
    -- must match what migrations 069 and 070 add to an upgraded database.
    biblical_name        TEXT,
    map_keys             TEXT,
    sort_order           INTEGER,
    published_draft      INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    in_holding_pen       INTEGER NOT NULL DEFAULT 0 CHECK (in_holding_pen IN (0, 1)),
    item_type            TEXT NOT NULL DEFAULT 'item' CHECK (item_type IN ('item', 'subheading')),
    -- Set on a row made from an evidence record. resources_evidence_sync below
    -- then keeps its title, URL and publish state equal to the record's.
    evidence_id          INTEGER REFERENCES evidence(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_resources_holding_pen ON resources (in_holding_pen);
-- One row for each record in each list. Also serves the cascade and the sync trigger.
CREATE UNIQUE INDEX idx_resources_evidence_list ON resources (evidence_id, list_key)
    WHERE evidence_id IS NOT NULL;

CREATE TABLE maps (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    map_key     TEXT UNIQUE NOT NULL,
    map_name    TEXT NOT NULL,
    description TEXT,
    image_path  TEXT
);

-- deploy.sh marks every migration as applied on a new database without running
-- it, so the rows that migration 020 inserts (and the image paths that later
-- migrations set) must come from here. INSERT OR IGNORE keeps re-runs safe.
INSERT OR IGNORE INTO maps (map_key, map_name, description, image_path) VALUES
  ('roman-empire', 'Roman Empire', 'The Roman Empire in the first century AD, showing the broader Mediterranean context of the New Testament.', '/assets/images/maps/roman-empire.svg?v=9'),
  ('levant',       'The Levant',  'The Levant region during the first century, covering the areas of ancient Israel, Syria, and surrounding territories.', '/assets/images/maps/levant.svg?v=12'),
  ('judea',        'Judea',       'The region of Judea during the time of Jesus, including key locations like Jerusalem, Bethlehem, and Jericho.', '/assets/images/maps/judea.svg?v=11'),
  ('galilee',      'Galilee',     'The region of Galilee, where Jesus spent most of his ministry, including Capernaum, Nazareth, and the Sea of Galilee.', '/assets/images/maps/galilee.svg?v=10'),
  ('jerusalem',    'Jerusalem',   'A first-century plan of Jerusalem showing the Temple Mount, First and Second Walls, Kidron and Hinnom Valleys, Mount of Olives, and the districts of the Upper City, Lower City, and City of David.', '/assets/images/maps/jerusalem.svg?v=14');

-- The names the map art writes. They are fixed: the site edits their names and
-- Pleiades number, and only a migration adds, removes or moves one.
CREATE TABLE IF NOT EXISTS map_labels (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    popular_name       TEXT NOT NULL COLLATE NOCASE,
    bible_name         TEXT,
    first_century_name TEXT,
    lat                REAL NOT NULL,
    lng                REAL NOT NULL,
    position_certainty TEXT NOT NULL CHECK (position_certainty IN ('sure', 'likely', 'doubtful')),
    map_keys           TEXT NOT NULL,
    modern_name        TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_map_labels_popular_name ON map_labels (popular_name);

-- The identifiers of a label: its Pleiades number.
CREATE TABLE IF NOT EXISTS map_label_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    map_label_id   INTEGER NOT NULL REFERENCES map_labels(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (map_label_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_map_label_identifiers_identifier ON map_label_identifiers (identifier_id);

-- One pin for each evidence record, shown on every map in map_keys. The primary
-- key is the record, and deleting the record removes its pin.
CREATE TABLE IF NOT EXISTS place_pins (
    evidence_id INTEGER PRIMARY KEY REFERENCES evidence(id) ON DELETE CASCADE,
    lat         REAL NOT NULL,
    lng         REAL NOT NULL,
    map_keys    TEXT NOT NULL
);

-- =====================
-- ARCHAEOLOGICAL SITES
-- =====================

CREATE TABLE IF NOT EXISTS archaeological_sites (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    slug            TEXT UNIQUE NOT NULL,
    title           TEXT NOT NULL,
    description     TEXT,
    modern_name     TEXT,
    latitude        REAL CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    longitude       REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    excavation_dates TEXT,
    excavators      TEXT,
    main_finds      TEXT,
    image           TEXT,
    image_alt       TEXT,
    -- The place record for the same location. Deleting that record keeps the site.
    evidence_id     INTEGER REFERENCES evidence(id) ON DELETE SET NULL,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    location        TEXT,
    country         TEXT,
    -- Comma-joined values that api/models/site.model.js lists.
    periods         TEXT,
    find_types      TEXT,
    -- The page of the body that runs, digs or publishes the site.
    website_url     TEXT
);

CREATE INDEX IF NOT EXISTS idx_archaeological_sites_published ON archaeological_sites (published_draft, title);
CREATE INDEX IF NOT EXISTS idx_archaeological_sites_evidence ON archaeological_sites (evidence_id);

CREATE TABLE IF NOT EXISTS site_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    site_id        INTEGER NOT NULL REFERENCES archaeological_sites(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (site_id, identifier_id)
);

CREATE INDEX IF NOT EXISTS idx_site_identifiers_identifier ON site_identifiers (identifier_id);

CREATE TRIGGER IF NOT EXISTS archaeological_sites_updated_at
AFTER UPDATE ON archaeological_sites
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE archaeological_sites SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE archaeological_sites_fts USING fts5(
    title, description, modern_name, location,
    content='archaeological_sites', content_rowid='id'
);
CREATE TRIGGER archaeological_sites_fts_ai AFTER INSERT ON archaeological_sites BEGIN
    INSERT INTO archaeological_sites_fts(rowid, title, description, modern_name, location)
    VALUES (new.id, new.title, new.description, new.modern_name, new.location);
END;
CREATE TRIGGER archaeological_sites_fts_ad AFTER DELETE ON archaeological_sites BEGIN
    INSERT INTO archaeological_sites_fts(archaeological_sites_fts, rowid, title, description, modern_name, location)
    VALUES ('delete', old.id, old.title, old.description, old.modern_name, old.location);
END;
CREATE TRIGGER archaeological_sites_fts_au AFTER UPDATE ON archaeological_sites
WHEN NEW.title IS NOT OLD.title
   OR NEW.description IS NOT OLD.description
   OR NEW.modern_name IS NOT OLD.modern_name
   OR NEW.location IS NOT OLD.location
BEGIN
    INSERT INTO archaeological_sites_fts(archaeological_sites_fts, rowid, title, description, modern_name, location)
    VALUES ('delete', old.id, old.title, old.description, old.modern_name, old.location);
    INSERT INTO archaeological_sites_fts(rowid, title, description, modern_name, location)
    VALUES (new.id, new.title, new.description, new.modern_name, new.location);
END;

-- =====================
-- WITNESSES
-- =====================

CREATE TABLE IF NOT EXISTS witnesses (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Fixed after creation: the code's prefix states it.
    witness_type      TEXT NOT NULL CHECK (witness_type IN ('internal', 'external')),
    -- IW-001 or EW-001. api/models/witness.model.js takes it from witness_counters.
    witness_code      TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    author            TEXT,
    -- Signed years, negative for BC. date_label is what readers see.
    date_from         INTEGER,
    date_to           INTEGER,
    date_label        TEXT,
    original_language TEXT,
    reference         TEXT,
    source_url        TEXT,
    image             TEXT,
    image_alt         TEXT,
    published_draft   INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    original_url      TEXT,
    original_holder   TEXT,
    original_kind     TEXT NOT NULL DEFAULT 'earliest-copy' CHECK (original_kind IN ('earliest-copy', 'original')),
    CHECK (date_from IS NULL OR date_to IS NULL OR date_to >= date_from)
);

CREATE INDEX IF NOT EXISTS idx_witnesses_list ON witnesses (witness_type, published_draft, date_from, title);

-- The texts of a witness that this site hosts, one of each kind.
CREATE TABLE IF NOT EXISTS witness_texts (
    witness_id  INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('passage', 'full')),
    body        TEXT NOT NULL,
    body_plain  TEXT NOT NULL,
    -- Both are shown above the text, so a hosted text always states them.
    source_note TEXT NOT NULL,
    format_note TEXT NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (witness_id, kind)
);

-- A counter, not MAX(), so the code of a deleted witness is never given again.
CREATE TABLE IF NOT EXISTS witness_counters (
    witness_type TEXT PRIMARY KEY CHECK (witness_type IN ('internal', 'external')),
    last_number  INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO witness_counters (witness_type, last_number) VALUES
    ('internal', 0),
    ('external', 0);

CREATE TABLE IF NOT EXISTS witness_mla_sources (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    witness_id     INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    mla_source_id  INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (witness_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_witness_mla_sources_source ON witness_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS witness_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    witness_id     INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (witness_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_witness_identifiers_identifier ON witness_identifiers (identifier_id);

CREATE TABLE IF NOT EXISTS collection_witnesses (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    witness_id    INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    sort_order    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (collection_id, witness_id)
);
CREATE INDEX IF NOT EXISTS idx_collection_witnesses_witness ON collection_witnesses (witness_id);

CREATE TRIGGER IF NOT EXISTS witnesses_updated_at
AFTER UPDATE ON witnesses
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE witnesses SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE witnesses_fts USING fts5(
    title, description_plain, author,
    content='witnesses', content_rowid='id'
);
CREATE TRIGGER witnesses_fts_ai AFTER INSERT ON witnesses BEGIN
    INSERT INTO witnesses_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;
CREATE TRIGGER witnesses_fts_ad AFTER DELETE ON witnesses BEGIN
    INSERT INTO witnesses_fts(witnesses_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
END;

-- =====================
-- TIMELINE DATA
-- =====================

-- A counter, not MAX(), so the code of a deleted record is never given again.
CREATE TABLE IF NOT EXISTS timeline_data_counters (
    record_type TEXT PRIMARY KEY CHECK (record_type = 'timeline-data'),
    last_number INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO timeline_data_counters (record_type, last_number) VALUES ('timeline-data', 0);

CREATE TABLE IF NOT EXISTS timeline_data (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- TD-001. Taken from timeline_data_counters, and never changed.
    td_code           TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    author            TEXT,
    -- date_from and date_to date the item itself. Signed years, negative for BC.
    date_from         INTEGER,
    date_to           INTEGER,
    date_label        TEXT,
    original_language TEXT,
    reference         TEXT,
    source_url        TEXT,
    original_url      TEXT,
    original_holder   TEXT,
    original_kind     TEXT NOT NULL DEFAULT 'earliest-copy' CHECK (original_kind IN ('earliest-copy', 'original')),
    -- The years that the item supports.
    year_from         INTEGER,
    year_to           INTEGER,
    -- Records with one fact_key are one fact; a blank one is a fact of its own.
    fact_key          TEXT,
    weight            INTEGER NOT NULL DEFAULT 1 CHECK (weight > 0),
    note              TEXT,
    -- Set by promotion only (api/models/timeline-data.model.js).
    witness_id        INTEGER REFERENCES witnesses(id) ON DELETE SET NULL,
    published_draft   INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    CHECK (date_from IS NULL OR date_to IS NULL OR date_to >= date_from),
    CHECK (year_from IS NULL OR year_to IS NULL OR year_to >= year_from)
);
CREATE INDEX IF NOT EXISTS idx_timeline_data_list ON timeline_data (published_draft, date_from, title);
CREATE INDEX IF NOT EXISTS idx_timeline_data_fact ON timeline_data (fact_key);
CREATE INDEX IF NOT EXISTS idx_timeline_data_witness ON timeline_data (witness_id);

CREATE TABLE IF NOT EXISTS timeline_data_mla_sources (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    timeline_data_id INTEGER NOT NULL REFERENCES timeline_data(id) ON DELETE CASCADE,
    mla_source_id    INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order   INTEGER,
    UNIQUE (timeline_data_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_timeline_data_mla_sources_source ON timeline_data_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS timeline_data_identifiers (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    timeline_data_id INTEGER NOT NULL REFERENCES timeline_data(id) ON DELETE CASCADE,
    identifier_id    INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order   INTEGER,
    UNIQUE (timeline_data_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_timeline_data_identifiers_identifier ON timeline_data_identifiers (identifier_id);

CREATE TRIGGER IF NOT EXISTS timeline_data_updated_at
AFTER UPDATE ON timeline_data
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE timeline_data SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE IF NOT EXISTS timeline_data_fts USING fts5(
    title, description_plain, author,
    content='timeline_data', content_rowid='id'
);
CREATE TRIGGER IF NOT EXISTS timeline_data_fts_ai AFTER INSERT ON timeline_data BEGIN
    INSERT INTO timeline_data_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;
CREATE TRIGGER IF NOT EXISTS timeline_data_fts_ad AFTER DELETE ON timeline_data BEGIN
    INSERT INTO timeline_data_fts(timeline_data_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
END;
CREATE TRIGGER IF NOT EXISTS timeline_data_fts_au AFTER UPDATE ON timeline_data
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.author IS NOT OLD.author
BEGIN
    INSERT INTO timeline_data_fts(timeline_data_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
    INSERT INTO timeline_data_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;

-- =====================
-- APOLOGETICS AND WORLD EVENTS
-- =====================

-- A counter, not MAX(), so the code of a deleted record is never given again.
CREATE TABLE IF NOT EXISTS record_counters (
    record_type TEXT PRIMARY KEY CHECK (record_type IN ('apologetics', 'world-events')),
    last_number INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO record_counters (record_type, last_number) VALUES
    ('apologetics', 0),
    ('world-events', 0);

CREATE TABLE IF NOT EXISTS apologetics (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- AP-001. Taken from record_counters, and never changed.
    code              TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    author            TEXT,
    -- Signed years, negative for BC. date_label is what readers see.
    date_from         INTEGER,
    date_to           INTEGER,
    date_label        TEXT,
    original_language TEXT,
    reference         TEXT,
    source_url        TEXT,
    image             TEXT,
    image_alt         TEXT,
    published_draft   INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    CHECK (date_from IS NULL OR date_to IS NULL OR date_to >= date_from)
);

CREATE INDEX IF NOT EXISTS idx_apologetics_list ON apologetics (published_draft, date_from, title);

CREATE TABLE IF NOT EXISTS apologetic_mla_sources (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    apologetic_id  INTEGER NOT NULL REFERENCES apologetics(id) ON DELETE CASCADE,
    mla_source_id  INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (apologetic_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_apologetic_mla_sources_source ON apologetic_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS apologetic_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    apologetic_id  INTEGER NOT NULL REFERENCES apologetics(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (apologetic_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_apologetic_identifiers_identifier ON apologetic_identifiers (identifier_id);

CREATE TABLE IF NOT EXISTS collection_apologetics (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    apologetic_id INTEGER NOT NULL REFERENCES apologetics(id) ON DELETE CASCADE,
    sort_order    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (collection_id, apologetic_id)
);
CREATE INDEX IF NOT EXISTS idx_collection_apologetics_apologetic ON collection_apologetics (apologetic_id);

CREATE TRIGGER IF NOT EXISTS apologetics_updated_at
AFTER UPDATE ON apologetics
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE apologetics SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE apologetics_fts USING fts5(
    title, description_plain, author,
    content='apologetics', content_rowid='id'
);
CREATE TRIGGER apologetics_fts_ai AFTER INSERT ON apologetics BEGIN
    INSERT INTO apologetics_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;
CREATE TRIGGER apologetics_fts_ad AFTER DELETE ON apologetics BEGIN
    INSERT INTO apologetics_fts(apologetics_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
END;

CREATE TABLE IF NOT EXISTS world_events (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    -- WE-001. Taken from record_counters, and never changed.
    code              TEXT UNIQUE NOT NULL,
    slug              TEXT UNIQUE NOT NULL,
    title             TEXT NOT NULL,
    description       TEXT,
    description_plain TEXT,
    location          TEXT,
    -- Signed years, negative for BC. date_label is what readers see.
    date_from         INTEGER,
    date_to           INTEGER,
    date_label        TEXT,
    reference         TEXT,
    source_url        TEXT,
    image             TEXT,
    image_alt         TEXT,
    published_draft   INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    -- The globe on the public page. A radius shades a region; none marks a place.
    map_lat           REAL CHECK (map_lat BETWEEN -90 AND 90),
    map_lng           REAL CHECK (map_lng BETWEEN -180 AND 180),
    map_radius_km     INTEGER CHECK (map_radius_km BETWEEN 0 AND 5000),
    encyclopedia_url  TEXT,
    -- The subject choice of the World Events list.
    category          TEXT CHECK (category IN ('war', 'empire', 'religion', 'thought', 'society')),
    CHECK (date_from IS NULL OR date_to IS NULL OR date_to >= date_from)
);

CREATE INDEX IF NOT EXISTS idx_world_events_list ON world_events (published_draft, date_from, title);

CREATE TABLE IF NOT EXISTS world_event_mla_sources (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    world_event_id  INTEGER NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    mla_source_id  INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (world_event_id, mla_source_id)
);
CREATE INDEX IF NOT EXISTS idx_world_event_mla_sources_source ON world_event_mla_sources (mla_source_id);

CREATE TABLE IF NOT EXISTS world_event_identifiers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    world_event_id  INTEGER NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    identifier_id  INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    UNIQUE (world_event_id, identifier_id)
);
CREATE INDEX IF NOT EXISTS idx_world_event_identifiers_identifier ON world_event_identifiers (identifier_id);

CREATE TABLE IF NOT EXISTS collection_world_events (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    world_event_id INTEGER NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    sort_order    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (collection_id, world_event_id)
);
CREATE INDEX IF NOT EXISTS idx_collection_world_events_world_event ON collection_world_events (world_event_id);

CREATE TRIGGER IF NOT EXISTS world_events_updated_at
AFTER UPDATE ON world_events
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE world_events SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE VIRTUAL TABLE world_events_fts USING fts5(
    title, description_plain, location,
    content='world_events', content_rowid='id'
);
CREATE TRIGGER world_events_fts_ai AFTER INSERT ON world_events BEGIN
    INSERT INTO world_events_fts(rowid, title, description_plain, location)
    VALUES (new.id, new.title, new.description_plain, new.location);
END;
CREATE TRIGGER world_events_fts_ad AFTER DELETE ON world_events BEGIN
    INSERT INTO world_events_fts(world_events_fts, rowid, title, description_plain, location)
    VALUES ('delete', old.id, old.title, old.description_plain, old.location);
END;

-- =====================
-- PICTURES, AUTH & ANALYTICS
-- =====================

-- The canonical list of uploaded pictures. Record columns and figure
-- references keep holding the main path; this row holds the derivatives,
-- dimensions and canonical alt, caption and credit a per-use override may
-- replace. The content hash is indexed but not unique: duplicate files are
-- reported without merging, and dedupe picks the earliest row for a hash.
CREATE TABLE pictures (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    image_path    TEXT NOT NULL UNIQUE,
    thumb_path    TEXT,
    display_path  TEXT,
    width         INTEGER,
    height        INTEGER,
    alt           TEXT,
    caption       TEXT,
    credit        TEXT,
    details       TEXT,
    is_decorative INTEGER NOT NULL DEFAULT 0 CHECK (is_decorative IN (0, 1)),
    tags          TEXT,
    ai_uses       TEXT,
    content_hash  TEXT,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE credentials (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    credential_id  TEXT UNIQUE NOT NULL,
    public_key     TEXT NOT NULL,
    user_handle    TEXT NOT NULL,
    sign_count     INTEGER DEFAULT 0,
    last_used_at   TEXT,
    created_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at     DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_credentials_user_handle ON credentials(user_handle);

-- One pending invite per handle. Only the SHA-256 of the link token is stored,
-- so a copy of the database cannot be used to accept an invite.
CREATE TABLE editor_invites (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash  TEXT UNIQUE NOT NULL,
    user_handle TEXT UNIQUE NOT NULL,
    expires_at  TEXT NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- One signed-in admin browser (api/middleware/auth.js). Only the SHA-256 of the
-- cookie token is stored, so a copy of the database cannot be used to sign in.
-- Times are epoch milliseconds.
CREATE TABLE admin_sessions (
    token_hash    TEXT PRIMARY KEY,
    user_handle   TEXT NOT NULL,
    credential_id TEXT,
    created_at    INTEGER NOT NULL,
    expires_at    INTEGER NOT NULL
);

CREATE INDEX idx_admin_sessions_user_handle ON admin_sessions(user_handle);

-- The networks that the agent key works from, one row for each address family.
-- `tried` is the last refused address, which the owner can allow.
CREATE TABLE agent_network (
    family    INTEGER PRIMARY KEY CHECK (family IN (4, 6)),
    allowed   TEXT,
    tried     TEXT,
    tried_at  TEXT
);
CREATE INDEX idx_admin_sessions_credential_id ON admin_sessions(credential_id);
CREATE INDEX idx_admin_sessions_expires_at ON admin_sessions(expires_at);

-- Who last saved each content record. A separate table, so that no public read
-- of a content table can carry a sign-in name. created_by is NULL for a record
-- that was saved before it was made through the admin.
CREATE TABLE record_saves (
    record_type TEXT NOT NULL,
    record_id   INTEGER NOT NULL,
    created_by  TEXT,
    updated_by  TEXT NOT NULL,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (record_type, record_id)
);

CREATE INDEX idx_record_saves_updated_at ON record_saves (updated_at);

-- analytics and web_vitals are written and read only by
-- api/models/analytics.model.js, which also deletes their old rows.
CREATE TABLE analytics (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    page       TEXT NOT NULL,
    referrer   TEXT,
    user_agent TEXT,
    session_id TEXT,
    visited_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    device_type TEXT,
    browser    TEXT,
    os         TEXT,
    country    TEXT,
    is_bot      INTEGER DEFAULT 0,
    search_terms TEXT
);

-- One row for each measured page load. It holds no session, device or visitor
-- value, so a row cannot be tied to a person.
CREATE TABLE web_vitals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    page        TEXT NOT NULL,
    lcp_ms      REAL,
    cls         REAL,
    inp_ms      REAL,
    recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_web_vitals_recorded_at ON web_vitals (recorded_at);

CREATE TABLE geoip_blocks (
    network_start_ip INTEGER NOT NULL,
    network_end_ip   INTEGER NOT NULL,
    geoname_id       INTEGER,
    country_iso_code TEXT,
    country_name     TEXT
);

CREATE INDEX idx_geoip_start ON geoip_blocks (network_start_ip);

CREATE TABLE schema_migrations (
    filename   TEXT PRIMARY KEY,
    applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- =====================
-- SOURCE, LINK AND IDENTIFIER JUNCTIONS
-- =====================

-- Bibliography junctions (all point to mla_sources)
CREATE TABLE evidence_mla_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    mla_source_id INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(evidence_id, mla_source_id)
);

CREATE TABLE challenge_mla_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
    mla_source_id INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(challenge_id, mla_source_id)
);

CREATE TABLE response_mla_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    response_id INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
    mla_source_id INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(response_id, mla_source_id)
);

CREATE TABLE context_essay_mla_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    mla_source_id INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(context_essay_id, mla_source_id)
);

CREATE TABLE blog_post_mla_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    blog_post_id INTEGER NOT NULL REFERENCES blog_posts(id) ON DELETE CASCADE,
    mla_source_id INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(blog_post_id, mla_source_id)
);

CREATE TABLE historiography_mla_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    historiography_id INTEGER NOT NULL REFERENCES historiography(id) ON DELETE CASCADE,
    mla_source_id INTEGER NOT NULL REFERENCES mla_sources(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(historiography_id, mla_source_id)
);

-- Internal links - Evidence
CREATE TABLE evidence_links_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    target_evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    sort_order         INTEGER DEFAULT 0,
    created_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_evidence_id, target_evidence_id),
    CHECK (source_evidence_id <> target_evidence_id)
);

CREATE TABLE evidence_links_context (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_evidence_id       INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    target_context_essay_id  INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    sort_order               INTEGER DEFAULT 0,
    created_at               DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_evidence_id, target_context_essay_id)
);

-- Internal links - Responses
CREATE TABLE response_links_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_response_id INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
    target_evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    sort_order         INTEGER DEFAULT 0,
    created_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_response_id, target_evidence_id)
);

CREATE TABLE response_links_context (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_response_id      INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
    target_context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    sort_order              INTEGER DEFAULT 0,
    created_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_response_id, target_context_essay_id)
);

-- Internal links - Context Essays
CREATE TABLE context_essay_links_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    target_evidence_id      INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    sort_order              INTEGER DEFAULT 0,
    created_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_context_essay_id, target_evidence_id)
);

CREATE TABLE context_essay_links_context (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    target_context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    sort_order              INTEGER DEFAULT 0,
    created_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_context_essay_id, target_context_essay_id),
    CHECK (source_context_essay_id <> target_context_essay_id)
);

-- Internal links - Blog Posts
CREATE TABLE blog_post_links_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_blog_post_id INTEGER NOT NULL REFERENCES blog_posts(id) ON DELETE CASCADE,
    target_evidence_id  INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    sort_order          INTEGER DEFAULT 0,
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_blog_post_id, target_evidence_id)
);

CREATE TABLE blog_post_links_context (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_blog_post_id     INTEGER NOT NULL REFERENCES blog_posts(id) ON DELETE CASCADE,
    target_context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    sort_order              INTEGER DEFAULT 0,
    created_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_blog_post_id, target_context_essay_id)
);

-- Internal links - Historiography
CREATE TABLE historiography_links_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_historiography_id INTEGER NOT NULL REFERENCES historiography(id) ON DELETE CASCADE,
    target_evidence_id       INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    sort_order               INTEGER DEFAULT 0,
    created_at               DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_historiography_id, target_evidence_id)
);

CREATE TABLE historiography_links_context (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_historiography_id INTEGER NOT NULL REFERENCES historiography(id) ON DELETE CASCADE,
    target_context_essay_id  INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    sort_order               INTEGER DEFAULT 0,
    created_at               DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_historiography_id, target_context_essay_id)
);

-- Identifiers junctions
CREATE TABLE evidence_identifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(evidence_id, identifier_id)
);

CREATE TABLE challenge_identifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(challenge_id, identifier_id)
);

CREATE TABLE response_identifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    response_id INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(response_id, identifier_id)
);

CREATE TABLE context_essay_identifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(context_essay_id, identifier_id)
);

CREATE TABLE blog_post_identifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    blog_post_id INTEGER NOT NULL REFERENCES blog_posts(id) ON DELETE CASCADE,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(blog_post_id, identifier_id)
);

CREATE TABLE historiography_identifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    historiography_id INTEGER NOT NULL REFERENCES historiography(id) ON DELETE CASCADE,
    identifier_id INTEGER NOT NULL REFERENCES identifiers(id) ON DELETE CASCADE,
    citation_order INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(historiography_id, identifier_id)
);

-- =====================
-- BREAKOUT CHILD TABLES
-- =====================

CREATE TABLE response_breakouts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    response_id INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    title       TEXT,
    content     TEXT
);

CREATE TABLE essay_breakouts (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    sort_order       INTEGER NOT NULL DEFAULT 0,
    title            TEXT,
    content          TEXT
);

CREATE TABLE blog_breakouts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    blog_post_id INTEGER NOT NULL REFERENCES blog_posts(id) ON DELETE CASCADE,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    title        TEXT,
    content      TEXT
);

CREATE TABLE historiography_breakouts (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    historiography_id INTEGER NOT NULL REFERENCES historiography(id) ON DELETE CASCADE,
    sort_order        INTEGER NOT NULL DEFAULT 0,
    title             TEXT,
    content           TEXT
);

-- Footnote child tables. A body marker [fn:N] points to the footnote at list
-- position N (sort_order + 1), because replaceChildren() re-inserts rows on
-- every save and the row ids change.
CREATE TABLE essay_footnotes (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    context_essay_id INTEGER NOT NULL REFERENCES context_essays(id) ON DELETE CASCADE,
    sort_order       INTEGER NOT NULL DEFAULT 0,
    content          TEXT NOT NULL
);

CREATE TABLE response_footnotes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    response_id INTEGER NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    content     TEXT NOT NULL
);

CREATE TABLE historiography_footnotes (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    historiography_id INTEGER NOT NULL REFERENCES historiography(id) ON DELETE CASCADE,
    sort_order        INTEGER NOT NULL DEFAULT 0,
    content           TEXT NOT NULL
);

-- =====================
-- ARBOR DIAGRAM
-- =====================

CREATE TABLE arbor_edges (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id         INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    target_id         INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    relationship_type TEXT CHECK (relationship_type IN ('root', 'supports', 'leads_to', 'related')),
    sort_order        INTEGER DEFAULT 0,
    waypoints         TEXT,
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_id, target_id),
    CHECK (source_id <> target_id)
);

CREATE TABLE arbor_nodes (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    evidence_id   INTEGER UNIQUE NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    x             REAL NOT NULL,
    y             REAL NOT NULL,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER trg_arbor_nodes_updated_at
    AFTER UPDATE ON arbor_nodes
    FOR EACH ROW
    WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE arbor_nodes SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- =====================
-- MOBILE MULTI DIMENSIONAL DIAGRAM (MMDD)
-- =====================

-- api/models/mmdd.model.js alone reads and writes these tables. A record has one
-- position in each subfield that holds it, and a point holds one record within
-- its subfield. A position is local: the subfield's x, y, z places it in the
-- whole diagram. A link runs from parent (source) to child (target).
CREATE TABLE IF NOT EXISTS mmdd_subfields (
    key   TEXT PRIMARY KEY CHECK (key <> '' AND key NOT GLOB '*[^a-z0-9-]*'),
    title TEXT NOT NULL CHECK (trim(title) <> ''),
    x     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(x) = 'integer'),
    y     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(y) = 'integer'),
    z     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(z) = 'integer')
);

CREATE TABLE IF NOT EXISTS mmdd_nodes (
    evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    subfield    TEXT NOT NULL CHECK (subfield <> '' AND subfield NOT GLOB '*[^a-z0-9-]*'),
    x           INTEGER NOT NULL CHECK (typeof(x) = 'integer'),
    y           INTEGER NOT NULL CHECK (typeof(y) = 'integer'),
    z           INTEGER NOT NULL CHECK (typeof(z) = 'integer'),
    PRIMARY KEY (evidence_id, subfield),
    UNIQUE (subfield, x, y, z)
);

CREATE TABLE IF NOT EXISTS mmdd_links (
    source_id         INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    target_id         INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    relationship_type TEXT NOT NULL CHECK (relationship_type IN ('supports', 'leads_to', 'related')),
    PRIMARY KEY (source_id, target_id),
    CHECK (source_id <> target_id)
);

CREATE INDEX IF NOT EXISTS idx_mmdd_links_target ON mmdd_links (target_id);

-- A subfield's drawing, as the JSON that api/lib/mmdd-artwork.js accepts. It is
-- kept here so that an upload needs no deploy.
CREATE TABLE IF NOT EXISTS mmdd_artwork (
    subfield TEXT PRIMARY KEY REFERENCES mmdd_subfields(key) ON DELETE CASCADE,
    artwork  TEXT NOT NULL
);

-- One row. While public is 0, the public /mmdd routes answer 404.
CREATE TABLE IF NOT EXISTS mmdd_settings (
    id     INTEGER PRIMARY KEY CHECK (id = 1),
    public INTEGER NOT NULL DEFAULT 0 CHECK (public IN (0, 1))
);

INSERT OR IGNORE INTO mmdd_settings (id, public) VALUES (1, 0);

-- =====================
-- COLLECTIONS JUNCTION
-- =====================

CREATE TABLE collection_evidence (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    evidence_id   INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    sort_order    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(collection_id, evidence_id)
);

-- =====================
-- INDEXES
-- =====================

-- Evidence filters (used heavily in API queries)
CREATE INDEX idx_evidence_published        ON evidence (published_draft);
-- resource.model.js reads this public evidence subset; the partial index bounds its category scan.
CREATE INDEX IF NOT EXISTS idx_evidence_places_published ON evidence (id)
    WHERE gospel_category = 'places' AND published_draft = 1;
CREATE INDEX idx_evidence_timeline_era     ON evidence (timeline_era);
CREATE INDEX idx_evidence_timeline_period  ON evidence (timeline_period);
CREATE INDEX idx_evidence_map_location     ON evidence (map_location);
-- Published-content filters on other content tables
CREATE INDEX idx_blog_posts_published         ON blog_posts (published_draft, created_at);
CREATE INDEX idx_historiography_published     ON historiography (published_draft, period_sort_order, created_at);
CREATE INDEX idx_context_essays_published     ON context_essays (published_draft, created_at);
-- Admin lists sort every row by created_at with no WHERE clause
CREATE INDEX idx_blog_posts_created_at        ON blog_posts (created_at);
CREATE INDEX idx_context_essays_created_at    ON context_essays (created_at);
CREATE INDEX idx_responses_published          ON responses (published_draft, created_at);
CREATE INDEX idx_challenges_published         ON challenges (published_draft, academic_popular, challenge_rank_number);
CREATE INDEX idx_wikipedia_articles_published ON wikipedia_articles (published_draft, wikipedia_article_rank_number);
CREATE INDEX idx_collections_published        ON collections (published_draft, created_at);
CREATE INDEX idx_identifiers_published        ON identifiers (published_draft, id);
CREATE UNIQUE INDEX idx_identifiers_manuscript_number_key
    ON identifiers (manuscript_number_key)
    WHERE manuscript_number_key IS NOT NULL;
CREATE UNIQUE INDEX idx_identifiers_manuscript_ga_number
    ON identifiers (manuscript_ga_number)
    WHERE manuscript_ga_number IS NOT NULL;
CREATE INDEX idx_identifier_links_identifier_sort
    ON identifier_links (identifier_id, sort_order, id);
-- Chronological order for published manuscripts: undated last, then start
-- year, end year, id. The name tie-break between end year and id is a
-- small-table sort, not part of this index.
CREATE INDEX idx_identifiers_manuscript_chronology
    ON identifiers ((manuscript_date_start_year IS NULL),
                    manuscript_date_start_year, manuscript_date_end_year, id)
    WHERE published_draft = 1
      AND (manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL);
-- Resources listing
CREATE INDEX idx_resources_list_published_holding_sort ON resources (list_key, published_draft, in_holding_pen, sort_order, id);
-- Arbor edges
CREATE INDEX idx_arbor_edges_target        ON arbor_edges (target_id);

-- Responses per challenge
CREATE INDEX idx_responses_challenge_id     ON responses (challenge_id);

-- Historiography period grouping
CREATE INDEX idx_historiography_period     ON historiography (historiography_period);
-- Admin list sorts with no WHERE and mixed directions; the index must match both (see getAllAdmin()).
CREATE INDEX idx_historiography_admin_sort ON historiography (period_sort_order ASC, created_at DESC);

-- Ranking queries
CREATE INDEX idx_challenges_rank           ON challenges (challenge_rank_number);
CREATE INDEX idx_wikipedia_rank            ON wikipedia_articles (wikipedia_article_rank_number);
CREATE INDEX idx_wikipedia_articles_import_url ON wikipedia_articles (wikipedia_import_url);

-- Analytics dashboard queries
CREATE INDEX idx_analytics_visited_at      ON analytics (visited_at);
CREATE INDEX idx_analytics_is_bot          ON analytics (is_bot);
-- Composite index for getTopPagesWithTrend()'s per-page date-range JOIN.
CREATE INDEX idx_analytics_page_visited_at ON analytics (page, visited_at);
-- Picture grid sorts and metadata-gap filters, and the upload hash lookup
CREATE INDEX idx_pictures_created_at    ON pictures (created_at, id);
CREATE INDEX idx_pictures_content_hash  ON pictures (content_hash, id);
CREATE INDEX idx_pictures_file_name     ON pictures (replace(image_path, rtrim(image_path, replace(image_path, '/', '')), '') COLLATE NOCASE, id);
CREATE INDEX idx_pictures_missing_alt   ON pictures (created_at, id)
    WHERE is_decorative = 0 AND (alt IS NULL OR trim(alt) = '');
CREATE INDEX idx_pictures_missing_caption ON pictures (created_at, id)
    WHERE caption IS NULL OR trim(caption) = '';
CREATE INDEX idx_pictures_missing_credit  ON pictures (created_at, id)
    WHERE credit IS NULL OR trim(credit) = '';

-- Bibliography junctions (second FK not covered by UNIQUE index)
CREATE INDEX idx_evidence_mla_source       ON evidence_mla_sources (mla_source_id);
CREATE INDEX idx_challenge_mla_source      ON challenge_mla_sources (mla_source_id);
CREATE INDEX idx_response_mla_source       ON response_mla_sources (mla_source_id);
CREATE INDEX idx_essay_mla_source          ON context_essay_mla_sources (mla_source_id);
CREATE INDEX idx_blog_mla_source           ON blog_post_mla_sources (mla_source_id);
CREATE INDEX idx_historiography_mla_source ON historiography_mla_sources (mla_source_id);

-- Link tables (second FK not covered by UNIQUE index)
CREATE INDEX idx_evidence_links_target     ON evidence_links_evidence (target_evidence_id);
CREATE INDEX idx_evidence_links_ctx_target ON evidence_links_context (target_context_essay_id);
CREATE INDEX idx_response_links_ev_target  ON response_links_evidence (target_evidence_id);
CREATE INDEX idx_response_links_ctx_target ON response_links_context (target_context_essay_id);
CREATE INDEX idx_essay_links_ev_target     ON context_essay_links_evidence (target_evidence_id);
CREATE INDEX idx_essay_links_ctx_target    ON context_essay_links_context (target_context_essay_id);
CREATE INDEX idx_blog_links_ev_target      ON blog_post_links_evidence (target_evidence_id);
CREATE INDEX idx_blog_links_ctx_target     ON blog_post_links_context (target_context_essay_id);
CREATE INDEX idx_hist_links_ev_target      ON historiography_links_evidence (target_evidence_id);
CREATE INDEX idx_hist_links_ctx_target     ON historiography_links_context (target_context_essay_id);

-- Identifier junctions (second FK not covered by UNIQUE index)
CREATE INDEX idx_evidence_identifier       ON evidence_identifiers (identifier_id);
CREATE INDEX idx_challenge_identifier      ON challenge_identifiers (identifier_id);
CREATE INDEX idx_response_identifier       ON response_identifiers (identifier_id);
CREATE INDEX idx_essay_identifier          ON context_essay_identifiers (identifier_id);
CREATE INDEX idx_blog_identifier           ON blog_post_identifiers (identifier_id);
CREATE INDEX idx_historiography_identifier ON historiography_identifiers (identifier_id);

-- Breakout child tables
CREATE INDEX idx_response_breakouts        ON response_breakouts (response_id);
CREATE INDEX idx_essay_breakouts           ON essay_breakouts (context_essay_id);
CREATE INDEX idx_blog_breakouts            ON blog_breakouts (blog_post_id);
CREATE INDEX idx_historiography_breakouts  ON historiography_breakouts (historiography_id);

-- Footnote child tables
CREATE INDEX idx_essay_footnotes           ON essay_footnotes (context_essay_id);
CREATE INDEX idx_response_footnotes        ON response_footnotes (response_id);
CREATE INDEX idx_historiography_footnotes  ON historiography_footnotes (historiography_id);

-- Resource lists
CREATE INDEX idx_collection_evidence_evidence   ON collection_evidence (evidence_id);
CREATE INDEX idx_analytics_session_id      ON analytics (session_id);

-- =====================
-- FULL TEXT SEARCH
-- =====================
-- Body text is indexed through its plain-text shadow, so a document body
-- never puts JSON into the index or a search snippet. The models
-- maintain the shadow on every save.

CREATE VIRTUAL TABLE evidence_fts USING fts5(
    title, description_plain, primary_verse, metadata_keywords,
    content='evidence', content_rowid='id'
);

CREATE TRIGGER evidence_fts_ai AFTER INSERT ON evidence BEGIN
    INSERT INTO evidence_fts(rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description_plain, new.primary_verse, new.metadata_keywords);
END;
CREATE TRIGGER evidence_fts_ad AFTER DELETE ON evidence BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description_plain, old.primary_verse, old.metadata_keywords);
END;
-- NOTE: evidence_fts_au (AFTER UPDATE) is defined later, after the *_updated_at
-- triggers, so it fires last. See the "FTS SYNC (AFTER UPDATE)" section below.

CREATE VIRTUAL TABLE responses_fts USING fts5(
    response_title, response_content_plain, metadata_keywords,
    content='responses', content_rowid='id'
);

CREATE TRIGGER responses_fts_ai AFTER INSERT ON responses BEGIN
    INSERT INTO responses_fts(rowid, response_title, response_content_plain, metadata_keywords)
    VALUES (new.id, new.response_title, new.response_content_plain, new.metadata_keywords);
END;
CREATE TRIGGER responses_fts_ad AFTER DELETE ON responses BEGIN
    INSERT INTO responses_fts(responses_fts, rowid, response_title, response_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.response_title, old.response_content_plain, old.metadata_keywords);
END;
-- NOTE: responses_fts_au (AFTER UPDATE) is defined later, after the *_updated_at
-- triggers, so it fires last. See the "FTS SYNC (AFTER UPDATE)" section below.

CREATE VIRTUAL TABLE context_essays_fts USING fts5(
    essay_title, essay_content_plain, metadata_keywords,
    content='context_essays', content_rowid='id'
);

CREATE TRIGGER context_essays_fts_ai AFTER INSERT ON context_essays BEGIN
    INSERT INTO context_essays_fts(rowid, essay_title, essay_content_plain, metadata_keywords)
    VALUES (new.id, new.essay_title, new.essay_content_plain, new.metadata_keywords);
END;
CREATE TRIGGER context_essays_fts_ad AFTER DELETE ON context_essays BEGIN
    INSERT INTO context_essays_fts(context_essays_fts, rowid, essay_title, essay_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.essay_title, old.essay_content_plain, old.metadata_keywords);
END;
-- NOTE: context_essays_fts_au (AFTER UPDATE) is defined later, after the
-- *_updated_at triggers, so it fires last. See "FTS SYNC (AFTER UPDATE)" below.

CREATE VIRTUAL TABLE blog_posts_fts USING fts5(
    blog_title, blog_content_plain, metadata_keywords,
    content='blog_posts', content_rowid='id'
);

CREATE TRIGGER blog_posts_fts_ai AFTER INSERT ON blog_posts BEGIN
    INSERT INTO blog_posts_fts(rowid, blog_title, blog_content_plain, metadata_keywords)
    VALUES (new.id, new.blog_title, new.blog_content_plain, new.metadata_keywords);
END;
CREATE TRIGGER blog_posts_fts_ad AFTER DELETE ON blog_posts BEGIN
    INSERT INTO blog_posts_fts(blog_posts_fts, rowid, blog_title, blog_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.blog_title, old.blog_content_plain, old.metadata_keywords);
END;
-- NOTE: blog_posts_fts_au (AFTER UPDATE) is defined later, after the
-- *_updated_at triggers, so it fires last. See "FTS SYNC (AFTER UPDATE)" below.

CREATE VIRTUAL TABLE news_articles_fts USING fts5(
    news_article_title, news_article_author, news_article_publisher, metadata_keywords,
    content='news_articles', content_rowid='id'
);

CREATE TRIGGER news_articles_fts_ai AFTER INSERT ON news_articles BEGIN
    INSERT INTO news_articles_fts(rowid, news_article_title, news_article_author, news_article_publisher, metadata_keywords)
    VALUES (new.id, new.news_article_title, new.news_article_author, new.news_article_publisher, new.metadata_keywords);
END;
CREATE TRIGGER news_articles_fts_ad AFTER DELETE ON news_articles BEGIN
    INSERT INTO news_articles_fts(news_articles_fts, rowid, news_article_title, news_article_author, news_article_publisher, metadata_keywords)
    VALUES ('delete', old.id, old.news_article_title, old.news_article_author, old.news_article_publisher, old.metadata_keywords);
END;
-- NOTE: news_articles_fts_au (AFTER UPDATE) is defined later, after the
-- *_updated_at triggers, so it fires last. See "FTS SYNC (AFTER UPDATE)" below.

CREATE VIRTUAL TABLE resources_fts USING fts5(
    resource_title, resource_description,
    content='resources', content_rowid='id'
);

CREATE TRIGGER resources_fts_ai AFTER INSERT ON resources BEGIN
    INSERT INTO resources_fts(rowid, resource_title, resource_description)
    VALUES (new.id, new.resource_title, new.resource_description);
END;
CREATE TRIGGER resources_fts_ad AFTER DELETE ON resources BEGIN
    INSERT INTO resources_fts(resources_fts, rowid, resource_title, resource_description)
    VALUES ('delete', old.id, old.resource_title, old.resource_description);
END;
-- NOTE: resources_fts_au (AFTER UPDATE) is defined later, after the
-- *_updated_at triggers, so it fires last. See "FTS SYNC (AFTER UPDATE)" below.

-- =====================
-- TRIGGERS
-- =====================

-- updated_at: only fires when the caller did not explicitly set a new updated_at value,
-- preventing a redundant write on the auto-update itself.

-- Linked resource rows copy these three values, so that the public list, the
-- search and the counts read resources alone.
CREATE TRIGGER resources_evidence_sync
AFTER UPDATE OF title, slug, published_draft ON evidence
WHEN NEW.title IS NOT OLD.title
   OR NEW.slug IS NOT OLD.slug
   OR NEW.published_draft IS NOT OLD.published_draft
BEGIN
    UPDATE resources
    SET resource_title = NEW.title,
        resource_url = '/evidence/' || NEW.slug,
        published_draft = NEW.published_draft
    WHERE evidence_id = NEW.id;
END;

CREATE TRIGGER evidence_updated_at
AFTER UPDATE ON evidence
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE evidence SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER responses_updated_at
AFTER UPDATE ON responses
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE responses SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER context_essays_updated_at
AFTER UPDATE ON context_essays
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE context_essays SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER blog_posts_updated_at
AFTER UPDATE ON blog_posts
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE blog_posts SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER historiography_updated_at
AFTER UPDATE ON historiography
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE historiography SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER collections_updated_at
AFTER UPDATE ON collections
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE collections SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER credentials_updated_at
AFTER UPDATE ON credentials
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE credentials SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- =====================
-- FTS SYNC (AFTER UPDATE)
-- =====================
-- These AFTER UPDATE triggers keep the FTS5 external-content indexes in sync.
-- They MUST be defined AFTER the *_updated_at triggers above. SQLite fires
-- triggers of the same event in creation order, and each *_updated_at trigger
-- issues a SECOND UPDATE on the row (to bump updated_at). Under a strict
-- FTS5, if the FTS sync runs BEFORE that second UPDATE, the
-- external-content index is left inconsistent and the next write to an
-- otherwise-empty column fails with SQLITE_CORRUPT_VTAB ("database disk image is
-- malformed"). Defining these last makes them fire last, after updated_at has
-- settled, which keeps the index consistent.

CREATE TRIGGER evidence_fts_au AFTER UPDATE ON evidence
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.primary_verse IS NOT OLD.primary_verse
   OR NEW.metadata_keywords IS NOT OLD.metadata_keywords
BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description_plain, old.primary_verse, old.metadata_keywords);
    INSERT INTO evidence_fts(rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description_plain, new.primary_verse, new.metadata_keywords);
END;

CREATE TRIGGER responses_fts_au AFTER UPDATE ON responses
WHEN NEW.response_title IS NOT OLD.response_title
   OR NEW.response_content_plain IS NOT OLD.response_content_plain
   OR NEW.metadata_keywords IS NOT OLD.metadata_keywords
BEGIN
    INSERT INTO responses_fts(responses_fts, rowid, response_title, response_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.response_title, old.response_content_plain, old.metadata_keywords);
    INSERT INTO responses_fts(rowid, response_title, response_content_plain, metadata_keywords)
    VALUES (new.id, new.response_title, new.response_content_plain, new.metadata_keywords);
END;

CREATE TRIGGER context_essays_fts_au AFTER UPDATE ON context_essays
WHEN NEW.essay_title IS NOT OLD.essay_title
   OR NEW.essay_content_plain IS NOT OLD.essay_content_plain
   OR NEW.metadata_keywords IS NOT OLD.metadata_keywords
BEGIN
    INSERT INTO context_essays_fts(context_essays_fts, rowid, essay_title, essay_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.essay_title, old.essay_content_plain, old.metadata_keywords);
    INSERT INTO context_essays_fts(rowid, essay_title, essay_content_plain, metadata_keywords)
    VALUES (new.id, new.essay_title, new.essay_content_plain, new.metadata_keywords);
END;

CREATE TRIGGER blog_posts_fts_au AFTER UPDATE ON blog_posts
WHEN NEW.blog_title IS NOT OLD.blog_title
   OR NEW.blog_content_plain IS NOT OLD.blog_content_plain
   OR NEW.metadata_keywords IS NOT OLD.metadata_keywords
BEGIN
    INSERT INTO blog_posts_fts(blog_posts_fts, rowid, blog_title, blog_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.blog_title, old.blog_content_plain, old.metadata_keywords);
    INSERT INTO blog_posts_fts(rowid, blog_title, blog_content_plain, metadata_keywords)
    VALUES (new.id, new.blog_title, new.blog_content_plain, new.metadata_keywords);
END;

CREATE TRIGGER witnesses_fts_au AFTER UPDATE ON witnesses
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.author IS NOT OLD.author
BEGIN
    INSERT INTO witnesses_fts(witnesses_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
    INSERT INTO witnesses_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;

CREATE TRIGGER apologetics_fts_au AFTER UPDATE ON apologetics
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.author IS NOT OLD.author
BEGIN
    INSERT INTO apologetics_fts(apologetics_fts, rowid, title, description_plain, author)
    VALUES ('delete', old.id, old.title, old.description_plain, old.author);
    INSERT INTO apologetics_fts(rowid, title, description_plain, author)
    VALUES (new.id, new.title, new.description_plain, new.author);
END;

CREATE TRIGGER world_events_fts_au AFTER UPDATE ON world_events
WHEN NEW.title IS NOT OLD.title
   OR NEW.description_plain IS NOT OLD.description_plain
   OR NEW.location IS NOT OLD.location
BEGIN
    INSERT INTO world_events_fts(world_events_fts, rowid, title, description_plain, location)
    VALUES ('delete', old.id, old.title, old.description_plain, old.location);
    INSERT INTO world_events_fts(rowid, title, description_plain, location)
    VALUES (new.id, new.title, new.description_plain, new.location);
END;

CREATE TRIGGER news_articles_fts_au AFTER UPDATE ON news_articles
WHEN NEW.news_article_title IS NOT OLD.news_article_title
   OR NEW.news_article_author IS NOT OLD.news_article_author
   OR NEW.news_article_publisher IS NOT OLD.news_article_publisher
   OR NEW.metadata_keywords IS NOT OLD.metadata_keywords
BEGIN
    INSERT INTO news_articles_fts(news_articles_fts, rowid, news_article_title, news_article_author, news_article_publisher, metadata_keywords)
    VALUES ('delete', old.id, old.news_article_title, old.news_article_author, old.news_article_publisher, old.metadata_keywords);
    INSERT INTO news_articles_fts(rowid, news_article_title, news_article_author, news_article_publisher, metadata_keywords)
    VALUES (new.id, new.news_article_title, new.news_article_author, new.news_article_publisher, new.metadata_keywords);
END;

CREATE TRIGGER resources_fts_au AFTER UPDATE ON resources
WHEN NEW.resource_title IS NOT OLD.resource_title
   OR NEW.resource_description IS NOT OLD.resource_description
BEGIN
    INSERT INTO resources_fts(resources_fts, rowid, resource_title, resource_description)
    VALUES ('delete', old.id, old.resource_title, old.resource_description);
    INSERT INTO resources_fts(rowid, resource_title, resource_description)
    VALUES (new.id, new.resource_title, new.resource_description);
END;


-- One label for each name the map art writes, from map-places.js and
-- map-areas.js in api/scripts/map-places/. deploy.sh skips migrations on a new
-- database, so these rows come from here; guide-map-labels.test.js checks each
-- point against the registries.
CREATE TEMP TABLE map_label_seed (popular_name TEXT, lat REAL, lng REAL, pleiades_number TEXT, position_certainty TEXT, map_keys TEXT);
INSERT INTO map_label_seed (popular_name, lat, lng, pleiades_number, position_certainty, map_keys) VALUES
  ('Abel-beth-maachah', 33.25805, 35.58101, NULL, 'likely', 'galilee'),
  ('Abila', 32.68241, 35.8689, '677992', 'sure', 'galilee'),
  ('Abilene', 33.6046, 36.0296, '677994', 'sure', 'levant'),
  ('Achaia', 38.59158, 22.63756, '981502', 'likely', 'roman-empire'),
  ('Achzib', 33.04828, 35.10265, '678128', 'sure', 'galilee'),
  ('Acrabeta', 32.12722, 35.34285, '687820', 'sure', 'judea'),
  ('Adora', 31.50658, 35.02726, '687810', 'sure', 'judea'),
  ('Adriatic Sea', 42.47005, 16.45113, '1004', 'likely', 'roman-empire'),
  ('Aegean Sea', 38.91396, 24.91724, '560221', 'likely', 'roman-empire'),
  ('Africa', 32.5, 12.5, '981504', 'doubtful', 'roman-empire'),
  ('Akeldama (trad.)', 31.76841, 35.23288, NULL, 'likely', 'jerusalem'),
  ('Alexandria', 31.1825, 29.8965, '727070', 'sure', 'roman-empire'),
  ('Alexandrium', 32.0962, 35.46177, '688023', 'sure', 'judea'),
  ('Alpes', 46.58, 8.62, '783', 'likely', 'roman-empire'),
  ('Amathus', 32.28122, 35.61637, '678015', 'doubtful', 'judea'),
  ('Ancyra', 39.94379, 32.85933, '619103', 'sure', 'roman-empire'),
  ('Anti-Lebanon', 34, 36.5, '668192', 'sure', 'levant'),
  ('Antioch', 36.20066, 36.16532, '658381', 'sure', 'roman-empire,levant'),
  ('Antipatris', 32.10524, 34.93097, '687996', 'sure', 'judea'),
  ('Antonia', 31.78, 35.23417, NULL, 'sure', 'jerusalem'),
  ('Apenninus', 42.46917, 13.56556, '194039', 'likely', 'roman-empire'),
  ('Apollonia', 32.1964, 34.81076, '678025', 'sure', 'judea'),
  ('Aquileia', 45.76963, 13.37095, '187290', 'sure', 'roman-empire'),
  ('Aquitania', 43.38102, 0.43394, '981505', 'likely', 'roman-empire'),
  ('Arabia', 24.14901, 46.55154, '29475', 'sure', 'roman-empire'),
  ('Arbela', 32.81514, 35.48381, '678029', 'sure', 'galilee'),
  ('Archelais', 31.96941, 35.47298, '687831', 'sure', 'judea'),
  ('Arimathea', 32.02806, 35.01944, '688014', 'sure', 'judea'),
  ('Armenia', 38.74014, 42.16702, '874350', 'likely', 'roman-empire'),
  ('Arnon', 31.44757, 35.70002, '697634', 'sure', 'levant,judea'),
  ('Ashkelon', 31.66389, 34.54583, '687839', 'sure', 'levant,judea'),
  ('Asia', 38.46072, 27.7761, '981509', 'likely', 'roman-empire'),
  ('Athenae', 37.97185, 23.72674, '579885', 'sure', 'roman-empire'),
  ('Atlantic Ocean', 31.93705, -19.66568, '845', 'sure', 'roman-empire'),
  ('Atlas', 32.25232, -6.0336, '846', 'sure', 'roman-empire'),
  ('Auranitis', 32.66665, 36.73333, '678042', 'likely', 'levant'),
  ('Azotus', 31.7572, 34.6578, '687838', 'sure', 'judea'),
  ('Baetica', 37.5, -6, '981510', 'likely', 'roman-empire'),
  ('Bastarnae', 45.5, 28.5, '216728', 'doubtful', 'roman-empire'),
  ('Batanea', 32.8755, 36.20481, '678054', 'sure', 'levant'),
  ('Bay of Acre', 32.82306, 35.0239, NULL, 'likely', 'galilee'),
  ('Beersheba', 31.24472, 34.84083, '687846', 'sure', 'levant,judea'),
  ('Belgica', 50.71379, 6.53119, '981511', 'likely', 'roman-empire'),
  ('Berytus', 33.89859, 35.51124, '678060', 'sure', 'levant'),
  ('Beth-horon', 31.88583, 35.11417, '687857', 'sure', 'judea'),
  ('Beth-nimrah', 31.90911, 35.63872, '697642', 'likely', 'judea'),
  ('Beth-zur', 31.58938, 35.09416, '687859', 'sure', 'judea'),
  ('Bethany', 31.77166, 35.2559, '156668177', 'sure', 'judea'),
  ('Bethany beyond the Jordan', 31.83722, 35.55028, NULL, 'likely', 'judea'),
  ('Bethphage', 31.7772, 35.2508, NULL, 'likely', 'judea'),
  ('Dibon', 31.50224, 35.77657, '697654', 'sure', 'judea'),
  ('Gadora', 32.02234, 35.71699, '697665', 'likely', 'judea'),
  ('Heshbon', 31.80081, 35.80906, '697662', 'sure', 'judea'),
  ('Medeba', 31.71611, 35.79548, '697701', 'sure', 'judea'),
  ('Sychar', 32.21986, 35.29744, NULL, 'likely', 'judea'),
  ('Bethel', 31.92278, 35.24139, '260940008', 'likely', 'judea'),
  ('Bethlehem', 31.70431, 35.20764, '687856', 'sure', 'levant,judea'),
  ('Bethsaida', 32.91038, 35.63096, '678065', 'likely', 'levant,galilee'),
  ('Bezetha', 31.78334, 35.23299, NULL, 'doubtful', 'jerusalem'),
  ('Bithynia', 40.8121, 32.16492, '981512', 'likely', 'roman-empire'),
  ('Black Sea', 43.07869, 34.74255, '1224', 'sure', 'roman-empire'),
  ('BOSPORUS', 45.26, 37.04, NULL, 'likely', 'roman-empire'),
  ('Bostra', 32.52045, 36.4813, '678073', 'sure', 'levant'),
  ('Britannia', 53.826, -2.422, '20419', 'sure', 'roman-empire'),
  ('Brundisium', 40.63866, 17.94291, '442509', 'sure', 'roman-empire'),
  ('Burdigala', 44.8372, -0.57653, '138248', 'sure', 'roman-empire'),
  ('Byzantium', 41.0059, 28.97388, '520985', 'sure', 'roman-empire'),
  ('Cabul', 32.86833, 35.21139, '500223767', 'doubtful', 'galilee'),
  ('Caesarea', 32.5, 34.89167, '678401', 'sure', 'roman-empire,levant,judea'),
  ('Caesarea Philippi', 33.24611, 35.69333, '678324', 'sure', 'levant,galilee'),
  ('Callirrhoe', 31.59574, 35.55874, '697677', 'sure', 'judea'),
  ('Cana', 32.8222, 35.30269, '678220', 'doubtful', 'levant,galilee'),
  ('Capernaum', 32.88111, 35.575, '678231', 'sure', 'levant,galilee'),
  ('Cappadocia', 38.67056, 34.83917, '27698090', 'likely', 'roman-empire'),
  ('Carthago', 36.85306, 10.32306, '314921', 'sure', 'roman-empire'),
  ('Carthago Nova', 37.60279, -0.98795, '265849', 'sure', 'roman-empire'),
  ('Caucasus', 42.3898, 44.79414, '863766', 'likely', 'roman-empire'),
  ('Chatti', 50.8418, 8.7151, '108885', 'likely', 'roman-empire'),
  ('Chorazin', 32.91139, 35.56389, '678091', 'sure', 'galilee'),
  ('Cilicia', 37.03815, 34.18127, '981514', 'likely', 'roman-empire'),
  ('City of David', 31.7727, 35.2356, '714055238', 'likely', 'jerusalem'),
  ('Colchis', 42.20176, 42.45407, '863770', 'sure', 'roman-empire'),
  ('Corduba', 37.88468, -4.77917, '256128', 'sure', 'roman-empire'),
  ('Corinthus', 37.90579, 22.87874, '570182', 'sure', 'roman-empire'),
  ('Creta', 35.20612, 25.12506, '589748', 'likely', 'roman-empire'),
  ('Cyprus', 35, 33, '981516', 'sure', 'roman-empire,levant'),
  ('Cyrenaica', 33.05065, 21.67713, '981517', 'likely', 'roman-empire'),
  ('Cyrene', 32.82095, 21.85123, '373778', 'sure', 'roman-empire'),
  ('Dacia', 47.25896, 23.27518, '207065', 'likely', 'roman-empire'),
  ('Dalmatia', 43.53956, 16.48343, '981522', 'likely', 'roman-empire'),
  ('Damascus', 33.51111, 36.30639, '678106', 'sure', 'roman-empire,levant'),
  ('Dan', 33.249, 35.652, '678109', 'sure', 'galilee'),
  ('Danubius', 46.30884, 18.92274, '226577', 'sure', 'roman-empire'),
  ('Dead Sea', 31.51131, 35.48705, '697709', 'sure', 'levant,judea'),
  ('Decapolis', 32.38068, 35.73224, '678116', 'sure', 'levant,judea,galilee'),
  ('Dyrrachium', 41.31634, 19.44736, '481818', 'sure', 'roman-empire'),
  ('Egypt', 31.20144, 29.90977, '766', 'likely', 'roman-empire,levant'),
  ('Ekron', 31.7775, 34.85194, '687888', 'sure', 'judea'),
  ('Emerita', 38.91766, -6.34103, '256155', 'sure', 'roman-empire'),
  ('Emesa', 34.73766, 36.71932, '668261', 'sure', 'levant'),
  ('Emmaus', 31.8393, 34.98941, '687891', 'sure', 'judea'),
  ('En-gedi', 31.46147, 35.3925, '687893', 'sure', 'judea'),
  ('En-rogel', 31.76745, 35.23535, NULL, 'likely', 'jerusalem'),
  ('Endor', 32.64361, 35.39022, NULL, 'likely', 'galilee'),
  ('Ephesus', 37.93912, 27.3407, '599612', 'sure', 'roman-empire'),
  ('Ephraim', 31.95444, 35.30028, '687896', 'sure', 'judea'),
  ('Essene Gate', 31.77025, 35.22811, NULL, 'doubtful', 'jerusalem'),
  ('Euphrates', 35.66004, 39.37386, '912849', 'likely', 'roman-empire'),
  ('Gadara', 32.656, 35.67935, '678142', 'sure', 'levant,galilee'),
  ('Gades', 36.52928, -6.29312, '256177', 'sure', 'roman-empire'),
  ('Gaetulia', 35.52563, 5.18438, '334550', 'sure', 'roman-empire'),
  ('Galatia', 39.93381, 32.42744, '619161', 'sure', 'roman-empire'),
  ('Galilee', 32.75, 35.25, '678145', 'doubtful', 'levant'),
  ('Gamla', 32.9014, 35.73789, '678146', 'sure', 'galilee'),
  ('Garamantes', 26.54471, 13.06322, '354116', 'likely', 'roman-empire'),
  ('Garden Tomb', 31.78385, 35.22998, NULL, 'sure', 'jerusalem'),
  ('Gath-hepher', 32.73806, 35.31972, NULL, 'likely', 'galilee'),
  ('Gaulanitis', 33.00739, 35.82238, '678150', 'sure', 'levant,galilee'),
  ('Gaza', 31.504, 34.4644, '687902', 'sure', 'levant,judea'),
  ('Gennath Gate', 31.77692, 35.22869, NULL, 'doubtful', 'jerusalem'),
  ('Gennesaret', 32.86056, 35.50722, '678155', 'likely', 'galilee'),
  ('Gerasa', 32.27228, 35.8914, '678158', 'sure', 'levant,judea'),
  ('Gergesa', 32.82609, 35.65038, '678093', 'likely', 'galilee'),
  ('Germania', 52.5, 7.5, '20468', 'doubtful', 'roman-empire'),
  ('Gethsemane', 31.77942, 35.23943, NULL, 'sure', 'jerusalem'),
  ('Gezer', 31.85917, 34.91917, '687904', 'sure', 'judea'),
  ('Gibeon', 31.84745, 35.18335, '687900', 'sure', 'judea'),
  ('Gihon Spring', 31.77292, 35.23638, NULL, 'sure', 'jerusalem'),
  ('Ginae', 32.46185, 35.30246, '678163', 'sure', 'judea,galilee'),
  ('Gischala', 33.02472, 35.44831, '678165', 'sure', 'galilee'),
  ('Golgotha', 31.77844, 35.22975, NULL, 'likely', 'jerusalem'),
  ('Gophna', 31.96226, 35.21523, '687910', 'sure', 'judea'),
  ('Gortyna', 35.06211, 24.94694, '589796', 'sure', 'roman-empire'),
  ('Haemus', 42.7175, 24.91667, '216830', 'sure', 'roman-empire'),
  ('Harod', 32.54861, 35.35583, NULL, 'likely', 'galilee'),
  ('Hasmonean palace', 31.77614, 35.23206, NULL, 'doubtful', 'jerusalem'),
  ('Hazor', 33.01833, 35.56917, '779967430', 'sure', 'galilee'),
  ('Hebron', 31.52509, 35.10222, '687915', 'sure', 'levant,judea'),
  ('Heliopolis', 34.00638, 36.20385, '678179', 'sure', 'levant'),
  ('Herod''s Palace', 31.77608, 35.22804, NULL, 'sure', 'jerusalem'),
  ('Herodium', 31.66567, 35.24181, '687916', 'sure', 'judea'),
  ('Hill of Moreh', 32.61583, 35.36361, NULL, 'sure', 'galilee'),
  ('Hippicus, Phasael & Mariamne towers', 31.7761, 35.22803, '937349656', 'likely', 'jerusalem'),
  ('Hippos', 32.77856, 35.65982, '678185', 'sure', 'galilee'),
  ('Horns of Hattin', 32.8, 35.45944, NULL, 'sure', 'galilee'),
  ('Huldah Gates', 31.775944, 35.236611, NULL, 'sure', 'jerusalem'),
  ('Iberus', 42.00563, -1.50134, '246418', 'sure', 'roman-empire'),
  ('Idumea', 31.25, 34.75, '687927', 'doubtful', 'levant,judea'),
  ('Ionian Sea', 38.84541, 17.10639, '1046', 'likely', 'roman-empire'),
  ('Italia', 43.69415, 11.09495, '1052', 'likely', 'roman-empire'),
  ('Iturea', 33.70082, 35.94313, '678203', 'sure', 'levant'),
  ('Jabbok', 32.18528, 35.75015, '678194', 'sure', 'levant,judea'),
  ('Jamnia', 31.87646, 34.73842, '687925', 'sure', 'judea'),
  ('Japhia', 32.68702, 35.27535, NULL, 'likely', 'galilee'),
  ('Jericho', 31.85187, 35.43624, '687917', 'likely', 'levant,judea'),
  ('Jerusalem', 31.77667, 35.23417, '687928', 'sure', 'roman-empire,levant,judea'),
  ('Jezreel', 32.55785, 35.32795, '678197', 'sure', 'galilee'),
  ('Joppa', 32.05448, 34.75304, '687931', 'sure', 'levant,judea'),
  ('Jordan', 32.35705, 35.56435, '687932', 'sure', 'levant,judea,galilee'),
  ('Jotapata', 32.83227, 35.27762, '678201', 'sure', 'galilee'),
  ('Judaea', 32.33142, 35.22859, '981527', 'likely', 'roman-empire'),
  ('Judea', 31.73417, 35.00172, '687934', 'likely', 'levant,judea'),
  ('Judean Hills', 31.66667, 35.16667, NULL, 'likely', 'judea'),
  ('Kanatha', 32.7542, 36.61836, '678082', 'sure', 'levant'),
  ('Kedesh', 33.11164, 35.52952, '678215', 'sure', 'galilee'),
  ('Kefar Hananya', 32.91954, 35.41469, '678230', 'sure', 'galilee'),
  ('Kidron tombs (Absalom, Zechariah)', 31.77696, 35.23896, NULL, 'sure', 'jerusalem'),
  ('KIDRON VALLEY', 31.78028, 35.24, NULL, 'likely', 'jerusalem'),
  ('Kishon', 32.7544, 35.07211, '678321', 'sure', 'galilee'),
  ('L. Semechonitis', 33.1042, 35.60997, '678385', 'sure', 'galilee'),
  ('Ladder of Tyre', 33.09442, 35.10387, '678255', 'sure', 'galilee'),
  ('Laodicea', 35.51892, 35.77663, '668290', 'sure', 'levant'),
  ('Lebanon', 34.3, 36.11667, '678267', 'sure', 'roman-empire,levant'),
  ('Leontes', 33.4886, 35.65633, '678268', 'sure', 'levant,galilee'),
  ('Leptis Magna', 32.63645, 14.29709, '344448', 'sure', 'roman-empire'),
  ('Livias', 31.82556, 35.64444, '697697', 'likely', 'judea'),
  ('LOWER CITY', 31.77157, 35.23312, NULL, 'doubtful', 'jerusalem'),
  ('Lower Galilee', 32.73333, 35.45, '678145', 'likely', 'galilee'),
  ('Lugdunensis', 47.92642, 0.13736, '981528', 'sure', 'roman-empire'),
  ('Lugdunum', 45.75887, 4.81948, '167717', 'sure', 'roman-empire'),
  ('Lugii', 51.52706, 16.7764, '20533', 'likely', 'roman-empire'),
  ('Lusitania', 37.5, -7.5, '981529', 'doubtful', 'roman-empire'),
  ('Lutetia', 48.85441, 2.34617, '109126', 'sure', 'roman-empire'),
  ('Lycia', 36.63412, 29.57514, '638965', 'sure', 'roman-empire'),
  ('Lydda', 31.95091, 34.89307, '687953', 'sure', 'judea'),
  ('Macedonia', 40.78239, 22.3435, '981531', 'likely', 'roman-empire'),
  ('Machaerus', 31.56737, 35.62411, '697700', 'sure', 'levant,judea'),
  ('Magdala', 32.82707, 35.51355, '678272', 'sure', 'galilee'),
  ('Marcomanni', 50.37818, 14.51849, '118831', 'likely', 'roman-empire'),
  ('Marisa', 31.59296, 34.89824, '687966', 'sure', 'judea'),
  ('Masada', 31.31636, 35.35371, '687968', 'sure', 'levant,judea'),
  ('Massilia', 43.29685, 5.3825, '148127', 'sure', 'roman-empire'),
  ('Mauretania', 32.5, -2.5, '1119', 'doubtful', 'roman-empire'),
  ('Mediolanum', 45.46375, 9.18806, '383706', 'sure', 'roman-empire'),
  ('Mediterranean Sea', 35, 18, '1043', 'likely', 'roman-empire,levant,judea,galilee'),
  ('Megiddo', 32.58528, 35.18444, '26356565', 'sure', 'galilee'),
  ('Memphis', 29.8488, 31.253, '736963', 'sure', 'roman-empire'),
  ('Michmash', 31.87282, 35.27686, '687957', 'sure', 'judea'),
  ('Modein', 31.9302, 35.00015, '687977', 'sure', 'judea'),
  ('MOESIA', 43.20186, 23.99917, NULL, 'doubtful', 'roman-empire'),
  ('Mogontiacum', 49.99891, 8.27387, '109169', 'sure', 'roman-empire'),
  ('Mount of Offence', 31.76923, 35.2411, NULL, 'likely', 'jerusalem'),
  ('Mt. Carmel', 32.7303, 35.05005, '678084', 'sure', 'levant,galilee'),
  ('Mt. Ebal', 32.234, 35.2733, '296331453', 'sure', 'judea'),
  ('Mt. Gerizim', 32.19944, 35.27278, '678147', 'sure', 'judea'),
  ('Mt. Gilboa', 32.43389, 35.41444, NULL, 'sure', 'galilee'),
  ('Mt. Hermon', 33.41611, 35.8575, '678181', 'sure', 'levant,galilee'),
  ('Mt. Meron', 32.99778, 35.41361, NULL, 'sure', 'galilee'),
  ('Mt. Nebo', 31.76796, 35.72568, '563265622', 'sure', 'judea'),
  ('Mt. of Olives', 31.77918, 35.24767, NULL, 'likely', 'judea'),
  ('Mt. Tabor', 32.68711, 35.38962, '678419', 'sure', 'levant,galilee'),
  ('Nabataea', 30.3286, 35.4419, '29677', 'likely', 'roman-empire,levant,judea'),
  ('Nain', 32.63069, 35.35014, NULL, 'likely', 'galilee'),
  ('Narbo', 43.18362, 3.0042, '246347', 'sure', 'roman-empire'),
  ('Narbonensis', 42.43952, 3.17668, '981537', 'likely', 'roman-empire'),
  ('Nazareth', 32.70214, 35.29769, '678299', 'sure', 'levant,galilee'),
  ('Nilus', 27.99921, 30.84618, '727172', 'sure', 'roman-empire'),
  ('Noricum', 47.5, 12.5, '981538', 'doubtful', 'roman-empire'),
  ('Olisipo', 38.70717, -9.13551, '256338', 'sure', 'roman-empire'),
  ('Orontes', 35.31162, 36.37268, '658560', 'sure', 'levant'),
  ('Osrhoene', 37.25, 38.25, '658561', 'doubtful', 'roman-empire'),
  ('Padus', 45.05777, 9.71093, '393469', 'sure', 'roman-empire'),
  ('Palmyra', 34.55281, 38.26487, '668331', 'sure', 'roman-empire'),
  ('Palus Maeotis', 46, 37, '825318', 'likely', 'roman-empire'),
  ('Pannonia', 47.5, 17.5, '1001905', 'doubtful', 'roman-empire'),
  ('Paphos', 34.75567, 32.40417, '707586', 'sure', 'levant'),
  ('Parthian Empire', 34.19512, 49.04723, '590282460', 'likely', 'roman-empire'),
  ('Pella', 32.4495, 35.61492, '678326', 'sure', 'levant,judea,galilee'),
  ('Pelusium', 31.04251, 32.54614, '727192', 'sure', 'levant'),
  ('Perea', 31.75, 35.75, '697724', 'doubtful', 'levant,judea,galilee'),
  ('Petra', 30.32861, 35.44194, '697725', 'likely', 'roman-empire,levant'),
  ('Phasaelis', 32.02751, 35.44336, '688003', 'sure', 'judea'),
  ('Philadelphia', 31.95495, 35.93462, '697728', 'sure', 'levant,judea'),
  ('Philippi', 41.01207, 24.28458, '501482', 'sure', 'roman-empire'),
  ('Phoenicia', 33.25, 35.25, '678334', 'doubtful', 'levant,galilee'),
  ('Plain of Esdraelon', 32.60119, 35.32172, '678280', 'sure', 'galilee'),
  ('Plain of Sharon', 32.28333, 34.91667, '465843763', 'sure', 'judea'),
  ('Pontus', 40.22136, 37.92342, '857287', 'sure', 'roman-empire'),
  ('Pool of Bethesda', 31.78139, 35.23583, NULL, 'sure', 'jerusalem'),
  ('Pool of Siloam', 31.7704, 35.2352, NULL, 'sure', 'jerusalem'),
  ('Pool of the Towers (Hezekiah''s Pool)', 31.77718, 35.22911, NULL, 'sure', 'jerusalem'),
  ('Ptolemais', 32.9214, 35.0692, '678010', 'sure', 'levant,galilee'),
  ('Pyrenaei', 42.75999, 0.42531, '246582', 'sure', 'roman-empire'),
  ('Quadi', 48.83708, 17.35678, '128501', 'likely', 'roman-empire'),
  ('Raetia', 47.36, 8.56, '981547', 'doubtful', 'roman-empire'),
  ('Ramah', 31.85434, 35.23161, NULL, 'likely', 'judea'),
  ('Red Sea', 19, 39.5, '39290', 'sure', 'roman-empire'),
  ('Rhenus', 49.97722, 7.87112, '109277', 'sure', 'roman-empire'),
  ('Rhinocolura', 31.11175, 33.79693, '688016', 'sure', 'levant'),
  ('Rhodanus', 45.642, 5.68567, '148168', 'sure', 'roman-empire'),
  ('Roma', 41.8922, 12.4852, '423025', 'sure', 'roman-empire'),
  ('Royal Stoa', 31.77595, 35.23622, NULL, 'likely', 'jerusalem'),
  ('Salamis', 35.18494, 33.90194, '707617', 'sure', 'levant'),
  ('Salona', 43.53944, 16.48306, '197488', 'sure', 'roman-empire'),
  ('Samaria', 32.33142, 35.22859, '678369', 'sure', 'levant,judea,galilee'),
  ('Sanctuary', 31.77825, 35.23534, '973646718', 'sure', 'jerusalem'),
  ('Sardinia', 39.21489, 9.10952, '981548', 'likely', 'roman-empire'),
  ('Sarmatia', 45.5, 39.5, '825371', 'doubtful', 'roman-empire'),
  ('Scythopolis', 32.5037, 35.50309, '678378', 'sure', 'levant,judea,galilee'),
  ('Sea of Galilee', 32.8138, 35.59056, '678430', 'sure', 'levant,galilee'),
  ('Sebaste', 32.27611, 35.195, '678370', 'sure', 'levant,judea,galilee'),
  ('SECOND QUARTER', 31.77892, 35.23232, NULL, 'doubtful', 'jerusalem'),
  ('Seleucia', 36.124, 35.922, '658483', 'sure', 'levant'),
  ('Sepphoris', 32.75315, 35.27887, '678387', 'sure', 'galilee'),
  ('Serpents'' Pool?', 31.77183, 35.22642, NULL, 'doubtful', 'jerusalem'),
  ('Shechem', 32.21361, 35.28194, '678403', 'sure', 'levant,judea'),
  ('Shunem', 32.60563, 35.33431, NULL, 'likely', 'galilee'),
  ('Sicilia', 37.50296, 15.08814, '981549', 'likely', 'roman-empire'),
  ('Sidon', 33.56099, 35.37194, '678393', 'sure', 'levant'),
  ('Sinope', 42.02578, 35.14304, '857321', 'sure', 'roman-empire'),
  ('Solomon''s Portico', 31.7767, 35.23757, NULL, 'doubtful', 'jerusalem'),
  ('Struthion Pool', 31.7803, 35.23363, NULL, 'sure', 'jerusalem'),
  ('Syracusae', 37.06389, 15.29306, '462503', 'sure', 'roman-empire'),
  ('Syria', 36.2, 36.15, '981550', 'likely', 'roman-empire,levant'),
  ('Syrtis Major', 31.47481, 17.82747, '344491', 'sure', 'roman-empire'),
  ('Taanach', 32.52153, 35.21912, '678418', 'sure', 'galilee'),
  ('Tagus', 39.79497, -5.13588, '256463', 'sure', 'roman-empire'),
  ('Tarraco', 41.11689, 1.25834, '246349', 'sure', 'roman-empire'),
  ('Tarraconensis', 41.21976, -0.91169, '981551', 'likely', 'roman-empire'),
  ('Tarsus', 36.91303, 34.89206, '648789', 'sure', 'roman-empire'),
  ('Taurus', 37.4, 34.63, '648792', 'sure', 'roman-empire'),
  ('Tekoa', 31.63247, 35.21048, '688041', 'sure', 'judea'),
  ('Temple Mount', 31.77825, 35.23534, '973646718', 'likely', 'jerusalem'),
  ('Thamna', 32.0086, 35.10791, '688040', 'sure', 'judea'),
  ('Thessalonica', 40.63777, 22.94577, '491741', 'sure', 'roman-empire'),
  ('Thracia', 41.51783, 26.96241, '501638', 'sure', 'roman-empire'),
  ('Tiberias', 32.77361, 35.54417, '678431', 'sure', 'levant,galilee'),
  ('Tigris', 34.90106, 43.54407, '912964', 'sure', 'roman-empire'),
  ('Tingis', 35.78755, -5.81023, '275736', 'sure', 'roman-empire'),
  ('Trachonitis', 33.02141, 36.47574, '678434', 'sure', 'levant'),
  ('Tyre', 33.27083, 35.19611, '678437', 'sure', 'levant,galilee'),
  ('TYROPOEON VALLEY', 31.77695, 35.23424, NULL, 'likely', 'jerusalem'),
  ('Tyrrhenian Sea', 40, 12, '1356', 'likely', 'roman-empire'),
  ('UPPER CITY', 31.77519, 35.23214, NULL, 'likely', 'jerusalem'),
  ('Upper Galilee', 32.98333, 35.4, '678145', 'likely', 'galilee'),
  ('Upper Room (trad.)', 31.7718, 35.229, NULL, 'sure', 'jerusalem'),
  ('VALLEY OF HINNOM (GEHENNA)', 31.76917, 35.22806, NULL, 'likely', 'jerusalem'),
  ('Xystus', 31.77581, 35.23334, NULL, 'doubtful', 'jerusalem'),
  ('Yarmuk', 32.71817, 35.88781, '678183', 'sure', 'levant,galilee');
INSERT OR IGNORE INTO map_labels (popular_name, lat, lng, position_certainty, map_keys)
    SELECT popular_name, lat, lng, position_certainty, map_keys FROM map_label_seed;
INSERT INTO identifiers (pleiades_number, published_draft)
    SELECT DISTINCT pleiades_number, 1 FROM map_label_seed WHERE pleiades_number IS NOT NULL
    AND pleiades_number NOT IN (SELECT pleiades_number FROM identifiers WHERE pleiades_number IS NOT NULL);
INSERT OR IGNORE INTO map_label_identifiers (map_label_id, identifier_id, citation_order)
    SELECT l.id, (SELECT MIN(id) FROM identifiers WHERE pleiades_number = s.pleiades_number), -1
    FROM map_label_seed s JOIN map_labels l ON l.popular_name = s.popular_name
    WHERE s.pleiades_number IS NOT NULL;
DROP TABLE map_label_seed;

-- The names of each label. Migration 083 holds the same statement, so that a
-- new database and a migrated one match; map-label.test.js compares them. A
-- name already in a row stays.
WITH names(popular_name, bible_name, first_century_name, modern_name) AS (
  VALUES
    ('Abel-beth-maachah', 'Abel-beth-maacah', NULL, 'Tel Avel Beit Ma''akha'),
    ('Abila', NULL, 'Abila', 'Tel Abil (Quwayliba), northern Jordan'),
    ('Abilene', 'Abilene', 'Abilene', 'Barada valley around Suq Wadi Barada, Syria'),
    ('Achaia', 'Achaia', 'Achaia', 'Southern Greece'),
    ('Achzib', 'Achzib', 'Ecdippa', 'Tel Akhziv'),
    ('Acrabeta', NULL, 'Acraba', 'Aqraba, Samaria'),
    ('Adora', 'Adoraim', 'Adora', 'Dura, Judean Hills'),
    ('Adriatic Sea', 'Adriatic Sea', 'Mare Hadriaticum', 'Adriatic Sea'),
    ('Aegean Sea', NULL, 'Aegaeum', 'Aegean Sea'),
    ('Africa', NULL, 'Africa Proconsularis', 'Tunisia and western Libya'),
    ('Akeldama (trad.)', 'Akeldama', 'Hakeldama', 'Akeldama, Hinnom Valley, Jerusalem'),
    ('Alexandria', 'Alexandria', 'Alexandria', 'Alexandria, Egypt'),
    ('Alexandrium', NULL, 'Alexandreion', 'Sartaba (Alexandrium fortress)'),
    ('Alpes', NULL, 'Alpes', 'The Alps'),
    ('Amathus', NULL, 'Amathous', 'Tell Ammata, Jordan Valley'),
    ('Ancyra', NULL, 'Ancyra', 'Ankara'),
    ('Anti-Lebanon', NULL, 'Antilibanus', 'Anti-Lebanon Mountains'),
    ('Antioch', 'Antioch', 'Antiochia', 'Antakya'),
    ('Antipatris', 'Antipatris', 'Antipatris', 'Tel Afek (Rosh HaAyin)'),
    ('Antonia', NULL, 'Antonia', 'Antonia Fortress site, north-west of the Temple Mount'),
    ('Apenninus', NULL, 'Apenninus Mons', 'Apennine Mountains'),
    ('Apollonia', NULL, 'Apollonia', 'Tel Arsuf (Apollonia National Park), Herzliya'),
    ('Aquileia', NULL, 'Aquileia', 'Aquileia, Italy'),
    ('Aquitania', NULL, 'Aquitania', 'South-western France'),
    ('Arabia', 'Arabia', 'Arabia', 'Arabian Peninsula'),
    ('Arbela', NULL, 'Arbela', 'Arbel'),
    ('Archelais', NULL, 'Archelais', 'Khirbet el-Beiyudat, Jordan Valley'),
    ('Arimathea', 'Arimathea', 'Arimathaia', 'Rantis, western Samaria'),
    ('Armenia', 'Ararat', 'Armenia', 'Eastern Turkey and Armenia'),
    ('Arnon', 'Arnon', 'Arnon', 'Wadi Mujib, Jordan'),
    ('Ashkelon', 'Ashkelon', 'Ascalon', 'Ashkelon'),
    ('Asia', 'Asia', 'Asia', 'Western Turkey'),
    ('Athenae', 'Athens', 'Athenae', 'Athens'),
    ('Atlantic Ocean', NULL, 'Oceanus Atlanticus', 'Atlantic Ocean'),
    ('Atlas', NULL, 'Atlas Mons', 'Atlas Mountains'),
    ('Auranitis', 'Hauran', 'Auranitis', 'Hauran, southern Syria'),
    ('Azotus', 'Ashdod', 'Azotus', 'Tel Ashdod'),
    ('Baetica', NULL, 'Baetica', 'Andalusia, Spain'),
    ('Bastarnae', NULL, 'Bastarnae', 'Moldova and north-eastern Romania'),
    ('Batanea', 'Bashan', 'Batanaea', 'Bashan, southern Syria'),
    ('Bay of Acre', NULL, NULL, 'Haifa Bay'),
    ('Beersheba', 'Beersheba', 'Bersabe', 'Be''er Sheva'),
    ('Belgica', NULL, 'Gallia Belgica', 'Belgium and northern France'),
    ('Berytus', NULL, 'Berytus', 'Beirut'),
    ('Beth-horon', 'Beth-horon', 'Bethoron', 'Beit Horon'),
    ('Beth-nimrah', 'Beth-nimrah', 'Bethennabris', 'Tell Nimrin, Jordan Valley'),
    ('Beth-zur', 'Beth-zur', 'Bethsura', 'Khirbet Beit Zur'),
    ('Bethany', 'Bethany', 'Bethania', 'Al-Eizariya (Bethany)'),
    ('Bethany beyond the Jordan', 'Bethany beyond the Jordan', 'Bethania', 'Al-Maghtas, Jordan'),
    ('Bethphage', 'Bethphage', 'Bethphage', 'At-Tur, Mount of Olives'),
    ('Dibon', 'Dibon', 'Dibon', 'Dhiban, Jordan'),
    ('Gadora', NULL, 'Gadara', 'Near es-Salt, Jordan'),
    ('Heshbon', 'Heshbon', 'Esbus', 'Tell Hesban, Jordan'),
    ('Medeba', 'Medeba', 'Medaba', 'Madaba, Jordan'),
    ('Sychar', 'Sychar', 'Sichar', 'Askar, Nablus'),
    ('Bethel', 'Bethel', 'Bethela', 'Beit El (Beitin)'),
    ('Bethlehem', 'Bethlehem', 'Bethleem', 'Bethlehem'),
    ('Bethsaida', 'Bethsaida', 'Julias', 'Et-Tell (Bethsaida), Golan'),
    ('Bezetha', NULL, 'Bezetha', 'North-eastern Old City of Jerusalem'),
    ('Bithynia', 'Bithynia', 'Bithynia', 'North-western Turkey'),
    ('Black Sea', NULL, 'Pontus Euxinus', 'Black Sea'),
    ('BOSPORUS', NULL, 'Bosporus Cimmerius', 'Kerch Strait'),
    ('Bostra', NULL, 'Bostra', 'Bosra, Syria'),
    ('Britannia', NULL, 'Britannia', 'Great Britain'),
    ('Brundisium', NULL, 'Brundisium', 'Brindisi'),
    ('Burdigala', NULL, 'Burdigala', 'Bordeaux'),
    ('Byzantium', NULL, 'Byzantium', 'Istanbul'),
    ('Cabul', 'Cabul', 'Chabolo', 'Kabul, Lower Galilee'),
    ('Caesarea', 'Caesarea', 'Caesarea Maritima', 'Caesarea'),
    ('Caesarea Philippi', 'Caesarea Philippi', 'Paneas', 'Banias'),
    ('Callirrhoe', NULL, 'Callirrhoe', 'Ein ez-Zara, Jordan'),
    ('Cana', 'Cana', 'Kana', 'Khirbet Qana'),
    ('Capernaum', 'Capernaum', 'Capharnaum', 'Kfar Nahum (Capernaum)'),
    ('Cappadocia', 'Cappadocia', 'Cappadocia', 'Cappadocia, central Turkey'),
    ('Carthago', NULL, 'Carthago', 'Carthage, Tunisia'),
    ('Carthago Nova', NULL, 'Carthago Nova', 'Cartagena, Spain'),
    ('Caucasus', NULL, 'Caucasus Mons', 'Caucasus Mountains'),
    ('Chatti', NULL, 'Chatti', 'Northern Hesse, Germany'),
    ('Chorazin', 'Chorazin', 'Chorazin', 'Korazim'),
    ('Cilicia', 'Cilicia', 'Cilicia', 'Southern Turkey'),
    ('City of David', 'City of David', NULL, 'City of David, Jerusalem'),
    ('Colchis', NULL, 'Colchis', 'Western Georgia'),
    ('Corduba', NULL, 'Corduba', 'Córdoba, Spain'),
    ('Corinthus', 'Corinth', 'Corinthus', 'Corinth'),
    ('Creta', 'Crete', 'Creta', 'Crete'),
    ('Cyprus', 'Cyprus', 'Cyprus', 'Cyprus'),
    ('Cyrenaica', 'Libya', 'Cyrenaica', 'Eastern Libya'),
    ('Cyrene', 'Cyrene', 'Cyrene', 'Shahat, Libya'),
    ('Dacia', NULL, 'Dacia', 'Romania'),
    ('Dalmatia', 'Dalmatia', 'Dalmatia', 'Coastal Croatia'),
    ('Damascus', 'Damascus', 'Damascus', 'Damascus'),
    ('Dan', 'Dan', 'Dan', 'Tel Dan'),
    ('Danubius', NULL, 'Danubius', 'Danube River'),
    ('Dead Sea', 'Salt Sea', 'Lacus Asphaltites', 'Dead Sea'),
    ('Decapolis', 'Decapolis', 'Decapolis', 'Northern Jordan, Golan and Beit She''an area'),
    ('Dyrrachium', NULL, 'Dyrrachium', 'Durrës, Albania'),
    ('Egypt', 'Egypt', 'Aegyptus', 'Egypt'),
    ('Ekron', 'Ekron', 'Accaron', 'Tel Mikne'),
    ('Emerita', NULL, 'Augusta Emerita', 'Mérida, Spain'),
    ('Emesa', NULL, 'Emesa', 'Homs'),
    ('Emmaus', 'Emmaus', 'Emmaus Nicopolis', 'Emmaus Nicopolis (Canada Park, near Latrun)'),
    ('En-gedi', 'En-gedi', 'Engaddi', 'Ein Gedi'),
    ('En-rogel', 'En-rogel', NULL, 'Bir Ayyub, Silwan'),
    ('Endor', 'En-dor', NULL, 'Khirbet Safsafot, near Ein Dor'),
    ('Ephesus', 'Ephesus', 'Ephesus', 'Selçuk, Turkey (Ephesus)'),
    ('Ephraim', 'Ephraim', 'Ephraim', 'Taybeh, Samaria'),
    ('Essene Gate', NULL, 'Gate of the Essenes', 'Essene Gate site, Mount Zion'),
    ('Euphrates', 'Euphrates', 'Euphrates', 'Euphrates River'),
    ('Gadara', NULL, 'Gadara', 'Umm Qais, Jordan'),
    ('Gades', NULL, 'Gades', 'Cádiz'),
    ('Gaetulia', NULL, 'Gaetulia', 'Saharan Algeria and Tunisia'),
    ('Galatia', 'Galatia', 'Galatia', 'Central Turkey'),
    ('Galilee', 'Galilee', 'Galilaea', 'Galilee (HaGalil)'),
    ('Gamla', NULL, 'Gamala', 'Gamla, Golan'),
    ('Garamantes', NULL, 'Garamantes', 'Fezzan, south-western Libya'),
    ('Garden Tomb', NULL, NULL, 'Garden Tomb, Jerusalem'),
    ('Gath-hepher', 'Gath-hepher', NULL, 'Tel Gat Hefer (Mashhad)'),
    ('Gaulanitis', NULL, 'Gaulanitis', 'Golan Heights'),
    ('Gaza', 'Gaza', 'Gaza', 'Gaza City'),
    ('Gennath Gate', NULL, 'Gennath Gate', 'Jewish Quarter, Jerusalem Old City'),
    ('Gennesaret', 'Gennesaret', 'Gennesar', 'Ginosar plain'),
    ('Gerasa', NULL, 'Gerasa', 'Jerash, Jordan'),
    ('Gergesa', NULL, 'Gergesa', 'Kursi'),
    ('Germania', NULL, 'Germania', 'Germany and the Netherlands'),
    ('Gethsemane', 'Gethsemane', 'Gethsemane', 'Gethsemane, Mount of Olives'),
    ('Gezer', 'Gezer', 'Gazara', 'Tel Gezer'),
    ('Gibeon', 'Gibeon', 'Gabaon', 'Al-Jib (Givon)'),
    ('Gihon Spring', 'Gihon', 'Gihon', 'Gihon Spring, City of David'),
    ('Ginae', 'En-gannim', 'Ginae', 'Jenin'),
    ('Gischala', NULL, 'Gischala', 'Jish (Gush Halav)'),
    ('Golgotha', 'Golgotha', 'Golgotha', 'Church of the Holy Sepulchre, Jerusalem'),
    ('Gophna', NULL, 'Gophna', 'Jifna, Samaria'),
    ('Gortyna', NULL, 'Gortyna', 'Gortyn, Crete'),
    ('Haemus', NULL, 'Haemus Mons', 'Balkan Mountains'),
    ('Harod', 'Spring of Harod', NULL, 'Ein Harod (Ma''ayan Harod)'),
    ('Hasmonean palace', NULL, 'Palace of the Hasmoneans', 'Jewish Quarter, Jerusalem Old City'),
    ('Hazor', 'Hazor', 'Asor', 'Tel Hazor'),
    ('Hebron', 'Hebron', 'Chebron', 'Hebron'),
    ('Heliopolis', NULL, 'Heliopolis', 'Baalbek, Lebanon'),
    ('Herod''s Palace', 'Praetorium', 'Palace of Herod', 'Armenian Quarter and Citadel area, Jerusalem'),
    ('Herodium', NULL, 'Herodium', 'Herodion'),
    ('Hill of Moreh', 'Hill of Moreh', NULL, 'Givat HaMoreh'),
    ('Hippicus, Phasael & Mariamne towers', NULL, 'Hippicus, Phasaelus and Mariamme', 'Tower of David (Jerusalem Citadel)'),
    ('Hippos', NULL, 'Hippos', 'Sussita'),
    ('Horns of Hattin', NULL, NULL, 'Horns of Hattin (Karnei Hittin)'),
    ('Huldah Gates', NULL, 'Huldah Gates', 'Double and Triple Gates, south wall of the Temple Mount'),
    ('Iberus', NULL, 'Iberus', 'Ebro River'),
    ('Idumea', 'Idumea', 'Idumaea', 'Southern Judea and northern Negev'),
    ('Ionian Sea', NULL, 'Ionium Mare', 'Ionian Sea'),
    ('Italia', 'Italy', 'Italia', 'Italy'),
    ('Iturea', 'Iturea', 'Ituraea', 'Beqaa valley and Anti-Lebanon'),
    ('Jabbok', 'Jabbok', NULL, 'Zarqa River'),
    ('Jamnia', 'Jabneh', 'Jamnia', 'Yavne'),
    ('Japhia', 'Japhia', 'Japha', 'Yafia'),
    ('Jericho', 'Jericho', 'Hierichus', 'Jericho'),
    ('Jerusalem', 'Jerusalem', 'Hierosolyma', 'Jerusalem'),
    ('Jezreel', 'Jezreel', NULL, 'Tel Yizre''el'),
    ('Joppa', 'Joppa', 'Iope', 'Tel Aviv-Yafo (Jaffa)'),
    ('Jordan', 'Jordan', 'Jordanes', 'Jordan River'),
    ('Jotapata', NULL, 'Jotapata', 'Tel Yodfat'),
    ('Judaea', 'Judea', 'Iudaea', 'Judea and Samaria with the coastal plain'),
    ('Judea', 'Judea', 'Iudaea', 'Judea (Yehuda)'),
    ('Judean Hills', 'Hill country of Judea', NULL, 'Judean Mountains'),
    ('Kanatha', 'Kenath', 'Canatha', 'Qanawat, Syria'),
    ('Kedesh', 'Kedesh', 'Kadasa', 'Tel Kedesh'),
    ('Kefar Hananya', NULL, 'Kefar Hananya', 'Kfar Hanania'),
    ('Kidron tombs (Absalom, Zechariah)', NULL, NULL, 'Yad Avshalom and Zechariah''s Tomb, Kidron Valley'),
    ('KIDRON VALLEY', 'Kidron Valley', 'Cedron', 'Kidron Valley (Nahal Kidron)'),
    ('Kishon', 'Kishon', NULL, 'Kishon River'),
    ('L. Semechonitis', NULL, 'Lake Semechonitis', 'Hula Valley (Agamon HaHula)'),
    ('Ladder of Tyre', NULL, 'Scala Tyriorum', 'Rosh HaNikra'),
    ('Laodicea', NULL, 'Laodicea ad Mare', 'Latakia, Syria'),
    ('Lebanon', 'Lebanon', 'Libanus', 'Lebanon'),
    ('Leontes', NULL, 'Leontes', 'Litani River'),
    ('Leptis Magna', NULL, 'Lepcis Magna', 'Khoms, Libya (Leptis Magna)'),
    ('Livias', 'Beth-haram', 'Livias', 'Tell er-Rameh, Jordan'),
    ('LOWER CITY', NULL, 'Lower City (Akra)', 'City of David slopes, Jerusalem'),
    ('Lower Galilee', 'Galilee', 'Lower Galilee', 'Lower Galilee'),
    ('Lugdunensis', NULL, 'Gallia Lugdunensis', 'Central and north-western France'),
    ('Lugdunum', NULL, 'Lugdunum', 'Lyon'),
    ('Lugii', NULL, 'Lugii', 'Silesia, Poland'),
    ('Lusitania', NULL, 'Lusitania', 'Portugal and western Spain'),
    ('Lutetia', NULL, 'Lutetia', 'Paris'),
    ('Lycia', 'Lycia', 'Lycia', 'South-western Turkey'),
    ('Lydda', 'Lod', 'Lydda', 'Lod'),
    ('Macedonia', 'Macedonia', 'Macedonia', 'Northern Greece and North Macedonia'),
    ('Machaerus', NULL, 'Machaerus', 'Mukawir, Jordan'),
    ('Magdala', 'Magdala', 'Tarichaea', 'Migdal'),
    ('Marcomanni', NULL, 'Marcomanni', 'Bohemia, Czech Republic'),
    ('Marisa', 'Mareshah', 'Marisa', 'Tel Maresha (Beit Guvrin)'),
    ('Masada', NULL, 'Masada', 'Masada'),
    ('Massilia', NULL, 'Massilia', 'Marseille'),
    ('Mauretania', NULL, 'Mauretania', 'Morocco and western Algeria'),
    ('Mediolanum', NULL, 'Mediolanum', 'Milan'),
    ('Mediterranean Sea', 'Great Sea', 'Mare Internum', 'Mediterranean Sea'),
    ('Megiddo', 'Megiddo', NULL, 'Tel Megiddo'),
    ('Memphis', 'Memphis', 'Memphis', 'Mit Rahina, Egypt'),
    ('Michmash', 'Michmash', 'Michmas', 'Mukhmas'),
    ('Modein', NULL, 'Modein', 'Modi''in area (Khirbet el-Midya)'),
    ('MOESIA', NULL, 'Moesia', 'Serbia and northern Bulgaria'),
    ('Mogontiacum', NULL, 'Mogontiacum', 'Mainz'),
    ('Mount of Offence', 'Mount of Corruption', NULL, 'Southern ridge of the Mount of Olives (Silwan)'),
    ('Mt. Carmel', 'Mount Carmel', 'Carmelus', 'Mount Carmel'),
    ('Mt. Ebal', 'Mount Ebal', NULL, 'Mount Ebal'),
    ('Mt. Gerizim', 'Mount Gerizim', 'Garizim', 'Mount Gerizim'),
    ('Mt. Gilboa', 'Mount Gilboa', NULL, 'Mount Gilboa'),
    ('Mt. Hermon', 'Mount Hermon', NULL, 'Mount Hermon'),
    ('Mt. Meron', NULL, NULL, 'Mount Meron'),
    ('Mt. Nebo', 'Mount Nebo', NULL, 'Mount Nebo, Jordan'),
    ('Mt. of Olives', 'Mount of Olives', 'Elaion Oros', 'Mount of Olives'),
    ('Mt. Tabor', 'Mount Tabor', 'Itabyrion', 'Mount Tabor'),
    ('Nabataea', NULL, 'Nabataea', 'Southern Jordan, Negev and north-western Saudi Arabia'),
    ('Nain', 'Nain', 'Nain', 'Nein'),
    ('Narbo', NULL, 'Narbo Martius', 'Narbonne'),
    ('Narbonensis', NULL, 'Gallia Narbonensis', 'Southern France'),
    ('Nazareth', 'Nazareth', 'Nazareth', 'Nazareth'),
    ('Nilus', 'Nile', 'Nilus', 'Nile River'),
    ('Noricum', NULL, 'Noricum', 'Austria'),
    ('Olisipo', NULL, 'Olisipo', 'Lisbon'),
    ('Orontes', NULL, 'Orontes', 'Orontes River'),
    ('Osrhoene', NULL, 'Osrhoene', 'Urfa region, south-eastern Turkey'),
    ('Padus', NULL, 'Padus', 'Po River'),
    ('Palmyra', 'Tadmor', 'Palmyra', 'Palmyra (Tadmor), Syria'),
    ('Palus Maeotis', NULL, 'Palus Maeotis', 'Sea of Azov'),
    ('Pannonia', NULL, 'Pannonia', 'Western Hungary'),
    ('Paphos', 'Paphos', 'Paphus', 'Paphos'),
    ('Parthian Empire', NULL, 'Parthia', 'Iran and Iraq'),
    ('Pella', NULL, 'Pella', 'Tabaqat Fahl, Jordan'),
    ('Pelusium', NULL, 'Pelusium', 'Tell el-Farama, Egypt'),
    ('Perea', 'Beyond the Jordan', 'Peraea', 'Western Jordan, east of the Jordan River'),
    ('Petra', NULL, 'Petra', 'Petra, Jordan'),
    ('Phasaelis', NULL, 'Phasaelis', 'Petza''el'),
    ('Philadelphia', 'Rabbah', 'Philadelphia', 'Amman'),
    ('Philippi', 'Philippi', 'Philippi', 'Filippoi, northern Greece'),
    ('Phoenicia', 'Phoenicia', 'Phoenice', 'Coastal Lebanon and Western Galilee'),
    ('Plain of Esdraelon', 'Valley of Jezreel', 'Great Plain (Esdraelon)', 'Jezreel Valley'),
    ('Plain of Sharon', 'Sharon', 'Saron', 'Sharon Plain'),
    ('Pontus', 'Pontus', 'Pontus', 'Northern Turkey'),
    ('Pool of Bethesda', 'Bethesda', 'Bethzatha', 'Pool of Bethesda, by St Anne''s Church, Jerusalem'),
    ('Pool of Siloam', 'Pool of Siloam', 'Siloam', 'Pool of Siloam, City of David'),
    ('Pool of the Towers (Hezekiah''s Pool)', NULL, 'Amygdalon Pool', 'Hezekiah''s Pool, Christian Quarter, Jerusalem'),
    ('Ptolemais', 'Acco', 'Ptolemais', 'Acre (Akko)'),
    ('Pyrenaei', NULL, 'Pyrenaei Montes', 'Pyrenees'),
    ('Quadi', NULL, 'Quadi', 'Moravia and western Slovakia'),
    ('Raetia', NULL, 'Raetia', 'Switzerland and southern Bavaria'),
    ('Ramah', 'Ramah', NULL, 'Al-Ram'),
    ('Red Sea', 'Red Sea', 'Mare Erythraeum', 'Red Sea'),
    ('Rhenus', NULL, 'Rhenus', 'Rhine River'),
    ('Rhinocolura', NULL, 'Rhinocorura', 'El-Arish'),
    ('Rhodanus', NULL, 'Rhodanus', 'Rhône River'),
    ('Roma', 'Rome', 'Roma', 'Rome'),
    ('Royal Stoa', NULL, 'Royal Stoa', 'Southern end of the Temple Mount'),
    ('Salamis', 'Salamis', 'Salamis', 'Ancient Salamis, near Famagusta, Cyprus'),
    ('Salona', NULL, 'Salona', 'Solin, Croatia'),
    ('Samaria', 'Samaria', 'Samaritis', 'Samaria (Shomron)'),
    ('Sanctuary', 'The Temple', 'Naos', 'Dome of the Rock area, Temple Mount'),
    ('Sardinia', NULL, 'Sardinia', 'Sardinia'),
    ('Sarmatia', NULL, 'Sarmatia', 'Southern Ukraine and southern Russia'),
    ('Scythopolis', 'Beth-shan', 'Scythopolis', 'Beit She''an'),
    ('Sea of Galilee', 'Chinnereth', 'Lake Gennesaret', 'Sea of Galilee (Kinneret)'),
    ('Sebaste', 'Samaria', 'Sebaste', 'Sebastia (Shomron National Park)'),
    ('SECOND QUARTER', 'Second Quarter', NULL, 'Christian Quarter, Jerusalem Old City'),
    ('Seleucia', 'Seleucia', 'Seleucia Pieria', 'Samandağ, Turkey'),
    ('Sepphoris', NULL, 'Sepphoris', 'Tzippori'),
    ('Serpents'' Pool?', NULL, 'Serpents'' Pool', 'Sultan''s Pool, Hinnom Valley'),
    ('Shechem', 'Shechem', 'Sichem', 'Tel Balata, Nablus'),
    ('Shunem', 'Shunem', NULL, 'Sulam'),
    ('Sicilia', NULL, 'Sicilia', 'Sicily'),
    ('Sidon', 'Sidon', 'Sidon', 'Sidon, Lebanon'),
    ('Sinope', NULL, 'Sinope', 'Sinop, Turkey'),
    ('Solomon''s Portico', 'Solomon''s Portico', 'Stoa of Solomon', 'Eastern side of the Temple Mount'),
    ('Struthion Pool', NULL, 'Struthius Pool', 'Struthion Pool, under the Sisters of Zion Convent, Jerusalem'),
    ('Syracusae', 'Syracuse', 'Syracusae', 'Syracuse, Sicily'),
    ('Syria', 'Syria', 'Syria', 'Syria and south-eastern Turkey'),
    ('Syrtis Major', 'Syrtis', 'Syrtis Major', 'Gulf of Sirte'),
    ('Taanach', 'Taanach', NULL, 'Tel Ta''anakh'),
    ('Tagus', NULL, 'Tagus', 'Tagus River'),
    ('Tarraco', NULL, 'Tarraco', 'Tarragona'),
    ('Tarraconensis', NULL, 'Hispania Tarraconensis', 'Northern and eastern Spain'),
    ('Tarsus', 'Tarsus', 'Tarsus', 'Tarsus, Turkey'),
    ('Taurus', NULL, 'Taurus Mons', 'Taurus Mountains'),
    ('Tekoa', 'Tekoa', 'Thecoa', 'Khirbet Tuqu'' (Tekoa)'),
    ('Temple Mount', 'Mountain of the Lord''s House', 'Har ha-Bayit', 'Temple Mount (Har HaBayit)'),
    ('Thamna', 'Timnath-serah', 'Thamna', 'Khirbet Tibneh, Samaria'),
    ('Thessalonica', 'Thessalonica', 'Thessalonica', 'Thessaloniki'),
    ('Thracia', NULL, 'Thracia', 'Bulgaria, north-eastern Greece and European Turkey'),
    ('Tiberias', 'Tiberias', 'Tiberias', 'Tiberias'),
    ('Tigris', 'Tigris', 'Tigris', 'Tigris River'),
    ('Tingis', NULL, 'Tingis', 'Tangier'),
    ('Trachonitis', 'Trachonitis', 'Trachonitis', 'Al-Lajat, southern Syria'),
    ('Tyre', 'Tyre', 'Tyrus', 'Tyre, Lebanon'),
    ('TYROPOEON VALLEY', NULL, 'Tyropoeon', 'Central Valley (Western Wall area), Jerusalem'),
    ('Tyrrhenian Sea', NULL, 'Mare Tyrrhenum', 'Tyrrhenian Sea'),
    ('UPPER CITY', NULL, 'Upper City', 'Jewish and Armenian Quarters and Mount Zion'),
    ('Upper Galilee', 'Galilee', 'Upper Galilee', 'Upper Galilee'),
    ('Upper Room (trad.)', 'Upper Room', NULL, 'Cenacle, Mount Zion'),
    ('VALLEY OF HINNOM (GEHENNA)', 'Valley of Hinnom', 'Gehenna', 'Hinnom Valley (Gai Ben Hinnom)'),
    ('Xystus', NULL, 'Xystus', 'Western Wall area, Jerusalem Old City'),
    ('Yarmuk', NULL, 'Hieromyces', 'Yarmouk River')
)
UPDATE map_labels SET
  bible_name         = COALESCE(NULLIF(map_labels.bible_name, ''), names.bible_name),
  first_century_name = COALESCE(NULLIF(map_labels.first_century_name, ''), names.first_century_name),
  modern_name        = COALESCE(NULLIF(map_labels.modern_name, ''), names.modern_name)
FROM names
WHERE map_labels.popular_name = names.popular_name;

-- =====================
-- PARABLE RECORDS
-- =====================

-- The records and list rows that the data migrations add. deploy.sh runs no
-- migration on a new database, so they come from here, after the triggers that
-- index them. guide-database.test.js replays the migrations and fails on a
-- difference. createTestDb() in api/tests/helpers/db.js removes these records.
INSERT INTO evidence (title, slug, primary_verse, secondary_verse, gospel_category,
                      timeline_era, timeline_period, timeline_offset_x, timeline_offset_y,
                      published_draft) VALUES
  ('The sick need a doctor', 'parable-the-sick-need-a-doctor', 'Matthew 9:12', 'Mark 2:17', 'aphorisms', 'GalileeMinistry', 'GalileeCallingTwelve', 0.28, -0.1071, 1),
  ('Wedding guests and the bridegroom', 'parable-wedding-guests-and-the-bridegroom', 'Matthew 9:15', 'Mark 2:19-20', 'aphorisms', 'GalileeMinistry', 'GalileeCallingTwelve', -0.42, -0.1071, 1),
  ('New patch on an old coat', 'parable-new-patch-on-an-old-coat', 'Matthew 9:16', 'Mark 2:21', 'aphorisms', 'GalileeMinistry', 'GalileeCallingTwelve', 0.42, -0.1071, 1),
  ('New wine in old wineskins', 'parable-new-wine-in-old-wineskins', 'Matthew 9:17', 'Mark 2:22', 'aphorisms', 'GalileeMinistry', 'GalileeCallingTwelve', -0.56, -0.1071, 1),
  ('Divided kingdom and house', 'parable-divided-kingdom-and-house', 'Matthew 12:25-26', 'Mark 3:23-26', 'aphorisms', 'GalileeMinistry', 'GalileeMiraclesSea', -0.28, -0.1071, 1),
  ('Binding the strong man', 'parable-binding-the-strong-man', 'Matthew 12:29', 'Mark 3:27', 'aphorisms', 'GalileeMinistry', 'GalileeMiraclesSea', 0.28, -0.1071, 1),
  ('The sower', 'parable-the-sower', 'Matthew 13:3-23', 'Mark 4:3-20', 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', -0.12, -0.26531, 1),
  ('Lamp on a stand', 'parable-lamp-on-a-stand', 'Matthew 5:15', 'Mark 4:21', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', -0.56, -0.0429, 1),
  ('Mustard seed', 'parable-mustard-seed', 'Matthew 13:31-32', 'Mark 4:30-32', 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', -0.12, -0.23469, 1),
  ('Salt that loses its taste', 'parable-salt-that-loses-its-taste', 'Matthew 5:13', 'Mark 9:50', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', 0.56, -0.0429, 1),
  ('The measure you give', 'parable-the-measure-you-give', 'Matthew 7:2', 'Mark 4:24', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', -0.7, -0.0429, 1),
  ('Yeast of the Pharisees', 'parable-yeast-of-the-pharisees', 'Matthew 16:6', 'Mark 8:15', 'aphorisms', 'GalileeMinistry', 'GalileeTransfiguration', -0.56, -0.0429, 1),
  ('Camel and the eye of a needle', 'parable-camel-and-the-eye-of-a-needle', 'Matthew 19:24', 'Mark 10:25', 'aphorisms', 'JudeanMinistry', 'JudeanFinalJourney', -0.56, -0.0429, 1),
  ('Wicked tenants', 'parable-wicked-tenants', 'Matthew 21:33-46', 'Mark 12:1-12', 'parables', 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.26531, 1),
  ('Budding fig tree', 'parable-budding-fig-tree', 'Matthew 24:32-33', 'Mark 13:28-29', 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', 0.14, -0.0429, 1),
  ('Settle before you reach court', 'parable-settle-before-you-reach-court', 'Matthew 5:25-26', 'Luke 12:58-59', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', 0.7, -0.0429, 1),
  ('The eye is the lamp of the body', 'parable-the-eye-is-the-lamp-of-the-body', 'Matthew 6:22-23', 'Luke 11:34-36', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', -0.28, -0.075, 1),
  ('Two masters', 'parable-two-masters', 'Matthew 6:24', 'Luke 16:13', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', 0.28, -0.075, 1),
  ('Birds and lilies', 'parable-birds-and-lilies', 'Matthew 6:26-30', 'Luke 12:24-28', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', -0.42, -0.075, 1),
  ('Speck and log', 'parable-speck-and-log', 'Matthew 7:3-5', 'Luke 6:41-42', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', 0.42, -0.075, 1),
  ('A child asks for bread or fish', 'parable-a-child-asks-for-bread-or-fish', 'Matthew 7:9-11', 'Luke 11:11-13', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', -0.56, -0.075, 1),
  ('Narrow gate or door', 'parable-narrow-gate-or-door', 'Matthew 7:13-14', 'Luke 13:24-30', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', 0.56, -0.075, 1),
  ('Tree and its fruit', 'parable-tree-and-its-fruit', 'Matthew 7:16-20', 'Luke 6:43-45', 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', -0.7, -0.075, 1),
  ('Wise and foolish builders', 'parable-wise-and-foolish-builders', 'Matthew 7:24-27', 'Luke 6:47-49', 'parables', 'GalileeMinistry', 'GalileeSermonMount', 0.0, -0.26531, 1),
  ('Large harvest, few workers', 'parable-large-harvest-few-workers', 'Matthew 9:37-38', 'Luke 10:2', 'aphorisms', 'GalileeMinistry', 'GalileeCallingTwelve', 0.56, -0.1071, 1),
  ('Children in the marketplace', 'parable-children-in-the-marketplace', 'Matthew 11:16-19', 'Luke 7:31-35', 'aphorisms', 'GalileeMinistry', 'GalileeMiraclesSea', -0.42, -0.1071, 1),
  ('Return of the unclean spirit', 'parable-return-of-the-unclean-spirit', 'Matthew 12:43-45', 'Luke 11:24-26', 'aphorisms', 'GalileeMinistry', 'GalileeMiraclesSea', 0.42, -0.1071, 1),
  ('Yeast in the flour', 'parable-yeast-in-the-flour', 'Matthew 13:33', 'Luke 13:20-21', 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', -0.12, -0.20408, 1),
  ('Blind leading the blind', 'parable-blind-leading-the-blind', 'Matthew 15:14', 'Luke 6:39', 'aphorisms', 'GalileeMinistry', 'GalileeTransfiguration', 0.56, -0.0429, 1),
  ('Lost sheep', 'parable-lost-sheep', 'Matthew 18:12-14', 'Luke 15:3-7', 'parables', 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.26531, 1),
  ('Hen and her chicks', 'parable-hen-and-her-chicks', 'Matthew 23:37', 'Luke 13:34', 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', -0.28, -0.0429, 1),
  ('Vultures and the body', 'parable-vultures-and-the-body', 'Matthew 24:28', 'Luke 17:37', 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', 0.28, -0.0429, 1),
  ('Inside of the cup', 'parable-inside-of-the-cup', 'Matthew 23:25-26', 'Luke 11:39-40', 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', -0.42, -0.0429, 1),
  ('Thief in the night', 'parable-thief-in-the-night', 'Matthew 24:43-44', 'Luke 12:39-40', 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', 0.42, -0.0429, 1),
  ('Faithful and wicked servant', 'parable-faithful-and-wicked-servant', 'Matthew 24:45-51', 'Luke 12:42-48', 'parables', 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.23469, 1),
  ('Great banquet', 'parable-great-banquet', 'Matthew 22:1-10', 'Luke 14:16-24', 'parables', 'PassionWeek', 'PassionTuesdayTeaching', -0.12, -0.20408, 1),
  ('Talents, or minas', 'parable-talents-or-minas', 'Matthew 25:14-30', 'Luke 19:11-27', 'parables', 'PassionWeek', 'PassionTuesdayTeaching', 0.0, -0.26531, 1),
  ('What goes in and what comes out', 'parable-what-goes-in-and-what-comes-out', 'Matthew 15:10-20', 'Mark 7:14-23', 'aphorisms', 'GalileeMinistry', 'GalileeTransfiguration', -0.7, -0.0429, 1),
  ('Children''s bread and the dogs', 'parable-childrens-bread-and-the-dogs', 'Matthew 15:26-27', 'Mark 7:27-28', 'aphorisms', 'GalileeMinistry', 'GalileeTransfiguration', 0.7, -0.0429, 1),
  ('City on a hill', 'parable-city-on-a-hill', 'Matthew 5:14', NULL, 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', 0.7, -0.075, 1),
  ('Pearls before pigs', 'parable-pearls-before-pigs', 'Matthew 7:6', NULL, 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', 0.0, -0.1071, 1),
  ('Wolves in sheep''s clothing', 'parable-wolves-in-sheeps-clothing', 'Matthew 7:15', NULL, 'aphorisms', 'GalileeMinistry', 'GalileeSermonMount', -0.14, -0.1071, 1),
  ('Wheat and weeds', 'parable-wheat-and-weeds', 'Matthew 13:24-30', 'Matthew 13:36-43', 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.26531, 1),
  ('Hidden treasure', 'parable-hidden-treasure', 'Matthew 13:44', NULL, 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.23469, 1),
  ('Pearl of great price', 'parable-pearl-of-great-price', 'Matthew 13:45-46', NULL, 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', 0.0, -0.20408, 1),
  ('The net', 'parable-the-net', 'Matthew 13:47-50', NULL, 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', 0.12, -0.26531, 1),
  ('Householder with new and old treasures', 'parable-householder-with-new-and-old-treasures', 'Matthew 13:52', NULL, 'aphorisms', 'GalileeMinistry', 'GalileeMiraclesSea', -0.56, -0.1071, 1),
  ('Plant that is pulled up', 'parable-plant-that-is-pulled-up', 'Matthew 15:13', NULL, 'aphorisms', 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.075, 1),
  ('Unforgiving servant', 'parable-unforgiving-servant', 'Matthew 18:23-35', NULL, 'parables', 'GalileeMinistry', 'GalileeTransfiguration', 0.0, -0.23469, 1),
  ('Workers in the vineyard', 'parable-workers-in-the-vineyard', 'Matthew 20:1-16', NULL, 'parables', 'JudeanMinistry', 'JudeanFinalJourney', 0.0, -0.26531, 1),
  ('Two sons', 'parable-two-sons', 'Matthew 21:28-32', NULL, 'parables', 'PassionWeek', 'PassionTuesdayTeaching', 0.0, -0.23469, 1),
  ('Wedding garment', 'parable-wedding-garment', 'Matthew 22:11-14', NULL, 'parables', 'PassionWeek', 'PassionTuesdayTeaching', 0.0, -0.20408, 1),
  ('Gnat and camel', 'parable-gnat-and-camel', 'Matthew 23:24', NULL, 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', -0.56, -0.0429, 1),
  ('Whitewashed tombs', 'parable-whitewashed-tombs', 'Matthew 23:27', NULL, 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', 0.56, -0.0429, 1),
  ('Ten virgins', 'parable-ten-virgins', 'Matthew 25:1-13', NULL, 'parables', 'PassionWeek', 'PassionTuesdayTeaching', 0.12, -0.26531, 1),
  ('Sheep and goats', 'parable-sheep-and-goats', 'Matthew 25:31-46', NULL, 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', -0.7, -0.0429, 1),
  ('Seed that grows secretly', 'parable-seed-that-grows-secretly', 'Mark 4:26-29', NULL, 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', 0.12, -0.23469, 1),
  ('Doorkeeper who keeps watch', 'parable-doorkeeper-who-keeps-watch', 'Mark 13:34-37', NULL, 'aphorisms', 'PassionWeek', 'PassionTuesdayTeaching', 0.7, -0.0429, 1),
  ('Physician, heal yourself', 'parable-physician-heal-yourself', 'Luke 4:23', NULL, 'aphorisms', 'GalileeMinistry', 'GalileeCallingTwelve', -0.7, -0.1071, 1),
  ('Two debtors', 'parable-two-debtors', 'Luke 7:41-43', NULL, 'parables', 'GalileeMinistry', 'GalileeMiraclesSea', 0.12, -0.20408, 1),
  ('Hand on the plough', 'parable-hand-on-the-plough', 'Luke 9:62', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanMissionSeventy', -0.56, -0.0429, 1),
  ('Good Samaritan', 'parable-good-samaritan', 'Luke 10:30-37', NULL, 'parables', 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.26531, 1),
  ('Friend at midnight', 'parable-friend-at-midnight', 'Luke 11:5-8', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanMissionSeventy', 0.56, -0.0429, 1),
  ('Rich fool', 'parable-rich-fool', 'Luke 12:16-21', NULL, 'parables', 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.23469, 1),
  ('Watchful servants', 'parable-watchful-servants', 'Luke 12:35-38', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanMissionSeventy', -0.7, -0.0429, 1),
  ('Reading the weather', 'parable-reading-the-weather', 'Luke 12:54-56', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanMissionSeventy', 0.7, -0.0429, 1),
  ('Barren fig tree', 'parable-barren-fig-tree', 'Luke 13:6-9', NULL, 'parables', 'JudeanMinistry', 'JudeanMissionSeventy', 0.0, -0.20408, 1),
  ('Places at a feast', 'parable-places-at-a-feast', 'Luke 14:7-11', NULL, 'parables', 'JudeanMinistry', 'JudeanOutsideJudea', -0.06, -0.26531, 1),
  ('Building a tower', 'parable-building-a-tower', 'Luke 14:28-30', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanOutsideJudea', -0.28, -0.0429, 1),
  ('King going to war', 'parable-king-going-to-war', 'Luke 14:31-32', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanOutsideJudea', 0.28, -0.0429, 1),
  ('Lost coin', 'parable-lost-coin', 'Luke 15:8-10', NULL, 'parables', 'JudeanMinistry', 'JudeanOutsideJudea', -0.06, -0.23469, 1),
  ('Prodigal son', 'parable-prodigal-son', 'Luke 15:11-32', NULL, 'parables', 'JudeanMinistry', 'JudeanOutsideJudea', -0.06, -0.20408, 1),
  ('Dishonest manager', 'parable-dishonest-manager', 'Luke 16:1-13', NULL, 'parables', 'JudeanMinistry', 'JudeanOutsideJudea', 0.06, -0.26531, 1),
  ('Rich man and Lazarus', 'parable-rich-man-and-lazarus', 'Luke 16:19-31', NULL, 'parables', 'JudeanMinistry', 'JudeanOutsideJudea', 0.06, -0.23469, 1),
  ('Unworthy servants', 'parable-unworthy-servants', 'Luke 17:7-10', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanOutsideJudea', -0.42, -0.0429, 1),
  ('Persistent widow', 'parable-persistent-widow', 'Luke 18:1-8', NULL, 'parables', 'JudeanMinistry', 'JudeanFinalJourney', 0, -0.20408, 1),
  ('Pharisee and tax collector', 'parable-pharisee-and-tax-collector', 'Luke 18:9-14', NULL, 'parables', 'JudeanMinistry', 'JudeanFinalJourney', 0.0, -0.23469, 1),
  ('Green wood and dry', 'parable-green-wood-and-dry', 'Luke 23:31', NULL, 'aphorisms', 'PassionWeek', 'PassionFridayCrucifixionBegins', -0.56, -0.0429, 1),
  ('The wind blows where it wishes', 'parable-the-wind-blows-where-it-wishes', 'John 3:8', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanTeachingTemple', 0.28, -0.0429, 1),
  ('Fields ready for harvest', 'parable-fields-ready-for-harvest', 'John 4:35-38', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanOutsideJudea', 0.42, -0.0429, 1),
  ('Son who copies his father', 'parable-son-who-copies-his-father', 'John 5:19-20', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanTeachingTemple', -0.42, -0.0429, 1),
  ('Slave and son in the house', 'parable-slave-and-son-in-the-house', 'John 8:35', NULL, 'aphorisms', 'JudeanMinistry', 'JudeanTeachingTemple', 0.42, -0.0429, 1),
  ('Walking in daylight', 'parable-walking-in-daylight', 'John 9:4', 'John 11:9-10', 'aphorisms', 'JudeanMinistry', 'JudeanTeachingTemple', -0.56, -0.0429, 1),
  ('Good shepherd and the gate', 'parable-good-shepherd-and-the-gate', 'John 10:1-18', NULL, 'parables', 'JudeanMinistry', 'JudeanTeachingTemple', 0.0, -0.26531, 1),
  ('Grain of wheat', 'parable-grain-of-wheat', 'John 12:24', NULL, 'aphorisms', 'PassionWeek', 'PassionPalmSunday', 0.14, -0.0429, 1),
  ('Bathed person needs only feet washed', 'parable-bathed-person-needs-only-feet-washed', 'John 13:10', NULL, 'aphorisms', 'PassionWeek', 'PassionMaundyLastSupper', 0.0, -0.0429, 1),
  ('Vine and branches', 'parable-vine-and-branches', 'John 15:1-8', NULL, 'aphorisms', 'PassionWeek', 'PassionMaundyLastSupper', -0.14, -0.0429, 1),
  ('Woman in labour', 'parable-woman-in-labour', 'John 16:21', NULL, 'aphorisms', 'PassionWeek', 'PassionMaundyLastSupper', 0.14, -0.0429, 1);

-- One linked list row for each, in the order of the records. The columns match
-- setEvidenceLists in api/models/resource.model.js.
INSERT INTO resources (list_key, resource_title, resource_url, published_draft, evidence_id, sort_order)
SELECT CASE gospel_category WHEN 'parables' THEN 'parables' ELSE 'sermons-and-sayings' END,
       title, '/evidence/' || slug, published_draft, id,
       ROW_NUMBER() OVER (PARTITION BY gospel_category ORDER BY id) - 1
FROM evidence
WHERE gospel_category IN ('parables', 'aphorisms');

-- The reworded cards of the Resources, Debate and Collections contents pages,
-- written into those files by api/services/page-card-writer.js.
CREATE TABLE page_cards (
    card_url TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- The Home and About pages, written into frontend/index.html and about.html by
-- api/services/site-page-writer.js and edited in admin/pages/.
CREATE TABLE site_pages (
    page_key     TEXT PRIMARY KEY CHECK (page_key IN ('home', 'about')),
    page_content TEXT NOT NULL,
    ai_uses      TEXT,
    ai_parts     TEXT,
    updated_at   TEXT
);

INSERT INTO site_pages (page_key, page_content, ai_uses)
VALUES
  ('home', '{"version":1,"blocks":[{"type":"figure","pictureId":null,"src":"/assets/images/jesus_walking_on_water.jpg","caption":"Jesus walks on water toward his disciples’ boat during a storm on the Sea of Galilee (Matthew 14:22–33) in the style of an Opus Vermiculatum wall mosaic.","alt":"Jesus walking on water toward his disciples’ boat","credit":null,"align":null,"size":"1024x572"},{"type":"heading","level":1,"content":[{"type":"text","text":"The Jesus Website"}]},{"type":"paragraph","content":[{"type":"text","text":"Historical evidence for Jesus of Nazareth"}]},{"type":"paragraph","content":[{"type":"text","text":"This website aims to be a comprehensive survey of the historical evidence for Jesus the Messiah. It presents 747 historical "},{"type":"text","text":"data points","marks":[{"type":"link","href":"/evidence/search.html"}]},{"type":"text","text":" related to Jesus from the four gospels (Matthew, Mark, Luke & John) and the book of Acts. These are organised by visual diagrams, a "},{"type":"text","text":"timeline","marks":[{"type":"link","href":"/evidence/timeline/"}]},{"type":"text","text":", and then plotted onto "},{"type":"text","text":"maps","marks":[{"type":"link","href":"/evidence/maps/"}]},{"type":"text","text":" of first century Galilee, Judea, Jerusalem and the wider Roman world."}]},{"type":"paragraph","content":[{"type":"text","text":"The plan is to slowly build out the context section with "},{"type":"text","text":"essays","marks":[{"type":"link","href":"/contextual-essays/"}]},{"type":"text","text":" about various historical aspects to provide background and context for the core record of historical information."}]},{"type":"paragraph","content":[{"type":"text","text":"History is about reconstructing a narrative of the past from available evidence. The "},{"type":"text","text":"debate and discussion","marks":[{"type":"link","href":"/debate/"}]},{"type":"text","text":" section includes a historiography of how the historical Jesus has been studied, this section also provides responses to popular and academic challenges to the historical Jesus. Additionally, lists of all of Jesus’ parables, key Old Testament prophecies, Jesus’ sermons and sayings, etc. are in the "},{"type":"text","text":"resources","marks":[{"type":"link","href":"/resources/"}]},{"type":"text","text":" section. And you can find out more about the project in the "},{"type":"text","text":"about section","marks":[{"type":"link","href":"/about.html"}]},{"type":"text","text":"."}]}]}', NULL),
  ('about', '{"version":1,"blocks":[{"type":"heading","level":1,"content":[{"type":"text","text":"About"}]},{"type":"figure","pictureId":null,"src":"/assets/images/mary_encounters_two_angels_at_jesus_empty_tomb.jpg","caption":"Mary Magdalene encounters two angels at Jesus’ empty tomb (John 20:11–13) in the style of an Opus Vermiculatum wall mosaic.","alt":"Mary Magdalene encounters two angels at Jesus’ empty tomb","credit":null,"align":null,"size":"1024x572"},{"type":"paragraph","content":[{"type":"text","text":"Many have undertaken to draw up an account of the things that have been fulfilled among us, just as they were handed down to us by those who from the first were eyewitnesses and servants of the word.","marks":[{"type":"italic"},{"type":"link","href":"https://www.esv.org/Luke+1:1-3/"}]},{"type":"text","text":" (Luke 1:1–3, NIV) This website is intended to be a useful resource for thinking about the historical evidence for Jesus. Each ‘record’ is intended to catalogue the available information about that particular person, place, event, theme or object while the essays are intended to provide context for the available data."}]},{"type":"heading","level":1,"content":[{"type":"text","text":"Methodology"}]},{"type":"paragraph","content":[{"type":"text","text":"History:","marks":[{"type":"bold"}]},{"type":"text","text":" When thinking about the history of Jesus, I think a ‘logic of history’ approach is best. For me that means that individuals interact with an independent objective reality. We can then determine what occurred in the past by making logical inferences based on available evidence."}]},{"type":"paragraph","content":[{"type":"text","text":"AI assistance:","marks":[{"type":"bold"}]},{"type":"text","text":" AI agents have been used to build the website code, find evidence, verify sources, and organise information. Wherever possible, I have included references to both the primary and secondary sources, allowing you, the reader, to verify the evidence for yourself or to make it easy for an AI agent to verify the veracity of the information. You will also notice that I’ve used AI-generated reconstructions and illustrations, along with historical art. These are purely rhetorical aids to help you understand and imagine what the evidence is describing. The distinction between illustrations and photographs is strictly adhered to throughout the website. Apart from spell-checking, all the writing is my own, and I am responsible for the collection, organisation, and presentation of all data and interpretation."}]},{"type":"paragraph","content":[{"type":"text","text":"Theology:","marks":[{"type":"bold"}]},{"type":"text","text":" I’m a Protestant pastor, so my theological view of Jesus is shaped by the "},{"type":"text","text":"Nicene","marks":[{"type":"link","href":"https://www.newadvent.org/fathers/3801.htm"}]},{"type":"text","text":" and "},{"type":"text","text":"Chalcedonian","marks":[{"type":"link","href":"https://www.newadvent.org/fathers/3811.htm"}]},{"type":"text","text":" view of Jesus: the Son of God, one person with both a human and a divine nature. The Incarnation was described by "},{"type":"text","text":"C.S. Lewis as the central miracle of Christianity","marks":[{"type":"link","href":"https://www.amazon.com/Miracles-C-S-Lewis/dp/0060653019"}]},{"type":"text","text":"; God, outside of creation, entering into the story of the cosmos as a human, as the Messiah, the King of the Jews. This makes Jesus’ human existence and context important, both for the message of Jesus and the historical reality of Jesus."}]},{"type":"heading","level":1,"content":[{"type":"text","text":"Tech Stack"}]},{"type":"paragraph","content":[{"type":"text","text":"The Jesus Website is built as a Multi-Page Application (MPA) with an archival, scholarly design system. I used vanilla HTML, CSS, and JavaScript on the frontend, with a Node/Express backend and a SQLite database. It also has an MCP server for AI assistants and a small Python service for classifying Wikipedia content. My vibe-coding started with markdown guides (including language-specific ‘vibe coding rules’) at the beginning of 2026. Towards the end of 2026 I implemented module encapsulation, guide tests and linters. You can view the GitHub repository "},{"type":"text","text":"here","marks":[{"type":"link","href":"https://github.com/lukeisham/thejesuswebsite"}]},{"type":"text","text":"."}]},{"type":"heading","level":1,"content":[{"type":"text","text":"Contributions and Donations"}]},{"type":"paragraph","content":[{"type":"text","text":"Contributions:","marks":[{"type":"bold"}]},{"type":"text","text":" I welcome feedback, input, contributions and correction. If you identify a discrepancy or have data, essays, illustrations or other content to contribute, please email me at "},{"type":"text","text":"luke@balaclavapc.org","marks":[{"type":"link","href":"mailto:luke@balaclavapc.org"}]},{"type":"text","text":". I’m the pastor of Balaclava Presbyterian Church in Melbourne, Australia."}]},{"type":"paragraph","content":[{"type":"text","text":"Donations:","marks":[{"type":"bold"}]},{"type":"text","text":" Domain name registration is $16.76 AUD per year, and VPS hosting is $91.60 AUD per year, plus about $12.00 AUD per year for backups, making a total of approximately $120.00 AUD per year. If you would like to contribute to the costs of running the website, donations are welcome. A donation portal will be available here soon."}]},{"type":"paragraph","content":[{"type":"text","text":"I’ll turn the donation portal off once I’ve reached $120 AUD for the year, and then turn it back on again in the new year."}]},{"type":"blockquote","content":[{"type":"paragraph","content":[{"type":"text","text":"The donation portal will be available soon. Thank you for your patience."}]}]},{"type":"heading","level":1,"content":[{"type":"text","text":"ESV Copyright Notice"}]},{"type":"paragraph","content":[{"type":"text","text":"Unless otherwise indicated, all Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated into any other language."}]},{"type":"heading","level":1,"content":[{"type":"text","text":"Map Sources & Copyright"}]},{"type":"paragraph","content":[{"type":"text","text":"The maps were drawn for this website. Their keys name each source briefly, and the full credits are below."}]},{"type":"paragraph","content":[{"type":"text","text":"Historical maps (public domain):","marks":[{"type":"bold"}]},{"type":"text","text":" W. R. Shepherd, "},{"type":"text","text":"Historical Atlas","marks":[{"type":"italic"}]},{"type":"text","text":" (1911), including its Plan of Jerusalem after H. Guthe; C. F. Kent, "},{"type":"text","text":"Palestine in the Time of Jesus","marks":[{"type":"italic"}]},{"type":"text","text":" (1912); G. A. Smith and J. G. Bartholomew, "},{"type":"text","text":"Atlas of the Historical Geography of the Holy Land","marks":[{"type":"italic"}]},{"type":"text","text":" (1915); the map in the Loeb Classical Library "},{"type":"text","text":"Josephus","marks":[{"type":"italic"}]},{"type":"text","text":", vol. 2 (1927); "},{"type":"text","text":"Encyclopaedia Biblica","marks":[{"type":"italic"}]},{"type":"text","text":" (1903), “Galilee and Esdraelon”; C. W. Wilson, "},{"type":"text","text":"Ordnance Survey of Jerusalem","marks":[{"type":"italic"}]},{"type":"text","text":" (1864–65); and the Plan of Jerusalem in the "},{"type":"text","text":"Encyclopaedia Britannica","marks":[{"type":"italic"}]},{"type":"text","text":", 11th edition (1911), vol. 24."}]},{"type":"paragraph","content":[{"type":"text","text":"Place positions:","marks":[{"type":"bold"}]},{"type":"text","text":" "},{"type":"text","text":"OpenBible.info Bible Geocoding Data","marks":[{"type":"link","href":"https://github.com/openbibleinfo/Bible-Geocoding-Data"}]},{"type":"text","text":", licensed under "},{"type":"text","text":"CC BY 4.0","marks":[{"type":"link","href":"https://creativecommons.org/licenses/by/4.0/"}]},{"type":"text","text":"; "},{"type":"text","text":"Pleiades: a gazetteer of past places","marks":[{"type":"link","href":"https://pleiades.stoa.org/"}]},{"type":"text","text":", © the contributors, licensed under "},{"type":"text","text":"CC BY 3.0","marks":[{"type":"link","href":"https://creativecommons.org/licenses/by/3.0/us/"}]},{"type":"text","text":". A few positions were moved where another source places a site more exactly. The Pool of Siloam in Jerusalem is placed from "},{"type":"text","text":"© OpenStreetMap contributors","marks":[{"type":"link","href":"https://www.openstreetmap.org/copyright"}]},{"type":"text","text":", available under the Open Database Licence."}]},{"type":"paragraph","content":[{"type":"text","text":"Parthian and Armenian borders (Roman Empire):","marks":[{"type":"bold"}]},{"type":"text","text":" adapted from "},{"type":"text","text":"Cliopatria","marks":[{"type":"link","href":"https://github.com/Seshat-Global-History-Databank/cliopatria"}]},{"type":"text","text":", a geospatial database of world-wide political entities, Seshat Global History Databank (E. Chalstrey, J. Bennett and E. Mutch, 2024), licensed under "},{"type":"text","text":"CC BY 4.0","marks":[{"type":"link","href":"https://creativecommons.org/licenses/by/4.0/"}]},{"type":"text","text":". The borders were cut to the map frame, to the Roman frontier as drawn and, in the north, to the Euphrates."}]},{"type":"paragraph","content":[{"type":"text","text":"Coast, lakes and rivers (the Levant, Galilee and Judea):","marks":[{"type":"bold"}]},{"type":"text","text":" "},{"type":"text","text":"Ancient World Mapping Center geodata","marks":[{"type":"link","href":"https://github.com/AWMC/geodata"}]},{"type":"text","text":", derived from the "},{"type":"text","text":"Barrington Atlas of the Greek and Roman World","marks":[{"type":"italic"}]},{"type":"text","text":" and AWMC changes to OpenStreetMap, © OpenStreetMap contributors, available under the "},{"type":"text","text":"Open Database Licence","marks":[{"type":"link","href":"https://opendatacommons.org/licenses/odbl/1-0/"}]},{"type":"text","text":"."}]},{"type":"paragraph","content":[{"type":"text","text":"Herod’s kingdom and roads (the Levant):","marks":[{"type":"bold"}]},{"type":"text","text":" adapted from "},{"type":"text","text":"Ancient World Mapping Center geodata","marks":[{"type":"link","href":"https://github.com/AWMC/geodata"}]},{"type":"text","text":", derived from the "},{"type":"text","text":"Barrington Atlas of the Greek and Roman World","marks":[{"type":"italic"}]},{"type":"text","text":", available under the "},{"type":"text","text":"Open Database Licence","marks":[{"type":"link","href":"https://opendatacommons.org/licenses/odbl/1-0/"}]},{"type":"text","text":". Herod’s border was widened to take in Hippos and Gadara and to leave out Ascalon, after Josephus."}]},{"type":"paragraph","content":[{"type":"text","text":"Coast, lakes and rivers (Roman Empire):","marks":[{"type":"bold"}]},{"type":"text","text":" Made with "},{"type":"text","text":"Natural Earth","marks":[{"type":"link","href":"https://www.naturalearthdata.com/"}]},{"type":"text","text":"."}]},{"type":"paragraph","content":[{"type":"text","text":"Heights, ridges and shorelines:","marks":[{"type":"bold"}]},{"type":"text","text":" NASA Shuttle Radar Topography Mission (SRTM) elevation data, from NASA and the U.S. Geological Survey."}]},{"type":"paragraph","content":[{"type":"text","text":"Jerusalem heights:","marks":[{"type":"bold"}]},{"type":"text","text":" Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30."}]},{"type":"heading","level":1,"content":[{"type":"text","text":"Cookies & Privacy Notice"}]},{"type":"paragraph","content":[{"type":"text","text":"So that users in the United Kingdom and Europe (per "},{"type":"text","text":"the UK''s PECR","marks":[{"type":"link","href":"https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/cookies-and-similar-technologies/"}]},{"type":"text","text":" and "},{"type":"text","text":"the EU''s ePrivacy Directive","marks":[{"type":"link","href":"https://commission.europa.eu/cookies-policy_en"}]},{"type":"text","text":" cookie legislation) can freely access the website, a cookie notification toast is shown to all first-time visitors (it is common practice to show the cookie acceptance notice regardless of the user''s geographic origin)."}]},{"type":"paragraph","content":[{"type":"text","text":"The website records each page view: the page, the time, the link you came from (including any search words in it), your browser and device details, and your country. We also record how fast each page loaded and responded. A random code links the page views made in one browser tab. We delete these records after 365 days. We do not store your name or IP address with them. If you select Decline on the cookie notice, we do not record your visits."}]},{"type":"paragraph","content":[{"type":"text","text":"Donations can be made anonymously via a third-party provider."}]}]}', 'search,analysis,spelling');

-- The words of the hand-written pages in frontend/collections/. Written by
-- api/models/collection-page.model.js; api/services/collection-page-writer.js
-- puts them into the pages.
CREATE TABLE IF NOT EXISTS collection_pages (
    page_key   TEXT PRIMARY KEY CHECK (page_key IN ('old-testament-prophecies', 'named-in-the-gospels', 'rembrandt')),
    heading    TEXT NOT NULL,
    above      TEXT NOT NULL,
    below      TEXT,
    -- The words of each slide as a JSON list, matched to the page by picture.
    slides     TEXT,
    updated_at TEXT
);

INSERT OR IGNORE INTO collection_pages (page_key, heading, above, slides)
VALUES
  ('old-testament-prophecies', 'Old Testament prophecies fulfilled by Jesus', '{"version":1,"blocks":[{"type":"paragraph","content":[{"type":"text","text":"{count}Old Testament verses that the New Testament quotes and applies to Jesus. Each one meets four tests:"}]},{"type":"orderedList","items":[[{"type":"text","text":"Quoted:","marks":[{"type":"bold"}]},{"type":"text","text":" the New Testament reproduces the words, or introduces them with a phrase such as “as it is written”."}],[{"type":"text","text":"About Jesus:","marks":[{"type":"bold"}]},{"type":"text","text":" the quotation refers to him."}],[{"type":"text","text":"Informative:","marks":[{"type":"bold"}]},{"type":"text","text":" it carries a piece of information from the Old Testament and applies it to Jesus."}],[{"type":"text","text":"Specific:","marks":[{"type":"bold"}]},{"type":"text","text":" it concerns a particular aspect of his life or identity, not a general expression."}]]},{"type":"paragraph","content":[{"type":"text","text":"Read how the list was made: "},{"type":"text","text":"Messianic Prophecies?","marks":[{"type":"link","href":"/news-and-blog/blog/messianic-prophecies"}]}]}]}', NULL),
  ('rembrandt', 'Rembrandt: paintings, etchings and drawings', '{"version":1,"blocks":[{"type":"paragraph","content":[{"type":"text","text":"The 17 works by Rembrandt and his workshop that this site uses."}]}]}', '[{"image":"/assets/images/rembrandt/praise-from-childrens-mouths.jpg","title":"Christ Driving the Money Changers from the Temple","artist":"Rembrandt, 1626","medium":"Oil painting","label":"Used on the evidence record","verses":"Psalm 8:2 · Matthew 21:16","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/thirty-pieces-of-silver.jpg","title":"Judas Returning the Thirty Pieces of Silver","artist":"Rembrandt, 1629","medium":"Painting","label":"Used on the evidence record","verses":"Zechariah 11:12-13 · Matthew 27:9-10","credit":"Private collection. Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/the-righteous-shall-live-by-faith.jpg","title":"The Apostle Paul at his Writing Desk","artist":"Rembrandt, c. 1629–30","medium":"Oil painting","label":"Used on the evidence record","verses":"Habakkuk 2:3-4 · Hebrews 10:37-38","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/fear-not-your-god-will-come.jpg","title":"The Raising of Lazarus","artist":"Rembrandt, c. 1630–32","medium":"Oil painting","label":"Used on the evidence record","verses":"Zephaniah 3:15-16 · John 12:15","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/your-salvation-comes.jpg","title":"Simeon''s Song of Praise","artist":"Rembrandt, 1631","medium":"Oil painting","label":"Used on the evidence record","verses":"Isaiah 62:11 · Matthew 21:5","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/i-will-put-my-trust-in-him.jpg","title":"The Storm on the Sea of Galilee","artist":"Rembrandt, 1633","medium":"Oil painting","label":"Used on the evidence record","verses":"Isaiah 8:17 · Hebrews 2:13","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/cursed-is-everyone-hung-on-a-tree.jpg","title":"The Raising of the Cross","artist":"Rembrandt, c. 1633","medium":"Oil painting","label":"Used on the evidence record","verses":"Deuteronomy 21:23 · Galatians 3:13","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/nations-raging-against-the-lords-anointed.jpg","title":"Christ before Pilate (Ecce Homo)","artist":"Rembrandt, 1634","medium":"Oil sketch","label":"Used on the evidence record","verses":"Psalm 2:1-2 · Acts 4:25-26","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/the-deliverer-will-come-from-zion.jpg","title":"The Resurrection of Christ","artist":"Rembrandt, c. 1635–39","medium":"Oil painting","label":"Used on the evidence record","verses":"Isaiah 59:20-21 · Romans 11:26-27","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/his-feet-on-the-mount-of-olives.jpg","title":"The Ascension","artist":"Rembrandt, 1636","medium":"Oil painting","label":"Used on the evidence record","verses":"Zechariah 14:4","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/i-will-declare-your-name-to-my-brothers.jpg","title":"Christ and St Mary Magdalen at the Tomb","artist":"Rembrandt, 1638","medium":"Oil painting","label":"Used on the evidence record","verses":"Psalm 22:22 · Hebrews 2:12","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/he-took-up-our-infirmities.jpg","title":"Christ Healing the Sick (The Hundred Guilder Print)","artist":"Rembrandt, c. 1648","medium":"Etching","label":"Used on the evidence record","verses":"Isaiah 53:4 · Matthew 8:17","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/messianic-prophecies.jpg","title":"Christ with two disciples on the road to Emmaus","artist":"Workshop of Rembrandt, c. 1655","medium":"Pen and ink drawing","label":"Used on the blog post","verses":"Luke 24:13–27","credit":"University of Warsaw Library. Public domain, via Wikimedia Commons."},{"image":"/assets/images/rembrandt/the-sceptre-of-judah.jpg","title":"Jacob Blessing the Sons of Joseph","artist":"Rembrandt, 1656","medium":"Oil painting","label":"Used on the evidence record","verses":"Genesis 49:10","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/cut-off-from-the-people.jpg","title":"Peter and John Healing the Cripple at the Gate of the Temple","artist":"Rembrandt, 1659","medium":"Etching","label":"Used on the evidence record","verses":"Leviticus 23:29 · Acts 3:22-23","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/sanctify-the-lord-of-hosts.jpg","title":"The Denial of Peter","artist":"Rembrandt, 1660","medium":"Oil painting","label":"Used on the evidence record","verses":"Isaiah 8:12-13 · 1 Peter 3:14-15","credit":"Public domain. Source: Wikimedia Commons."},{"image":"/assets/images/rembrandt/when-i-take-away-their-sins.jpg","title":"The Return of the Prodigal Son","artist":"Rembrandt, c. 1668","medium":"Oil painting","label":"Used on the evidence record","verses":"Isaiah 27:9 · Romans 11:26-27","credit":"Public domain. Source: Wikimedia Commons."}]');

-- The ordered contents of a collection. api/models/collection.model.js writes it.
CREATE TABLE IF NOT EXISTS collection_items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    sort_order    INTEGER NOT NULL DEFAULT 0,
    kind          TEXT NOT NULL CHECK (kind IN ('text', 'record', 'list', 'slide')),
    record_type   TEXT CHECK (record_type IN ('evidence', 'witnesses', 'apologetics', 'world_events', 'blog_posts')),
    record_id     INTEGER,
    list_key      TEXT,
    -- The item's own words as JSON: a text block, or the picture and words of a slide.
    data          TEXT,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_collection_items_collection ON collection_items (collection_id, sort_order);

-- The two collections that a new site starts with, made from the collection_pages
-- seed above with the statements of migration 168.
INSERT OR IGNORE INTO collections (slug, title, description, description_plain, summary, kind, published_draft)
SELECT 'rembrandt', p.heading, p.above, s.words, s.words, 'slideshow', 1
  FROM collection_pages p
  JOIN (SELECT trim(replace(COALESCE(
          (SELECT description FROM page_cards WHERE card_url = '/collections/rembrandt.html'),
          'The 17 works by Rembrandt and his workshop that this site uses.'), '{count}', '')) AS words) s
 WHERE p.page_key = 'rembrandt';

INSERT OR IGNORE INTO collections (slug, title, description, description_plain, summary, kind, published_draft)
SELECT 'old-testament-prophecies', p.heading, p.above, s.words, s.words, 'page', 1
  FROM collection_pages p
  JOIN (SELECT trim(replace(COALESCE(
          (SELECT description FROM page_cards WHERE card_url = '/collections/old-testament-prophecies.html'),
          'Old Testament verses that the New Testament quotes and applies to Jesus.'), '{count}', '')) AS words) s
 WHERE p.page_key = 'old-testament-prophecies';

WITH pictures(image, alt, width, height, record_type, record_slug) AS (VALUES
    ('/assets/images/rembrandt/praise-from-childrens-mouths.jpg', 'Painting of Jesus raising a whip of cords as the money changers scramble over their overturned table', 594, 789, 'evidence', 'praise-from-childrens-mouths'),
    ('/assets/images/rembrandt/thirty-pieces-of-silver.jpg', 'Painting of a kneeling Judas throwing down the silver before the priests', 1219, 960, 'evidence', 'thirty-pieces-of-silver'),
    ('/assets/images/rembrandt/the-righteous-shall-live-by-faith.jpg', 'Painting of the elderly apostle Paul seated at his desk, deep in thought, with a book and a sword beside him', 602, 720, 'evidence', 'the-righteous-shall-live-by-faith'),
    ('/assets/images/rembrandt/fear-not-your-god-will-come.jpg', 'Painting of Jesus raising his hand over the open tomb as the pale Lazarus rises and onlookers recoil in amazement', 805, 960, 'evidence', 'fear-not-your-god-will-come'),
    ('/assets/images/rembrandt/your-salvation-comes.jpg', 'Painting of the aged Simeon holding the infant Jesus in a vast, dim temple, with Mary and Joseph kneeling in a pool of light', 757, 960, 'evidence', 'your-salvation-comes'),
    ('/assets/images/rembrandt/i-will-put-my-trust-in-him.jpg', 'Painting of the disciples struggling to hold a small boat together in huge waves while Jesus wakes at the stern', 635, 789, 'evidence', 'i-will-put-my-trust-in-him'),
    ('/assets/images/rembrandt/cursed-is-everyone-hung-on-a-tree.jpg', 'Painting of soldiers and labourers heaving the cross upright with Jesus nailed to it, against a dark sky', 591, 789, 'evidence', 'cursed-is-everyone-hung-on-a-tree'),
    ('/assets/images/rembrandt/nations-raging-against-the-lords-anointed.jpg', 'Brown oil sketch of Jesus, bound, presented to the crowd by Pilate as people shout below', 632, 789, 'evidence', 'nations-raging-against-the-lords-anointed'),
    ('/assets/images/rembrandt/the-deliverer-will-come-from-zion.jpg', 'Painting of an angel throwing open the lid of the tomb in a blaze of light as the soldiers tumble back and Christ rises', 580, 789, 'evidence', 'the-deliverer-will-come-from-zion'),
    ('/assets/images/rembrandt/his-feet-on-the-mount-of-olives.jpg', 'Painting of Christ rising into the sky in a burst of light above the disciples gathered on the mountain', 708, 960, 'evidence', 'his-feet-on-the-mount-of-olives'),
    ('/assets/images/rembrandt/i-will-declare-your-name-to-my-brothers.jpg', 'Painting of the risen Jesus, in a gardener''s hat, appearing to Mary Magdalene at dawn by the empty tomb', 653, 789, 'evidence', 'i-will-declare-your-name-to-my-brothers'),
    ('/assets/images/rembrandt/he-took-up-our-infirmities.jpg', 'Etching of Christ standing in light among the sick and poor who are brought to him', 1280, 919, 'evidence', 'he-took-up-our-infirmities'),
    ('/assets/images/rembrandt/messianic-prophecies.jpg', 'Pen and ink drawing of Jesus walking between two disciples on a country road, talking with them', 1233, 960, 'blog_posts', 'messianic-prophecies'),
    ('/assets/images/rembrandt/the-sceptre-of-judah.jpg', 'Painting of the aged Jacob in bed blessing Joseph''s two young sons while Joseph and his wife look on', 959, 813, 'evidence', 'the-sceptre-of-judah'),
    ('/assets/images/rembrandt/cut-off-from-the-people.jpg', 'Etching of Peter and John at the temple gate healing a lame man who sits begging before a crowd', 933, 789, 'evidence', 'cut-off-from-the-people'),
    ('/assets/images/rembrandt/sanctify-the-lord-of-hosts.jpg', 'Painting of a servant girl holding a candle to Peter''s face as soldiers question him, with Jesus looking back in the distance', 862, 789, 'evidence', 'sanctify-the-lord-of-hosts'),
    ('/assets/images/rembrandt/when-i-take-away-their-sins.jpg', 'Painting of a ragged son kneeling before his father, who lays his hands on his shoulders in welcome', 605, 789, 'evidence', 'when-i-take-away-their-sins')
)
INSERT INTO collection_items (collection_id, sort_order, kind, record_type, record_id, data)
SELECT c.id, slide.key, 'slide',
       CASE WHEN COALESCE(e.id, b.id) IS NULL THEN NULL ELSE pictures.record_type END,
       COALESCE(e.id, b.id),
       json_object(
         'image', pictures.image, 'alt', pictures.alt, 'width', pictures.width, 'height', pictures.height,
         'title', json_extract(slide.value, '$.title'), 'artist', json_extract(slide.value, '$.artist'),
         'medium', json_extract(slide.value, '$.medium'), 'label', json_extract(slide.value, '$.label'),
         'verses', json_extract(slide.value, '$.verses'), 'credit', json_extract(slide.value, '$.credit'))
  FROM collections c
  JOIN collection_pages p ON p.page_key = c.slug
  JOIN json_each(p.slides) AS slide
  JOIN pictures ON pictures.image = json_extract(slide.value, '$.image')
  LEFT JOIN evidence e ON pictures.record_type = 'evidence' AND e.slug = pictures.record_slug
  LEFT JOIN blog_posts b ON pictures.record_type = 'blog_posts' AND b.slug = pictures.record_slug
 WHERE c.slug = 'rembrandt'
   AND NOT EXISTS (SELECT 1 FROM collection_items i WHERE i.collection_id = c.id);

INSERT INTO collection_items (collection_id, sort_order, kind, data)
SELECT c.id, 1000, 'text', json_object('body', json(p.below))
  FROM collections c
  JOIN collection_pages p ON p.page_key = c.slug
 WHERE c.slug = 'rembrandt' AND p.below IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM collection_items i WHERE i.collection_id = c.id AND i.kind = 'text');

INSERT INTO collection_items (collection_id, sort_order, kind, list_key, data)
SELECT c.id, part.sort_order, part.kind, part.list_key, part.data
  FROM collections c
  JOIN (
    SELECT 0 AS sort_order, 'list' AS kind, 'ot-predictions' AS list_key, NULL AS data
    UNION ALL
    SELECT 1, 'text', NULL, json_object('body', json(below))
      FROM collection_pages WHERE page_key = 'old-testament-prophecies' AND below IS NOT NULL
  ) AS part
 WHERE c.slug = 'old-testament-prophecies'
   AND NOT EXISTS (SELECT 1 FROM collection_items i WHERE i.collection_id = c.id);

-- ── Shared footnotes ───────────────────────────────────────────────────────
-- A note reused by many records. Footnote nodes hold its id as noteId; the
-- model api/models/footnote-note.model.js rewrites those nodes in one transaction.
CREATE TABLE IF NOT EXISTS footnote_notes (
    id         INTEGER PRIMARY KEY,
    text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 1000),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ── Old addresses ───────────────────────────────────────────────────────────
-- api/models/redirect.model.js reads this when nginx finds no page file. The
-- triggers catch every writer, including scripts. A table rebuild drops its
-- trigger, so create it again. record_id is never reused (AUTOINCREMENT).
CREATE TABLE IF NOT EXISTS slug_redirects (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    record_table TEXT NOT NULL,
    old_slug     TEXT NOT NULL,
    record_id    INTEGER NOT NULL,
    UNIQUE (record_table, old_slug, record_id)
);

CREATE TRIGGER IF NOT EXISTS trg_evidence_slug_redirect
AFTER UPDATE OF slug ON evidence
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('evidence', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_archaeological_sites_slug_redirect
AFTER UPDATE OF slug ON archaeological_sites
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('archaeological_sites', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_timeline_data_slug_redirect
AFTER UPDATE OF slug ON timeline_data
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('timeline_data', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_witnesses_slug_redirect
AFTER UPDATE OF slug ON witnesses
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('witnesses', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_apologetics_slug_redirect
AFTER UPDATE OF slug ON apologetics
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('apologetics', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_world_events_slug_redirect
AFTER UPDATE OF slug ON world_events
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('world_events', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_context_essays_slug_redirect
AFTER UPDATE OF slug ON context_essays
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('context_essays', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_responses_slug_redirect
AFTER UPDATE OF slug ON responses
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('responses', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_historiography_slug_redirect
AFTER UPDATE OF slug ON historiography
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('historiography', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_blog_posts_slug_redirect
AFTER UPDATE OF slug ON blog_posts
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('blog_posts', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_news_articles_slug_redirect
AFTER UPDATE OF slug ON news_articles
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('news_articles', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_collections_slug_redirect
AFTER UPDATE OF slug ON collections
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('collections', OLD.slug, OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_challenges_slug_redirect
AFTER UPDATE OF slug ON challenges
WHEN OLD.slug IS NOT NEW.slug AND OLD.slug IS NOT NULL
BEGIN
    INSERT OR REPLACE INTO slug_redirects (record_table, old_slug, record_id)
    VALUES ('challenges', OLD.slug, OLD.id);
END;

-- =====================
-- DIAGRAMS
-- =====================

-- api/models/diagram.model.js reads and writes these tables.
CREATE TABLE IF NOT EXISTS diagrams (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    slug          TEXT UNIQUE NOT NULL,
    title         TEXT NOT NULL,
    diagram_class TEXT NOT NULL CHECK (diagram_class IN ('data', 'visual'))
);

-- element_key is the data-record value of an element in the page's drawing.
CREATE TABLE IF NOT EXISTS diagram_records (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    element_key TEXT NOT NULL,
    evidence_id INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
    PRIMARY KEY (diagram_id, element_key)
);
CREATE INDEX IF NOT EXISTS idx_diagram_records_evidence ON diagram_records (evidence_id);

INSERT OR IGNORE INTO diagrams (slug, title, diagram_class) VALUES
    ('life-diagram', 'Dating the Life of Jesus', 'data'),
    ('jerusalem-diagram', 'Jerusalem in the Time of Jesus', 'visual');

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('augustus', 'augustus'),
        ('tiberius', 'tiberius'),
        ('quirinius', 'quirinius'),
        ('herod-the-great', 'herod-the-great'),
        ('archelaus', 'archelaus'),
        ('herod-antipas', 'herod-antipas'),
        ('pontius-pilate', 'pontius-pilate'),
        ('caiaphas', 'caiaphas'),
        ('annas', 'annas'),
        ('birth', 'the-birth-of-jesus'),
        ('temple-46-years', 'the-first-cleansing-of-the-temple'),
        ('john-preaches', 'john-the-baptist-and-his-message'),
        ('baptism', 'the-baptism-of-jesus'),
        ('crucifixion-30', 'the-darkness-and-death-of-jesus'),
        ('census-journey', 'the-birth-of-jesus'),
        ('magi', 'the-visit-of-the-magi'),
        ('star', 'star'),
        ('boys', 'the-flight-to-egypt-and-the-slaughter-at-bethlehem'),
        ('presentation', 'the-presentation-in-the-temple'),
        ('death-of-herod', 'herod-the-great'),
        ('return-home', 'the-return-from-egypt-to-nazareth'),
        ('boy-in-temple', 'the-boy-jesus-visits-jerusalem'),
        ('first-passover', 'the-first-cleansing-of-the-temple'),
        ('second-passover', 'the-feeding-of-the-five-thousand'),
        ('earthquake', 'the-signs-at-the-death-of-jesus'),
        ('philip-the-tetrarch', 'philip-the-tetrarch'),
        ('mark-zechariah', 'the-birth-of-john-the-baptist-announced-to-zacharias'),
        ('mark-gabriel', 'the-birth-of-jesus-announced-to-mary'),
        ('mark-caiaphas', 'caiaphas'),
        ('mark-pilate', 'pontius-pilate'),
        ('mark-lysanias', 'lysanias'),
        ('mark-thirty', 'the-baptism-of-jesus'),
        ('mark-johndies', 'herods-fears-and-the-death-of-john-the-baptist')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = 'life-diagram';

INSERT OR IGNORE INTO diagrams (slug, title, diagram_class) VALUES
    ('birth-diagram', 'Dating the Birth of Jesus', 'data'),
    ('death-diagram', 'Dating the Death of Jesus', 'data');

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, e.id
FROM (
    SELECT column1 AS diagram, column2 AS element_key, column3 AS slug FROM (VALUES
        ('birth-diagram', 'herod-the-great', 'herod-the-great'),
        ('birth-diagram', 'archelaus', 'archelaus'),
        ('birth-diagram', 'quirinius', 'quirinius'),
        ('birth-diagram', 'birth', 'the-birth-of-jesus'),
        ('birth-diagram', 'augustus', 'augustus'),
        ('birth-diagram', 'tiberius', 'tiberius'),
        ('birth-diagram', 'herod-antipas', 'herod-antipas'),
        ('birth-diagram', 'magi', 'the-visit-of-the-magi'),
        ('birth-diagram', 'star', 'star'),
        ('birth-diagram', 'boys', 'the-flight-to-egypt-and-the-slaughter-at-bethlehem'),
        ('birth-diagram', 'presentation', 'the-presentation-in-the-temple'),
        ('birth-diagram', 'return-home', 'the-return-from-egypt-to-nazareth'),
        ('death-diagram', 'pontius-pilate', 'pontius-pilate'),
        ('death-diagram', 'tiberius', 'tiberius'),
        ('death-diagram', 'herod-antipas', 'herod-antipas'),
        ('death-diagram', 'caiaphas', 'caiaphas'),
        ('death-diagram', 'john-preaches', 'john-the-baptist-and-his-message'),
        ('death-diagram', 'baptism', 'the-baptism-of-jesus'),
        ('death-diagram', 'temple-46-years', 'the-first-cleansing-of-the-temple'),
        ('death-diagram', 'first-passover', 'the-first-cleansing-of-the-temple'),
        ('death-diagram', 'second-passover', 'the-feeding-of-the-five-thousand'),
        ('death-diagram', 'crucifixion-30', 'the-darkness-and-death-of-jesus'),
        ('death-diagram', 'earthquake', 'the-signs-at-the-death-of-jesus'),
        ('death-diagram', 'philip-the-tetrarch', 'philip-the-tetrarch')
    )
) l
JOIN evidence e ON e.slug = l.slug
JOIN diagrams d ON d.slug = l.diagram;

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('thirty', 'the-baptism-of-jesus'),
        ('caesar-flag', 'the-second-appearance-before-pilate'),
        ('ministry-pass1', 'the-first-cleansing-of-the-temple'),
        ('ministry-pass2', 'the-feeding-of-the-five-thousand'),
        ('ministry-death', 'the-darkness-and-death-of-jesus')
    )
) l
JOIN evidence s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'death-diagram';

-- A link from a part of a diagram to a witness, the source behind a data point.
CREATE TABLE IF NOT EXISTS diagram_witnesses (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    element_key TEXT NOT NULL,
    witness_id  INTEGER NOT NULL REFERENCES witnesses(id) ON DELETE CASCADE,
    PRIMARY KEY (diagram_id, element_key)
);
CREATE INDEX IF NOT EXISTS idx_diagram_witnesses_witness ON diagram_witnesses (witness_id);

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('source-temple', 'antiquities-of-the-jews'),
        ('source-tiberius', 'annals-1-5-7'),
        ('source-josephus-pilate', 'antiquities-of-the-jews'),
        ('source-caiaphas', 'antiquities-of-the-jews'),
        ('source-tacitus', 'annals-15-44'),
        ('source-sediment', 'an-early-first-century-earthquake-in-the-dead-sea')
    )
) l
JOIN witnesses s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'death-diagram';

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, 'source-eclipse-1bc', s.id
FROM witnesses s
JOIN diagrams d ON d.slug = 'birth-diagram'
WHERE s.slug = 'lunar-eclipse-of-10-january-1-bc';

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, 'source-suetonius', s.id
FROM witnesses s
JOIN diagrams d ON d.slug = 'death-diagram'
WHERE s.slug = 'the-twelve-caesars-life-of-tiberius';

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, 'source-antioch-coins', s.id
FROM witnesses s
JOIN diagrams d ON d.slug = 'death-diagram'
WHERE s.slug = 'coins-of-antioch-in-the-time-of-tiberius';

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('source-eclipse', 'antiquities-of-the-jews'),
        ('source-archelaus', 'antiquities-of-the-jews'),
        ('source-temple', 'antiquities-of-the-jews'),
        ('source-judas', 'antiquities-of-the-jews'),
        ('source-caiaphas', 'antiquities-of-the-jews'),
        ('source-agrippa', 'antiquities-of-the-jews'),
        ('source-josephus-john', 'antiquities-of-the-jews'),
        ('source-tertullian', 'apologeticus-against-marcion-and-on-the-flesh-of-christ'),
        ('source-hanshu', 'han-shu-book-of-han'),
        ('source-tiberius', 'annals-1-5-7'),
        ('source-tacitus', 'annals-15-44'),
        ('source-suetonius', 'the-twelve-caesars-life-of-claudius'),
        ('source-resgestae', 'res-gestae-divi-augusti'),
        ('source-coin', 'coin-of-herod-antipas-year-43'),
        ('source-sediment', 'an-early-first-century-earthquake-in-the-dead-sea'),
        ('source-gallio', 'gallio-inscription'),
        ('source-nasa', 'five-millennium-catalog-of-lunar-eclipses'),
        ('source-lysanias', 'abila-inscription-of-lysanias')
    )
) l
JOIN witnesses s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'life-diagram';

INSERT OR IGNORE INTO diagram_records (diagram_id, element_key, evidence_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('death-of-herod', 'herod-the-great'),
        ('reckoning', 'the-flight-to-egypt-and-the-slaughter-at-bethlehem')
    )
) l
JOIN evidence s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'birth-diagram';

INSERT OR IGNORE INTO diagram_witnesses (diagram_id, element_key, witness_id)
SELECT d.id, l.element_key, s.id
FROM (
    SELECT column1 AS element_key, column2 AS slug FROM (VALUES
        ('source-resgestae', 'res-gestae-divi-augusti'),
        ('source-hanshu', 'han-shu-book-of-han'),
        ('source-coin', 'coin-of-herod-antipas-year-43'),
        ('source-tiburtinus', 'lapis-tiburtinus'),
        ('source-ils', 'pisidian-antioch-inscription-of-quirinius'),
        ('source-war', 'annals-3-48'),
        ('source-adviser', 'annals-3-48'),
        ('source-census', 'antiquities-of-the-jews'),
        ('source-favour', 'antiquities-of-the-jews'),
        ('source-sons', 'antiquities-of-the-jews'),
        ('source-prophecy', 'antiquities-of-the-jews'),
        ('source-antipater', 'antiquities-of-the-jews'),
        ('source-teacher', 'antiquities-of-the-jews'),
        ('source-hippodrome', 'antiquities-of-the-jews'),
        ('source-spring', 'antiquities-of-the-jews'),
        ('source-exile', 'antiquities-of-the-jews')
    )
) l
JOIN witnesses s ON s.slug = l.slug
JOIN diagrams d ON d.slug = 'birth-diagram';

-- A row holds what the admin changed about one part of a diagram. A NULL label
-- or highlight means "as the page has it". element_key is a data-record,
-- data-key or data-band value of the drawing, or the key of a drawn part.
-- step_number places the part in the highlight sequence; NULL leaves it out.
CREATE TABLE IF NOT EXISTS diagram_parts (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    element_key TEXT NOT NULL,
    shape       TEXT NOT NULL CHECK (shape IN ('drawn', 'box', 'pin')),
    x           REAL,
    y           REAL,
    width       REAL,
    height      REAL,
    label_title TEXT,
    label_text  TEXT,
    highlight   INTEGER CHECK (highlight IN (0, 1)),
    step_number INTEGER CHECK (step_number >= 1),
    PRIMARY KEY (diagram_id, element_key)
);

-- One line of words that the admin changed. text_key is the data-text of the
-- line in the page, so a renamed key leaves its row with no line.
CREATE TABLE IF NOT EXISTS diagram_texts (
    diagram_id  INTEGER NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    text_key    TEXT NOT NULL,
    body        TEXT NOT NULL,
    PRIMARY KEY (diagram_id, text_key)
);
