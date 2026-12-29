-- Need: the home page text and the default site description give different evidence record totals.
-- Fix: give both the published total. Only the number changes, so other admin wording stays.
-- Run: deploy.sh applies numbered migrations and records this filename.

UPDATE site_pages
SET page_content = replace(replace(page_content, 'presents 747 historical', 'presents 746 historical'), 'presents 749 historical', 'presents 746 historical')
WHERE page_key = 'home';

UPDATE site_settings
SET description = replace(description, 'presenting 749 historical', 'presenting 746 historical')
WHERE id = 1;
