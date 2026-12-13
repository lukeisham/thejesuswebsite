-- Migration 054: Split the Old Testament timeline period into eight periods
--
-- Need: every Old Testament evidence record shares the one 'OldTestament'
-- period, so about a hundred records sit in a single 100 px slot on the
-- timeline and their labels overlap until none can be read. A slot holds about
-- a dozen readable labels.
--
-- Fix: replace 'OldTestament' in the timeline_period CHECK with eight periods
-- in canonical book order, each holding a dozen or so records:
--   OldTestamentLaw           Genesis to Deuteronomy
--   OldTestamentHistory       Joshua to Esther, and Job
--   OldTestamentPsalmsEarly   Psalms 1-41
--   OldTestamentPsalmsLater   Psalms 42-150, Proverbs, Ecclesiastes, Song of Songs
--   OldTestamentIsaiahEarly   Isaiah 1-39
--   OldTestamentIsaiahLater   Isaiah 40-66
--   OldTestamentMajorProphets Jeremiah, Lamentations, Ezekiel, Daniel
--   OldTestamentMinorProphets Hosea to Malachi
-- Each row in 'OldTestament' moves to the period of the book and chapter that
-- its primary_verse names ("Book chapter:verse"). A row whose verse names no
-- Old Testament book gets a NULL period and shows in the admin's unplaced list
-- for a hand choice. timeline_era stays 'OldTestament' for all of them.
--
-- SQLite cannot change a CHECK in place, so the table is rebuilt the way
-- migration 008 does it: CREATE evidence_new, copy, DROP evidence, RENAME. The
-- FTS table, its triggers and the indexes are recreated as schema.sql has them.
--
-- `.bail on` stops the sqlite3 shell at the first error. Without it the shell
-- carries on past a failed copy and the DROP still runs, losing every row; with
-- it the open transaction is rolled back and nothing changes. Re-running is
-- safe: rows already in the new periods are copied as they are.
--
-- The copy names all 26 columns of evidence. If the live table has any other
-- column, the copy sets title to NULL so the NOT NULL check fails and the run
-- stops before the DROP, rather than losing that column's data.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/054_split_old_testament_periods.sql

.bail on

PRAGMA foreign_keys = OFF;

BEGIN;

DROP TABLE IF EXISTS evidence_new;

CREATE TABLE evidence_new (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,

    -- Core Content
    title               TEXT NOT NULL,
    slug                TEXT UNIQUE NOT NULL,
    description         TEXT,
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
    gospel_category     TEXT CHECK (gospel_category IN ('theme', 'events', 'parables', 'sayings-and-sermons', 'people', 'objects', 'places', 'miracles')),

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

INSERT INTO evidence_new (
    id, title, slug, description, primary_verse, secondary_verse,
    image, image_alt, image_caption, image_width, image_height, image_display_path,
    thumbnail_path, gospel_category, timeline_era, timeline_period, map_location, map_x,
    map_y, timeline_offset_x, timeline_offset_y, metadata_keywords, published_draft, version_update,
    created_at, updated_at
)
SELECT
    id,
    -- title becomes NULL, and its NOT NULL check stops the run before the DROP,
    -- if the old table holds a column that this copy would leave behind.
    CASE WHEN (SELECT count(*) FROM pragma_table_info('evidence')) = 26
          AND (SELECT count(*) FROM pragma_table_info('evidence') WHERE name IN (
            'id', 'title', 'slug', 'description', 'primary_verse', 'secondary_verse',
            'image', 'image_alt', 'image_caption', 'image_width', 'image_height', 'image_display_path',
            'thumbnail_path', 'gospel_category', 'timeline_era', 'timeline_period', 'map_location', 'map_x',
            'map_y', 'timeline_offset_x', 'timeline_offset_y', 'metadata_keywords', 'published_draft', 'version_update',
            'created_at', 'updated_at'
          )) = 26
         THEN title END AS title,
    slug,
    description,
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
    CASE WHEN timeline_period = 'OldTestament' THEN
        CASE
            WHEN primary_verse LIKE 'Genesis %' OR primary_verse LIKE 'Exodus %'
              OR primary_verse LIKE 'Leviticus %' OR primary_verse LIKE 'Numbers %'
              OR primary_verse LIKE 'Deuteronomy %'
                THEN 'OldTestamentLaw'
            WHEN primary_verse LIKE 'Joshua %' OR primary_verse LIKE 'Judges %'
              OR primary_verse LIKE 'Ruth %'
              OR primary_verse LIKE '1 Samuel %' OR primary_verse LIKE '2 Samuel %'
              OR primary_verse LIKE '1 Kings %' OR primary_verse LIKE '2 Kings %'
              OR primary_verse LIKE '1 Chronicles %' OR primary_verse LIKE '2 Chronicles %'
              OR primary_verse LIKE 'Ezra %' OR primary_verse LIKE 'Nehemiah %'
              OR primary_verse LIKE 'Esther %' OR primary_verse LIKE 'Job %'
                THEN 'OldTestamentHistory'
            WHEN primary_verse LIKE 'Psalm %' AND CAST(substr(primary_verse, 7) AS INTEGER) BETWEEN 1 AND 41
                THEN 'OldTestamentPsalmsEarly'
            WHEN primary_verse LIKE 'Psalms %' AND CAST(substr(primary_verse, 8) AS INTEGER) BETWEEN 1 AND 41
                THEN 'OldTestamentPsalmsEarly'
            WHEN primary_verse LIKE 'Psalm %' OR primary_verse LIKE 'Psalms %'
              OR primary_verse LIKE 'Proverbs %' OR primary_verse LIKE 'Ecclesiastes %'
              OR primary_verse LIKE 'Song of %'
                THEN 'OldTestamentPsalmsLater'
            WHEN primary_verse LIKE 'Isaiah %' AND CAST(substr(primary_verse, 8) AS INTEGER) BETWEEN 1 AND 39
                THEN 'OldTestamentIsaiahEarly'
            WHEN primary_verse LIKE 'Isaiah %'
                THEN 'OldTestamentIsaiahLater'
            WHEN primary_verse LIKE 'Jeremiah %' OR primary_verse LIKE 'Lamentations %'
              OR primary_verse LIKE 'Ezekiel %' OR primary_verse LIKE 'Daniel %'
                THEN 'OldTestamentMajorProphets'
            WHEN primary_verse LIKE 'Hosea %' OR primary_verse LIKE 'Joel %'
              OR primary_verse LIKE 'Amos %' OR primary_verse LIKE 'Obadiah %'
              OR primary_verse LIKE 'Jonah %' OR primary_verse LIKE 'Micah %'
              OR primary_verse LIKE 'Nahum %' OR primary_verse LIKE 'Habakkuk %'
              OR primary_verse LIKE 'Zephaniah %' OR primary_verse LIKE 'Haggai %'
              OR primary_verse LIKE 'Zechariah %' OR primary_verse LIKE 'Malachi %'
                THEN 'OldTestamentMinorProphets'
            ELSE NULL
        END
    ELSE timeline_period END AS timeline_period,
    map_location,
    map_x,
    map_y,
    timeline_offset_x,
    timeline_offset_y,
    metadata_keywords,
    published_draft,
    version_update,
    created_at,
    updated_at
FROM evidence;

DROP TRIGGER IF EXISTS evidence_fts_ai;
DROP TRIGGER IF EXISTS evidence_fts_ad;
DROP TRIGGER IF EXISTS evidence_fts_au;
DROP TRIGGER IF EXISTS evidence_updated_at;
DROP TABLE IF EXISTS evidence_fts;

DROP TABLE evidence;

ALTER TABLE evidence_new RENAME TO evidence;

CREATE VIRTUAL TABLE evidence_fts USING fts5(
    title, description, primary_verse, metadata_keywords,
    content='evidence', content_rowid='id'
);

INSERT INTO evidence_fts(rowid, title, description, primary_verse, metadata_keywords)
SELECT id, title, description, primary_verse, metadata_keywords FROM evidence;

CREATE TRIGGER evidence_fts_ai AFTER INSERT ON evidence BEGIN
    INSERT INTO evidence_fts(rowid, title, description, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description, new.primary_verse, new.metadata_keywords);
END;
CREATE TRIGGER evidence_fts_ad AFTER DELETE ON evidence BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description, old.primary_verse, old.metadata_keywords);
END;

CREATE TRIGGER evidence_updated_at
AFTER UPDATE ON evidence
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE evidence SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER evidence_fts_au AFTER UPDATE ON evidence
WHEN NEW.title IS NOT OLD.title
   OR NEW.description IS NOT OLD.description
   OR NEW.primary_verse IS NOT OLD.primary_verse
   OR NEW.metadata_keywords IS NOT OLD.metadata_keywords
BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description, old.primary_verse, old.metadata_keywords);
    INSERT INTO evidence_fts(rowid, title, description, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description, new.primary_verse, new.metadata_keywords);
END;

CREATE INDEX idx_evidence_published        ON evidence (published_draft);
CREATE INDEX idx_evidence_timeline_era     ON evidence (timeline_era);
CREATE INDEX idx_evidence_timeline_period  ON evidence (timeline_period);
CREATE INDEX idx_evidence_map_location     ON evidence (map_location);

COMMIT;

PRAGMA foreign_keys = ON;
