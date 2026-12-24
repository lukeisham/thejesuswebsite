-- Migration 111: Add the Spiritual Entities category and list, and the Trinity and God fields.
--
-- Need: spiritual beings such as angels and demons need their own
-- gospel_category and resource list. A person record also needs to say that it
-- is God, and which person of the Trinity it is.
--
-- Fix: add 'spiritual-entities' to the gospel_category CHECK of evidence and the
-- list_key CHECK of resources, and add evidence.trinity_person and
-- evidence.is_god. SQLite cannot change a CHECK in place, so both tables are
-- rebuilt as migration 058 does it. No row changes.
--
-- `.bail on` and the one transaction mean a failed copy changes nothing. A
-- column that the copy would leave behind makes the title NULL, which fails.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/111_add_spiritual_entities_and_trinity.sql

.bail on

PRAGMA foreign_keys = OFF;

BEGIN;

-- On evidence but writes resources, so it would block the resources rename.
DROP TRIGGER IF EXISTS resources_evidence_sync;


DROP TABLE IF EXISTS evidence_new;

CREATE TABLE evidence_new (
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
    gospel_category     TEXT CHECK (gospel_category IN ('theme', 'events', 'parables', 'sayings-and-sermons', 'people', 'objects', 'places', 'miracles', 'ot-predictions', 'spiritual-entities')),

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
    updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO evidence_new (id, title, slug, description, description_plain, primary_verse, secondary_verse, image, image_alt, image_caption, image_width, image_height, image_display_path, thumbnail_path, gospel_category, timeline_era, timeline_period, map_location, timeline_offset_x, timeline_offset_y, metadata_keywords, ai_uses, published_draft, version_update, created_at, updated_at)
SELECT
    id,
    CASE WHEN (SELECT count(*) FROM pragma_table_info('evidence')) = 26
          AND (SELECT count(*) FROM pragma_table_info('evidence') WHERE name IN ('id', 'title', 'slug', 'description', 'description_plain', 'primary_verse', 'secondary_verse', 'image', 'image_alt', 'image_caption', 'image_width', 'image_height', 'image_display_path', 'thumbnail_path', 'gospel_category', 'timeline_era', 'timeline_period', 'map_location', 'timeline_offset_x', 'timeline_offset_y', 'metadata_keywords', 'ai_uses', 'published_draft', 'version_update', 'created_at', 'updated_at')) = 26
         THEN title END,
    slug,
    description,
    description_plain,
    primary_verse,
    secondary_verse,
    image,
    image_alt,
    image_caption,
    image_width,
    image_height,
    image_display_path,
    thumbnail_path,
    gospel_category,
    timeline_era,
    timeline_period,
    map_location,
    timeline_offset_x,
    timeline_offset_y,
    metadata_keywords,
    ai_uses,
    published_draft,
    version_update,
    created_at,
    updated_at
FROM evidence;

DROP TABLE IF EXISTS evidence_fts;
DROP TABLE evidence;
ALTER TABLE evidence_new RENAME TO evidence;

CREATE VIRTUAL TABLE evidence_fts USING fts5(
    title, description_plain, primary_verse, metadata_keywords,
    content='evidence', content_rowid='id'
);
INSERT INTO evidence_fts(evidence_fts) VALUES ('rebuild');

DROP TABLE IF EXISTS resources_new;

CREATE TABLE resources_new (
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

INSERT INTO resources_new (id, list_key, resource_title, resource_url, resource_description, biblical_name, pleiades_number, map_keys, sort_order, published_draft, in_holding_pen, item_type, evidence_id)
SELECT
    id,
    list_key,
    CASE WHEN (SELECT count(*) FROM pragma_table_info('resources')) = 13
          AND (SELECT count(*) FROM pragma_table_info('resources') WHERE name IN ('id', 'list_key', 'resource_title', 'resource_url', 'resource_description', 'biblical_name', 'pleiades_number', 'map_keys', 'sort_order', 'published_draft', 'in_holding_pen', 'item_type', 'evidence_id')) = 13
         THEN resource_title END,
    resource_url,
    resource_description,
    biblical_name,
    pleiades_number,
    map_keys,
    sort_order,
    published_draft,
    in_holding_pen,
    item_type,
    evidence_id
FROM resources;

DROP TABLE IF EXISTS resources_fts;
DROP TABLE resources;
ALTER TABLE resources_new RENAME TO resources;

CREATE VIRTUAL TABLE resources_fts USING fts5(
    resource_title, resource_description,
    content='resources', content_rowid='id'
);
INSERT INTO resources_fts(resources_fts) VALUES ('rebuild');

CREATE INDEX idx_resources_holding_pen ON resources (in_holding_pen);
CREATE UNIQUE INDEX idx_resources_evidence_list ON resources (evidence_id, list_key)
    WHERE evidence_id IS NOT NULL;
CREATE INDEX idx_evidence_published        ON evidence (published_draft);
CREATE INDEX idx_evidence_places_published ON evidence (id)
    WHERE gospel_category = 'places' AND published_draft = 1;
CREATE INDEX idx_evidence_timeline_era     ON evidence (timeline_era);
CREATE INDEX idx_evidence_timeline_period  ON evidence (timeline_period);
CREATE INDEX idx_evidence_map_location     ON evidence (map_location);
CREATE INDEX idx_resources_list_published_holding_sort ON resources (list_key, published_draft, in_holding_pen, sort_order, id);
CREATE TRIGGER evidence_fts_ai AFTER INSERT ON evidence BEGIN
    INSERT INTO evidence_fts(rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description_plain, new.primary_verse, new.metadata_keywords);
END;
CREATE TRIGGER evidence_fts_ad AFTER DELETE ON evidence BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description_plain, old.primary_verse, old.metadata_keywords);
END;
CREATE TRIGGER resources_fts_ai AFTER INSERT ON resources BEGIN
    INSERT INTO resources_fts(rowid, resource_title, resource_description)
    VALUES (new.id, new.resource_title, new.resource_description);
END;
CREATE TRIGGER resources_fts_ad AFTER DELETE ON resources BEGIN
    INSERT INTO resources_fts(resources_fts, rowid, resource_title, resource_description)
    VALUES ('delete', old.id, old.resource_title, old.resource_description);
END;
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
CREATE TRIGGER resources_fts_au AFTER UPDATE ON resources
WHEN NEW.resource_title IS NOT OLD.resource_title
   OR NEW.resource_description IS NOT OLD.resource_description
BEGIN
    INSERT INTO resources_fts(resources_fts, rowid, resource_title, resource_description)
    VALUES ('delete', old.id, old.resource_title, old.resource_description);
    INSERT INTO resources_fts(rowid, resource_title, resource_description)
    VALUES (new.id, new.resource_title, new.resource_description);
END;

COMMIT;

PRAGMA foreign_keys = ON;
