-- Need: a news article's source page can vanish, and no field holds a saved copy.
-- Fix: add news_articles.news_article_archive_url, the Internet Archive address
-- that api/lib/news-archiving.js or the admin News page fills.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases receive the column from database/schema.sql.

ALTER TABLE news_articles ADD COLUMN news_article_archive_url TEXT;
