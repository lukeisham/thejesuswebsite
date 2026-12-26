-- Migration 125: Add the Discourses category.
--
-- Need: a long teaching or dialogue of Jesus is neither a sermon nor a short
-- saying, so it needs its own gospel_category.
--
-- Fix: add 'discourses' to the gospel_category CHECK of evidence. No record
-- changes its category. SQLite cannot change a CHECK in place, so the table is
-- rebuilt.
--
-- `.bail on` and the one transaction mean a failed copy changes nothing. A
-- column that the copy would leave behind makes the title NULL, which fails.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/125_add_discourses_category.sql

.bail on

PRAGMA foreign_keys = OFF;

BEGIN;

-- On evidence but writes resources, so it is made again after the rename.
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
    people_group        TEXT CHECK (people_group IN ('family-and-birth', 'twelve-and-followers', 'healed', 'gentiles-and-samaritans', 'children-and-others', 'rulers-priests-and-trial'))
);

INSERT INTO evidence_new (id, title, slug, description, description_plain, primary_verse, secondary_verse, image, image_alt, image_caption, image_width, image_height, image_display_path, thumbnail_path, gospel_category, trinity_person, is_god, timeline_era, timeline_period, map_location, timeline_offset_x, timeline_offset_y, metadata_keywords, ai_uses, published_draft, version_update, created_at, updated_at, people_group)
SELECT
    id,
    CASE WHEN (SELECT count(*) FROM pragma_table_info('evidence')) = 29
          AND (SELECT count(*) FROM pragma_table_info('evidence') WHERE name IN ('id', 'title', 'slug', 'description', 'description_plain', 'primary_verse', 'secondary_verse', 'image', 'image_alt', 'image_caption', 'image_width', 'image_height', 'image_display_path', 'thumbnail_path', 'gospel_category', 'trinity_person', 'is_god', 'timeline_era', 'timeline_period', 'map_location', 'timeline_offset_x', 'timeline_offset_y', 'metadata_keywords', 'ai_uses', 'published_draft', 'version_update', 'created_at', 'updated_at', 'people_group')) = 29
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
    trinity_person,
    is_god,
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
    updated_at,
    people_group
FROM evidence;

DROP TABLE IF EXISTS evidence_fts;
DROP TABLE evidence;
ALTER TABLE evidence_new RENAME TO evidence;

CREATE VIRTUAL TABLE evidence_fts USING fts5(
    title, description_plain, primary_verse, metadata_keywords,
    content='evidence', content_rowid='id'
);
INSERT INTO evidence_fts(evidence_fts) VALUES ('rebuild');

CREATE INDEX IF NOT EXISTS idx_evidence_published        ON evidence (published_draft);
CREATE INDEX IF NOT EXISTS idx_evidence_places_published ON evidence (id)
    WHERE gospel_category = 'places' AND published_draft = 1;
CREATE INDEX IF NOT EXISTS idx_evidence_timeline_era     ON evidence (timeline_era);
CREATE INDEX IF NOT EXISTS idx_evidence_timeline_period  ON evidence (timeline_period);
CREATE INDEX IF NOT EXISTS idx_evidence_map_location     ON evidence (map_location);
CREATE TRIGGER IF NOT EXISTS evidence_fts_ai AFTER INSERT ON evidence BEGIN
    INSERT INTO evidence_fts(rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description_plain, new.primary_verse, new.metadata_keywords);
END;
CREATE TRIGGER IF NOT EXISTS evidence_fts_ad AFTER DELETE ON evidence BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description_plain, old.primary_verse, old.metadata_keywords);
END;
CREATE TRIGGER IF NOT EXISTS resources_evidence_sync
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
CREATE TRIGGER IF NOT EXISTS evidence_updated_at
AFTER UPDATE ON evidence
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE evidence SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS evidence_fts_au AFTER UPDATE ON evidence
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

COMMIT;

PRAGMA foreign_keys = ON;
