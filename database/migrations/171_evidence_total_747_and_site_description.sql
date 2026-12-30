-- Need: the stored home page and the saved site description disagree with the live evidence total (747). The saved description also differs from the home page meta description.
-- Fix: set the saved description to the home page meta text, and change each stored 746 total to 747. Each UPDATE changes only text that still holds the old value, so an owner edit is kept and a second run changes nothing.
-- Run: node api/scripts/apply-migrations.js --db database/thejesuswebsite.db

UPDATE site_settings
SET description = 'A comprehensive survey of the historical evidence for Jesus the Messiah, presenting 747 historical data points from the four gospels and the book of Acts.'
WHERE id = 1
  AND description = 'Historical evidence for Jesus the Messiah, presenting historical data from the four gospels, Acts and 1st Corinthians relating to the life, ministry and context of Jesus.';

UPDATE site_settings
SET description = replace(description, 'presenting 746 historical', 'presenting 747 historical')
WHERE id = 1
  AND description LIKE '%presenting 746 historical%';

UPDATE site_pages
SET page_content = replace(page_content, 'presents 746 historical', 'presents 747 historical')
WHERE page_key = 'home'
  AND page_content LIKE '%presents 746 historical%';
