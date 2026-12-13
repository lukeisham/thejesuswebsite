-- Migration 055: Link a resource list row to an evidence record.
--
-- Need: an admin wants to show an evidence record in resource lists without
-- typing it again, and to have each list follow a rename or an unpublish.
--
-- Fix: resources.evidence_id, one row for each record in each list, and a
-- trigger that copies the record's title, URL and publish state to its rows.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot guard
-- ADD COLUMN with IF NOT EXISTS, so only that runner may apply it.

ALTER TABLE resources ADD COLUMN evidence_id INTEGER REFERENCES evidence(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_resources_evidence_list ON resources (evidence_id, list_key)
    WHERE evidence_id IS NOT NULL;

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
