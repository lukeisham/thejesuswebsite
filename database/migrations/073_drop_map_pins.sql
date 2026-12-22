-- Need: place_pins holds the one pin of each place record, and the Places list
-- is those records, so map_pins and the manual Places rows are no longer read.
-- Fix: drop map_pins with its indexes, and delete every Places row of
-- resources. Neither can be undone. Migration 072 copied only the published
-- rows into map_labels, and no pin is carried over.
-- Run: deploy.sh applies numbered migrations and records this filename; fresh
-- databases are built by database/schema.sql, which has neither.

DROP TABLE IF EXISTS map_pins;

DELETE FROM resources WHERE list_key = 'places';
