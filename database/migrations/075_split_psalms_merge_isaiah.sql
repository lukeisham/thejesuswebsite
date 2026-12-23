-- Migration 075: Five Psalms periods, one Isaiah period.
--
-- Need: the Psalter is traditionally five books, and two periods (1-41 and
-- 42-150) hide four of them. Isaiah is one book, and its two periods split the
-- chapter order across two groups of dots.
--
-- Fix: replace 'OldTestamentPsalmsEarly' and 'OldTestamentPsalmsLater' in the
-- timeline_period CHECK with 'OldTestamentPsalmsBook1' to 'Book5' (Psalms
-- 1-41, 42-72, 73-89, 90-106, 107-150). Each row moves to the book of the psalm
-- that its primary_verse names. Any other verse in the later period (Proverbs,
-- Ecclesiastes, Song of Songs) goes to Book 5. Psalms keep their stored
-- offsets.
--
-- 'OldTestamentIsaiahEarly' and 'OldTestamentIsaiahLater' become
-- 'OldTestamentIsaiah'. Each Isaiah record gets new stored offsets: one column
-- for each chapter, in chapter order, stacked upwards from the spine by verse,
-- with 12 px between dots (0.12 across, 2400/78400 up, in stored units). Only
-- rows that still have an old period name are moved, so a second run leaves
-- later drags alone.
--
-- SQLite cannot change a CHECK in place, so evidence is rebuilt as migration
-- 058 does it. `.bail on` and the one transaction mean a failed copy changes
-- nothing. A column that the copy would leave behind makes the title NULL,
-- which fails. Re-running is safe.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/075_split_psalms_merge_isaiah.sql

.bail on

PRAGMA foreign_keys = OFF;

BEGIN;

-- On evidence but writes resources, so it would block the rename.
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
    gospel_category     TEXT CHECK (gospel_category IN ('theme', 'events', 'parables', 'sayings-and-sermons', 'people', 'objects', 'places', 'miracles', 'ot-predictions')),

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

    -- Publishing & Versioning
    published_draft     INTEGER DEFAULT 0 CHECK (published_draft IN (0, 1)),
    version_update      INTEGER DEFAULT 1,

    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO evidence_new (
    id, title, slug, description, description_plain, primary_verse,
    secondary_verse, image, image_alt, image_caption, image_width, image_height,
    image_display_path, thumbnail_path, gospel_category, timeline_era, timeline_period, map_location,
    timeline_offset_x, timeline_offset_y, metadata_keywords, published_draft, version_update, created_at,
    updated_at
)
SELECT
    id,
    CASE WHEN (SELECT count(*) FROM pragma_table_info('evidence')) = 25
          AND (SELECT count(*) FROM pragma_table_info('evidence') WHERE name IN (
            'id', 'title', 'slug', 'description', 'description_plain', 'primary_verse',
            'secondary_verse', 'image', 'image_alt', 'image_caption', 'image_width', 'image_height',
            'image_display_path', 'thumbnail_path', 'gospel_category', 'timeline_era', 'timeline_period', 'map_location',
            'timeline_offset_x', 'timeline_offset_y', 'metadata_keywords', 'published_draft', 'version_update', 'created_at',
            'updated_at'
          )) = 25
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
    CASE
        WHEN timeline_period = 'OldTestamentPsalmsEarly' THEN 'OldTestamentPsalmsBook1'
        WHEN timeline_period = 'OldTestamentPsalmsLater' THEN
            CASE
                -- The psalm number follows "Psalm " or "Psalms "; any other
                -- book gives 0 and falls through to Book 5.
                WHEN psalm BETWEEN 1 AND 41 THEN 'OldTestamentPsalmsBook1'
                WHEN psalm BETWEEN 42 AND 72 THEN 'OldTestamentPsalmsBook2'
                WHEN psalm BETWEEN 73 AND 89 THEN 'OldTestamentPsalmsBook3'
                WHEN psalm BETWEEN 90 AND 106 THEN 'OldTestamentPsalmsBook4'
                ELSE 'OldTestamentPsalmsBook5'
            END
        WHEN timeline_period IN ('OldTestamentIsaiahEarly', 'OldTestamentIsaiahLater') THEN 'OldTestamentIsaiah'
        ELSE timeline_period
    END,
    map_location,
    CASE WHEN chapter IS NULL THEN timeline_offset_x
         ELSE (chapter_column - 1 - (
                (SELECT count(DISTINCT CAST(substr(primary_verse, 8) AS INTEGER)) FROM evidence
                  WHERE timeline_period IN ('OldTestamentIsaiahEarly', 'OldTestamentIsaiahLater')
                    AND primary_verse LIKE 'Isaiah %') - 1) / 2.0) * 0.12
    END,
    CASE WHEN chapter IS NULL THEN timeline_offset_y
         ELSE -chapter_row * 2400.0 / 78400
    END,
    metadata_keywords,
    published_draft,
    version_update,
    created_at,
    updated_at
FROM (
    SELECT *,
        DENSE_RANK() OVER (PARTITION BY chapter IS NULL ORDER BY chapter) AS chapter_column,
        ROW_NUMBER() OVER (PARTITION BY chapter ORDER BY verse, id) AS chapter_row
    FROM (
        SELECT *,
            CASE
                WHEN primary_verse LIKE 'Psalm %' THEN CAST(substr(primary_verse, 7) AS INTEGER)
                WHEN primary_verse LIKE 'Psalms %' THEN CAST(substr(primary_verse, 8) AS INTEGER)
                ELSE 0
            END AS psalm,
            CASE WHEN timeline_period IN ('OldTestamentIsaiahEarly', 'OldTestamentIsaiahLater')
                  AND primary_verse LIKE 'Isaiah %'
                 THEN CAST(substr(primary_verse, 8) AS INTEGER)
            END AS chapter,
            CAST(substr(primary_verse, instr(primary_verse, ':') + 1) AS INTEGER) AS verse
        FROM evidence
    )
);

DROP TRIGGER IF EXISTS evidence_fts_ai;
DROP TRIGGER IF EXISTS evidence_fts_ad;
DROP TRIGGER IF EXISTS evidence_fts_au;
DROP TRIGGER IF EXISTS evidence_updated_at;
DROP TABLE IF EXISTS evidence_fts;

DROP TABLE evidence;

ALTER TABLE evidence_new RENAME TO evidence;

CREATE VIRTUAL TABLE evidence_fts USING fts5(
    title, description_plain, primary_verse, metadata_keywords,
    content='evidence', content_rowid='id'
);

INSERT INTO evidence_fts(rowid, title, description_plain, primary_verse, metadata_keywords)
SELECT id, title, description_plain, primary_verse, metadata_keywords FROM evidence;

CREATE TRIGGER evidence_fts_ai AFTER INSERT ON evidence BEGIN
    INSERT INTO evidence_fts(rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description_plain, new.primary_verse, new.metadata_keywords);
END;

CREATE TRIGGER evidence_fts_ad AFTER DELETE ON evidence BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description_plain, old.primary_verse, old.metadata_keywords);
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

CREATE INDEX idx_evidence_published        ON evidence (published_draft);
CREATE INDEX IF NOT EXISTS idx_evidence_places_published ON evidence (id)
    WHERE gospel_category = 'places' AND published_draft = 1;
CREATE INDEX idx_evidence_timeline_era     ON evidence (timeline_era);
CREATE INDEX idx_evidence_timeline_period  ON evidence (timeline_period);
CREATE INDEX idx_evidence_map_location     ON evidence (map_location);

COMMIT;

PRAGMA foreign_keys = ON;
