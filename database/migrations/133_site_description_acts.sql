-- Need: the default site description must match the front page sentence, which counts Acts.
-- Fix: replace the old default only, so a description typed in the admin stays.
-- Run: deploy.sh applies numbered migrations and records this filename.

UPDATE site_settings
SET description = 'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting 741 historical data points from the four gospels and the book of Acts.'
WHERE description = 'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting about 741 historical data points from the four gospels.';
