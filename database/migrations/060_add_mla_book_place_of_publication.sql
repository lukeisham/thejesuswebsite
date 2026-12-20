-- Migration 060: Add the place of publication to MLA book sources.
--
-- Need: an MLA book citation needs the city where the book was published
-- (for example "New York: Harper, 2012"). mla_sources had only the publisher.
--
-- Fix: add mla_sources.mla_book_place_of_publication. Existing rows get NULL,
-- so no citation changes until an editor fills the field.
--
-- Run: applied by deploy.sh with the other migrations. SQLite cannot guard
-- ADD COLUMN with IF NOT EXISTS, so only that runner may apply it.

ALTER TABLE mla_sources ADD COLUMN mla_book_place_of_publication TEXT;
