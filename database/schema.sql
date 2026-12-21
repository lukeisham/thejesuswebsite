-- SQLite schema for thejesuswebsite
-- The authoritative schema. deploy.sh builds a fresh database from it, and
-- api/tests/helpers/db.js builds each test database from it. A migration that
-- changes the structure changes this file in the same commit (MIG-4).
-- api/config.js turns foreign keys on for every connection (SQL-8).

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
    gospel_category     TEXT CHECK (gospel_category IN ('theme', 'events', 'parables', 'sayings-and-sermons', 'people', 'objects', 'places', 'miracles', 'ot-predictions')),

    timeline_era        TEXT CHECK (timeline_era IN ('PreIncarnation', 'OldTestament', 'EarlyLife', 'Life', 'GalileeMinistry', 'JudeanMinistry', 'PassionWeek', 'Post-Passion')),

    timeline_period     TEXT CHECK (timeline_period IN (
                            'PreIncarnation',
                            'OldTestamentLaw', 'OldTestamentHistory', 'OldTestamentPsalmsEarly',
                            'OldTestamentPsalmsLater', 'OldTestamentIsaiahEarly', 'OldTestamentIsaiahLater',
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

    map_x               REAL,
    map_y               REAL,

    timeline_offset_x   REAL,
    timeline_offset_y   REAL,

    -- Relationships & Metadata
    metadata_keywords   TEXT,

    -- Publishing & Versioning
    published_draft     INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    version_update      INTEGER DEFAULT 1,

    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP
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
    -- Manuscript registry fields (migration 059). Display date and start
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
    -- Normalised technical name, maintained by the models on every write;
    -- the partial unique index below makes duplicates impossible.
    manuscript_number_key TEXT,
    title TEXT,
    external_url TEXT,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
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
    doi                TEXT,
    author_bio         TEXT,
    abstract           TEXT,
    strength           INTEGER CHECK (strength IS NULL OR strength BETWEEN 1 AND 5),
    response_thumbnail     TEXT,
    response_thumbnail_alt TEXT,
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
    doi              TEXT,
    author_bio       TEXT,
    abstract         TEXT,
    essay_thumbnail     TEXT,
    essay_thumbnail_alt TEXT,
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
    doi                   TEXT,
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
    mla_journal_page_reference TEXT,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1))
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
    metadata_keywords      TEXT
);

CREATE TABLE wikipedia_articles (
    id                                     INTEGER PRIMARY KEY AUTOINCREMENT,
    slug                                   TEXT UNIQUE NOT NULL,
    wikipedia_article_title                TEXT,
    wikipedia_article_url                  TEXT,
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
    -- Collections stay plain: the shadow repeats the description for
    -- plain-text consumers.
    description_plain  TEXT,
    published_draft INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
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
    'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting about 300 historical data points from the four gospels.',
    'https://thejesuswebsite.org/assets/images/jesus_walking_on_water.jpg'
);

CREATE TABLE resources (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    list_key             TEXT NOT NULL CHECK (list_key IN (
                             'sermons-and-sayings', 'parables', 'objects', 'people', 'sites',
                             'ot-verses', 'ot-predictions', 'internal-witnesses', 'external-witnesses', 'places',
                             'world-events', 'miracles', 'events', 'apologetics',
                             'manuscripts', 'sources'
                         )),
    resource_title       TEXT NOT NULL,
    resource_url         TEXT,
    resource_description TEXT,
    -- resource.model.js reads these three; migrations 069 and 070 add the same
    -- fields. A mismatch breaks the Places list on an upgraded database.
    biblical_name        TEXT,
    pleiades_number      TEXT,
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
  ('roman-empire', 'Roman Empire', 'The Roman Empire in the first century AD, showing the broader Mediterranean context of the New Testament.', '/assets/images/maps/roman-empire.svg?v=4'),
  ('levant',       'The Levant',  'The Levant region during the first century, covering the areas of ancient Israel, Syria, and surrounding territories.', '/assets/images/maps/levant.svg?v=4'),
  ('judea',        'Judea',       'The region of Judea during the time of Jesus, including key locations like Jerusalem, Bethlehem, and Jericho.', '/assets/images/maps/judea.svg?v=4'),
  ('galilee',      'Galilee',     'The region of Galilee, where Jesus spent most of his ministry, including Capernaum, Nazareth, and the Sea of Galilee.', '/assets/images/maps/galilee.svg?v=4'),
  ('jerusalem',    'Jerusalem',   'A first-century plan of Jerusalem showing the Temple Mount, First and Second Walls, Kidron and Hinnom Valleys, Mount of Olives, and the districts of the Upper City, Lower City, and City of David.', '/assets/images/maps/jerusalem.svg?v=7');

CREATE TABLE map_pins (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    map_id      INTEGER NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
    evidence_id INTEGER REFERENCES evidence(id) ON DELETE SET NULL,
    label       TEXT,
    x           REAL NOT NULL,
    y           REAL NOT NULL,
    lat         REAL,
    lng         REAL
);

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
    is_decorative INTEGER NOT NULL DEFAULT 0 CHECK (is_decorative IN (0, 1)),
    tags          TEXT,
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
-- INDEXES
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
CREATE INDEX idx_arbor_edges_source        ON arbor_edges (source_id);
CREATE INDEX idx_arbor_edges_target        ON arbor_edges (target_id);
CREATE INDEX idx_arbor_nodes_evidence      ON arbor_nodes (evidence_id);

-- Responses per challenge
CREATE INDEX idx_responses_challenge_id     ON responses (challenge_id);

-- Historiography period grouping
CREATE INDEX idx_historiography_period     ON historiography (historiography_period);
-- Admin list sorts with no WHERE and mixed directions; the index must match both (see getAllAdmin()).
CREATE INDEX idx_historiography_admin_sort ON historiography (period_sort_order ASC, created_at DESC);

-- Ranking queries
CREATE INDEX idx_challenges_rank           ON challenges (challenge_rank_number);
CREATE INDEX idx_wikipedia_rank            ON wikipedia_articles (wikipedia_article_rank_number);
CREATE INDEX idx_wikipedia_article_signals ON wikipedia_article_signals (wikipedia_article_id); -- fast lookup of all signals for an article (stone-wall widget)

-- Analytics dashboard queries
CREATE INDEX idx_analytics_page            ON analytics (page);
CREATE INDEX idx_analytics_visited_at      ON analytics (visited_at);
CREATE INDEX idx_analytics_is_bot          ON analytics (is_bot);
-- Composite index for getTopPagesWithTrend()'s per-page date-range JOIN.
CREATE INDEX idx_analytics_page_visited_at ON analytics (page, visited_at);
-- Picture grid sorts and metadata-gap filters, and the upload hash lookup
CREATE INDEX idx_pictures_created_at    ON pictures (created_at, id);
CREATE INDEX idx_pictures_image_path    ON pictures (image_path);
CREATE INDEX idx_pictures_content_hash  ON pictures (content_hash, id);
CREATE INDEX idx_pictures_file_name     ON pictures (replace(image_path, rtrim(image_path, replace(image_path, '/', '')), '') COLLATE NOCASE, id);
CREATE INDEX idx_pictures_missing_alt   ON pictures (created_at, id)
    WHERE is_decorative = 0 AND (alt IS NULL OR trim(alt) = '');
CREATE INDEX idx_pictures_missing_caption ON pictures (created_at, id)
    WHERE caption IS NULL OR trim(caption) = '';
CREATE INDEX idx_pictures_missing_credit  ON pictures (created_at, id)
    WHERE credit IS NULL OR trim(credit) = '';

-- Map pins
CREATE INDEX idx_map_pins_map_id ON map_pins (map_id);
CREATE INDEX idx_map_pins_evidence_id      ON map_pins (evidence_id);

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
CREATE INDEX idx_resources_list_key             ON resources (list_key);
CREATE INDEX idx_collection_evidence_collection ON collection_evidence (collection_id);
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
-- issues a SECOND UPDATE on the row (to bump updated_at). Under SQLite >= 3.53's
-- stricter FTS5, if the FTS sync runs BEFORE that second UPDATE, the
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


-- deploy.sh skips migrations when creating a fresh database, so these map-only
-- rows must stay aligned with migration 069 or fresh and upgraded Places lists diverge.
WITH place_seeds(resource_title, map_keys, seed_order) AS (
  VALUES
    ('Mt. of Olives', 'judea', 0),
    ('Ramah', 'judea', 1),
    ('Nain', 'galilee', 2),
    ('Endor', 'galilee', 3),
    ('Shunem', 'galilee', 4),
    ('Gath-hepher', 'galilee', 5),
    ('Japhia', 'galilee', 6),
    ('Abel-beth-maachah', 'galilee', 7),
    ('Bay of Acre', 'galilee', 8),
    ('Harod', 'galilee', 9),
    ('Mt. Meron', 'galilee', 10),
    ('Mt. Gilboa', 'galilee', 11),
    ('Hill of Moreh', 'galilee', 12),
    ('Horns of Hattin', 'galilee', 13),
    ('Judean Hills', 'judea', 14),
    ('MOESIA', 'roman-empire', 15),
    ('BOSPORUS', 'roman-empire', 16),
    ('UPPER CITY', 'jerusalem', 17),
    ('LOWER CITY', 'jerusalem', 18),
    ('SECOND QUARTER', 'jerusalem', 19),
    ('KIDRON VALLEY', 'jerusalem', 20),
    ('VALLEY OF HINNOM (GEHENNA)', 'jerusalem', 21),
    ('TYROPOEON VALLEY', 'jerusalem', 22),
    ('Bezetha', 'jerusalem', 23),
    ('Mount of Offence', 'jerusalem', 24),
    ('Antonia', 'jerusalem', 25),
    ('Golgotha', 'jerusalem', 26),
    ('Garden Tomb', 'jerusalem', 27),
    ('Herod''s Palace', 'jerusalem', 28),
    ('Gennath Gate', 'jerusalem', 29),
    ('Essene Gate', 'jerusalem', 30),
    ('Upper Room (trad.)', 'jerusalem', 31),
    ('Hasmonean palace', 'jerusalem', 32),
    ('Xystus', 'jerusalem', 33),
    ('Pool of Bethesda', 'jerusalem', 34),
    ('Struthion Pool', 'jerusalem', 35),
    ('Pool of the Towers (Hezekiah''s Pool)', 'jerusalem', 36),
    ('Serpents'' Pool?', 'jerusalem', 37),
    ('Pool of Siloam', 'jerusalem', 38),
    ('Gihon Spring', 'jerusalem', 39),
    ('Gethsemane', 'jerusalem', 40),
    ('Kidron tombs (Absalom, Zechariah)', 'jerusalem', 41),
    ('Akeldama (trad.)', 'jerusalem', 42),
    ('Royal Stoa', 'jerusalem', 43),
    ('Solomon''s Portico', 'jerusalem', 44)
)
INSERT INTO resources (list_key, resource_title, sort_order, published_draft, in_holding_pen, item_type, pleiades_number, map_keys)
SELECT 'places', resource_title, seed_order, 1, 0, 'item', NULL, map_keys
FROM place_seeds;
