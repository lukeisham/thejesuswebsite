-- Migration 192: Rename the slug of the Life of Jesus diagram.
--
-- Need: the page is now /evidence/life-diagram.html, and the dashboard fetches
-- a diagram's page by its slug.
--
-- Fix: change the slug. Links, parts and words hang from the diagram's id, so
-- they stay.
--
-- Run: applied by deploy.sh with the other migrations.

UPDATE diagrams SET slug = 'life-diagram' WHERE slug = 'dating-diagram';
