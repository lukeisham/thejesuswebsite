-- Migration 110: the default site description names the current record count.
--
-- Why: public pages replace their hardcoded description with the saved one only
-- when the hardcoded text equals the site_settings seed, so the two must agree
-- (setup/ARCHITECTURE/site-settings.md, row 1).
-- What: updates the one settings row only if it still holds the old default. A
-- description that the admin wrote stays.
-- Run: node api/scripts/apply-migrations.js --db database/thejesuswebsite.db

UPDATE site_settings
SET description = 'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting about 330 historical data points from the four gospels.'
WHERE id = 1
  AND description = 'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting about 300 historical data points from the four gospels.';
