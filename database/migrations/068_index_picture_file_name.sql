-- Migration 068: Index pictures by file name.
--
-- Need: the Pictures grid sorts by file name, which is the last part of
-- image_path, and no index covers that expression.
--
-- Fix: an expression index that matches the name sort in
-- api/models/picture.model.js. Nothing is dropped.
--
-- Run: applied by deploy.sh with the other migrations. Safe to run again.

CREATE INDEX IF NOT EXISTS idx_pictures_file_name
    ON pictures (replace(image_path, rtrim(image_path, replace(image_path, '/', '')), '') COLLATE NOCASE, id);
