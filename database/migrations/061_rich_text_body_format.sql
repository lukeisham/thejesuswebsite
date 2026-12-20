-- Migration 061: Rich-text body format markers, plain-text shadows,
-- retained originals, and full-text indexes over the shadows.
--
-- Need: body fields are moving from markdown text to a versioned JSON
-- document stored in the same column. A reader must know which format a
-- row holds without guessing from its content, and search, excerpts and
-- meta descriptions must read clean text rather than JSON or markdown
-- syntax.
--
-- Fix: a `<field>_format` marker ('markdown' for every existing row) and
-- a `<field>_plain` shadow beside each converted body — essay, response
-- and historiography bodies, blog body, challenge body and summary, and
-- evidence description. Collections stay plain; they gain the marker and
-- a shadow repeating the description, and no behaviour change. The four
-- FTS indexes that indexed a body are rebuilt over its shadow. The
-- shadow starts as a copy of the stored text, so search keeps working
-- for a row that has not converted yet; the models replace it with clean
-- plain text on the next save and the converter on conversion.
-- rich_text_originals holds the pre-conversion text of each converted
-- field until the retirement step drops it. Nothing is dropped.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot
-- guard ADD COLUMN with IF NOT EXISTS, so only that runner may apply it:
-- deploy.sh records the filename in schema_migrations and applies each
-- file once. Every other statement below is guarded or conditional, so
-- the backfills, the originals table and the FTS rebuild are safe to
-- re-run by hand.

ALTER TABLE context_essays ADD COLUMN essay_content_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (essay_content_format IN ('markdown', 'document'));
ALTER TABLE context_essays ADD COLUMN essay_content_plain TEXT;
ALTER TABLE responses ADD COLUMN response_content_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (response_content_format IN ('markdown', 'document'));
ALTER TABLE responses ADD COLUMN response_content_plain TEXT;
ALTER TABLE historiography ADD COLUMN essay_content_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (essay_content_format IN ('markdown', 'document'));
ALTER TABLE historiography ADD COLUMN essay_content_plain TEXT;
ALTER TABLE blog_posts ADD COLUMN blog_content_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (blog_content_format IN ('markdown', 'document'));
ALTER TABLE blog_posts ADD COLUMN blog_content_plain TEXT;
ALTER TABLE challenges ADD COLUMN challenge_body_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (challenge_body_format IN ('markdown', 'document'));
ALTER TABLE challenges ADD COLUMN challenge_body_plain TEXT;
ALTER TABLE challenges ADD COLUMN challenge_summary_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (challenge_summary_format IN ('markdown', 'document'));
ALTER TABLE challenges ADD COLUMN challenge_summary_plain TEXT;
ALTER TABLE evidence ADD COLUMN description_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (description_format IN ('markdown', 'document'));
ALTER TABLE evidence ADD COLUMN description_plain TEXT;
ALTER TABLE collections ADD COLUMN description_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (description_format IN ('markdown', 'document'));
ALTER TABLE collections ADD COLUMN description_plain TEXT;

-- Seed each shadow from the stored text where no shadow exists yet, so
-- the rebuilt indexes below hold the same words the old indexes held.
UPDATE context_essays SET essay_content_plain = essay_content
WHERE essay_content_plain IS NULL AND essay_content IS NOT NULL;
UPDATE responses SET response_content_plain = response_content
WHERE response_content_plain IS NULL AND response_content IS NOT NULL;
UPDATE historiography SET essay_content_plain = essay_content
WHERE essay_content_plain IS NULL AND essay_content IS NOT NULL;
UPDATE blog_posts SET blog_content_plain = blog_content
WHERE blog_content_plain IS NULL AND blog_content IS NOT NULL;
UPDATE challenges SET challenge_body_plain = challenge_body
WHERE challenge_body_plain IS NULL AND challenge_body IS NOT NULL;
UPDATE challenges SET challenge_summary_plain = challenge_summary
WHERE challenge_summary_plain IS NULL AND challenge_summary IS NOT NULL;
UPDATE evidence SET description_plain = description
WHERE description_plain IS NULL AND description IS NOT NULL;
UPDATE collections SET description_plain = description
WHERE description_plain IS NULL AND description IS NOT NULL;

CREATE TABLE IF NOT EXISTS rich_text_originals (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name      TEXT NOT NULL,
    record_id       INTEGER NOT NULL,
    field_name      TEXT NOT NULL,
    original_format TEXT NOT NULL DEFAULT 'markdown' CHECK (original_format IN ('markdown', 'document')),
    original_body   TEXT,
    original_hash   TEXT NOT NULL,
    converted_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (table_name, record_id, field_name)
);

-- Rebuild the four body indexes over the plain shadows. Challenges and
-- historiography stay unindexed, as they are today. The AFTER UPDATE
-- triggers are recreated here, after the *_updated_at triggers already
-- in the database, so they still fire last (see schema.sql, FTS SYNC).
DROP TRIGGER IF EXISTS evidence_fts_ai;
DROP TRIGGER IF EXISTS evidence_fts_ad;
DROP TRIGGER IF EXISTS evidence_fts_au;
DROP TABLE IF EXISTS evidence_fts;
CREATE VIRTUAL TABLE evidence_fts USING fts5(
    title, description_plain, primary_verse, metadata_keywords,
    content='evidence', content_rowid='id'
);
INSERT INTO evidence_fts(evidence_fts) VALUES ('rebuild');
CREATE TRIGGER evidence_fts_ai AFTER INSERT ON evidence BEGIN
    INSERT INTO evidence_fts(rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES (new.id, new.title, new.description_plain, new.primary_verse, new.metadata_keywords);
END;
CREATE TRIGGER evidence_fts_ad AFTER DELETE ON evidence BEGIN
    INSERT INTO evidence_fts(evidence_fts, rowid, title, description_plain, primary_verse, metadata_keywords)
    VALUES ('delete', old.id, old.title, old.description_plain, old.primary_verse, old.metadata_keywords);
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

DROP TRIGGER IF EXISTS responses_fts_ai;
DROP TRIGGER IF EXISTS responses_fts_ad;
DROP TRIGGER IF EXISTS responses_fts_au;
DROP TABLE IF EXISTS responses_fts;
CREATE VIRTUAL TABLE responses_fts USING fts5(
    response_title, response_content_plain, metadata_keywords,
    content='responses', content_rowid='id'
);
INSERT INTO responses_fts(responses_fts) VALUES ('rebuild');
CREATE TRIGGER responses_fts_ai AFTER INSERT ON responses BEGIN
    INSERT INTO responses_fts(rowid, response_title, response_content_plain, metadata_keywords)
    VALUES (new.id, new.response_title, new.response_content_plain, new.metadata_keywords);
END;
CREATE TRIGGER responses_fts_ad AFTER DELETE ON responses BEGIN
    INSERT INTO responses_fts(responses_fts, rowid, response_title, response_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.response_title, old.response_content_plain, old.metadata_keywords);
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

DROP TRIGGER IF EXISTS context_essays_fts_ai;
DROP TRIGGER IF EXISTS context_essays_fts_ad;
DROP TRIGGER IF EXISTS context_essays_fts_au;
DROP TABLE IF EXISTS context_essays_fts;
CREATE VIRTUAL TABLE context_essays_fts USING fts5(
    essay_title, essay_content_plain, metadata_keywords,
    content='context_essays', content_rowid='id'
);
INSERT INTO context_essays_fts(context_essays_fts) VALUES ('rebuild');
CREATE TRIGGER context_essays_fts_ai AFTER INSERT ON context_essays BEGIN
    INSERT INTO context_essays_fts(rowid, essay_title, essay_content_plain, metadata_keywords)
    VALUES (new.id, new.essay_title, new.essay_content_plain, new.metadata_keywords);
END;
CREATE TRIGGER context_essays_fts_ad AFTER DELETE ON context_essays BEGIN
    INSERT INTO context_essays_fts(context_essays_fts, rowid, essay_title, essay_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.essay_title, old.essay_content_plain, old.metadata_keywords);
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

DROP TRIGGER IF EXISTS blog_posts_fts_ai;
DROP TRIGGER IF EXISTS blog_posts_fts_ad;
DROP TRIGGER IF EXISTS blog_posts_fts_au;
DROP TABLE IF EXISTS blog_posts_fts;
CREATE VIRTUAL TABLE blog_posts_fts USING fts5(
    blog_title, blog_content_plain, metadata_keywords,
    content='blog_posts', content_rowid='id'
);
INSERT INTO blog_posts_fts(blog_posts_fts) VALUES ('rebuild');
CREATE TRIGGER blog_posts_fts_ai AFTER INSERT ON blog_posts BEGIN
    INSERT INTO blog_posts_fts(rowid, blog_title, blog_content_plain, metadata_keywords)
    VALUES (new.id, new.blog_title, new.blog_content_plain, new.metadata_keywords);
END;
CREATE TRIGGER blog_posts_fts_ad AFTER DELETE ON blog_posts BEGIN
    INSERT INTO blog_posts_fts(blog_posts_fts, rowid, blog_title, blog_content_plain, metadata_keywords)
    VALUES ('delete', old.id, old.blog_title, old.blog_content_plain, old.metadata_keywords);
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
