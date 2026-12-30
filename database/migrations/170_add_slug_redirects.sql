-- A changed slug removes the old page, so every saved link to it answered 404.
-- This keeps each old slug with its record, so the old address can redirect.
-- Run: node api/scripts/apply-migrations.js --db database/thejesuswebsite.db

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
