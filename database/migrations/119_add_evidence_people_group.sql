-- Migration 119: Hold a person's People heading on the record.
--
-- Need: the heading of a person in the People list came from where the list row
-- sat among the subheading rows, so a new person fell into the last heading.
--
-- Fix: add evidence.people_group and fill it from the heading each person is
-- under now. The stored subheading rows are kept.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

BEGIN;

ALTER TABLE evidence ADD COLUMN people_group TEXT CHECK (people_group IN ('family-and-birth', 'twelve-and-followers', 'healed', 'gentiles-and-samaritans', 'children-and-others', 'rulers-priests-and-trial'));

UPDATE evidence
SET people_group = (
    SELECT CASE heading.resource_title
               WHEN 'Family and birth' THEN 'family-and-birth'
               WHEN 'The Twelve and followers' THEN 'twelve-and-followers'
               WHEN 'The healed' THEN 'healed'
               WHEN 'Gentiles and Samaritans' THEN 'gentiles-and-samaritans'
               WHEN 'Children and others he met' THEN 'children-and-others'
               WHEN 'Rulers, priests and the trial' THEN 'rulers-priests-and-trial'
           END
    FROM resources AS person
    JOIN resources AS heading
      ON heading.list_key = 'people' AND heading.item_type = 'subheading'
     AND (heading.sort_order, heading.id) < (person.sort_order, person.id)
    WHERE person.list_key = 'people' AND person.evidence_id = evidence.id
    ORDER BY heading.sort_order DESC, heading.id DESC
    LIMIT 1
)
WHERE id IN (SELECT evidence_id FROM resources WHERE list_key = 'people' AND evidence_id IS NOT NULL);

COMMIT;
