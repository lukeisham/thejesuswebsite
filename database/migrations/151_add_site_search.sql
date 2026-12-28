-- Need: the Search page could not find archaeological sites.
-- Fix: a full-text index of the sites, kept current by triggers and filled from
-- the rows already stored.
-- Run: node api/scripts/apply-migrations.js (deploy.sh runs it on push).

CREATE VIRTUAL TABLE IF NOT EXISTS archaeological_sites_fts USING fts5(
    title, description, modern_name, location,
    content='archaeological_sites', content_rowid='id'
);
CREATE TRIGGER IF NOT EXISTS archaeological_sites_fts_ai AFTER INSERT ON archaeological_sites BEGIN
    INSERT INTO archaeological_sites_fts(rowid, title, description, modern_name, location)
    VALUES (new.id, new.title, new.description, new.modern_name, new.location);
END;
CREATE TRIGGER IF NOT EXISTS archaeological_sites_fts_ad AFTER DELETE ON archaeological_sites BEGIN
    INSERT INTO archaeological_sites_fts(archaeological_sites_fts, rowid, title, description, modern_name, location)
    VALUES ('delete', old.id, old.title, old.description, old.modern_name, old.location);
END;
CREATE TRIGGER IF NOT EXISTS archaeological_sites_fts_au AFTER UPDATE ON archaeological_sites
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

INSERT INTO archaeological_sites_fts(archaeological_sites_fts) VALUES ('rebuild');
