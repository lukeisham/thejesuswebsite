-- Need: a collection made in the admin is a page or a slide show, and its
-- description takes formatting and tables.
-- Fix: add collections.kind, and turn each plain description into a document
-- of one paragraph. description_plain keeps the words.
-- Run: deploy.sh applies numbered migrations once; a new database gets the column
-- from database/schema.sql.

ALTER TABLE collections ADD COLUMN kind TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('page', 'slideshow'));

UPDATE collections
   SET description = json_object('version', 1, 'blocks', json_array(json_object(
         'type', 'paragraph', 'content', json_array(json_object('type', 'text', 'text', description)))))
 WHERE description IS NOT NULL AND description != '' AND NOT json_valid(description);
