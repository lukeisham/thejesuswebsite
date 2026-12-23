-- Migration 103: Describe what each Old Testament prediction says about Jesus.
--
-- Need: the collection page "Old Testament prophecies fulfilled by Jesus"
-- (frontend/assets/js/ot-prophecies.js) shows this text as the link of each
-- row, and every row of the ot-predictions list has an empty description.
--
-- Fix: fill each empty description from the table in the blog post "Messianic
-- Prophecies?". A row is found by the two verses of its evidence record. A
-- description that has text stays as it is, so a second run changes nothing.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

WITH information (ot_verse, nt_verse, text) AS (
  VALUES
    ('Isaiah 7:14', 'Matthew 1:23', 'Born of a virgin; named "Immanuel" (God with us)'),
    ('Micah 5:2-5', 'Matthew 2:6', 'Ruler born in Bethlehem'),
    ('2 Samuel 5:2', 'Matthew 2:6', 'Shepherd of God''s people, Israel'),
    ('Hosea 11:1', 'Matthew 2:15', 'God''s Son, called out of Egypt'),
    ('Isaiah 40:3', 'Matthew 3:3', 'A herald prepares the way for him as Lord'),
    ('Isaiah 9:1-2', 'Matthew 4:15-16', 'Brings light to Galilee, to those in death''s shadow'),
    ('Isaiah 53:4', 'Matthew 8:17', 'Takes our infirmities and bears our diseases'),
    ('Malachi 3:1', 'Matthew 11:10', 'A messenger goes ahead to prepare his way'),
    ('Isaiah 42:1-4', 'Matthew 12:18-21', 'God''s chosen, Spirit-filled servant; gentle, just, hope of nations'),
    ('Psalm 78:2', 'Matthew 13:35', 'Teaches in parables, revealing hidden things'),
    ('Isaiah 62:11', 'Matthew 21:5', 'His arrival is announced to Jerusalem'),
    ('Zechariah 9:9', 'Matthew 21:5', 'King who comes humbly, riding a donkey''s colt'),
    ('Psalm 118:25-26', 'Matthew 21:9', 'Comes in the Lord''s name; hailed with "Hosanna" (save us)'),
    ('Psalm 8:2', 'Matthew 21:16', 'Praised by children and infants'),
    ('Psalm 118:22-23', 'Matthew 21:42', 'Rejected by the builders, made the cornerstone by God'),
    ('Psalm 110:1', 'Matthew 22:44', 'David''s Lord, seated at God''s right hand until his enemies are subdued'),
    ('Zechariah 13:7', 'Matthew 26:31', 'Struck down, and his followers scattered'),
    ('Zechariah 11:12-13', 'Matthew 27:9-10', 'Valued at thirty silver pieces, paid over for a potter''s field'),
    ('Psalm 22:1', 'Matthew 27:46', 'Cries out that God has forsaken him'),
    ('Isaiah 61:1-2', 'Luke 4:18-19', 'Spirit-anointed to preach to the poor, free captives, restore sight and proclaim the Lord''s favour'),
    ('Isaiah 58:6', 'Luke 4:18-19', 'Sets the oppressed free'),
    ('Isaiah 53:12', 'Luke 22:37', 'Counted among transgressors'),
    ('Psalm 31:5', 'Luke 23:46', 'Entrusts his spirit to God at death'),
    ('Psalm 69:9', 'John 2:17', 'Consumed by zeal for God''s house'),
    ('Zephaniah 3:15-16', 'John 12:15', 'Israel''s King is with Zion, so she need not fear'),
    ('Isaiah 53:1', 'John 12:38', 'His message, and God''s power in him, are not believed'),
    ('Psalm 41:9', 'John 13:18', 'Betrayed by one who shared his bread'),
    ('Psalm 69:4', 'John 15:25', 'Hated without cause'),
    ('Psalm 22:18', 'John 19:24', 'His garments divided and lots cast for his clothing'),
    ('Psalm 69:21', 'John 19:28', 'Thirsts, and is given vinegar'),
    ('Psalm 34:20', 'John 19:36', 'None of his bones broken'),
    ('Zechariah 12:10', 'John 19:37', 'Pierced, then looked upon'),
    ('Psalm 16:8-11', 'Acts 2:25-28', 'Not abandoned to Hades or left to decay'),
    ('Deuteronomy 18:15-19', 'Acts 3:22-23', 'A prophet like Moses, from his own people, who must be heard'),
    ('Leviticus 23:29', 'Acts 3:22-23', 'Those who refuse to hear him are cut off from God''s people'),
    ('Psalm 2:1-2', 'Acts 4:25-26', 'Rulers and nations conspire against him, God''s Anointed'),
    ('Isaiah 53:7-8', 'Acts 8:32-33', 'Silent like a lamb led to slaughter; denied justice, his life taken'),
    ('Psalm 2:7', 'Acts 13:33', 'Declared God''s Son when raised up'),
    ('Isaiah 55:3', 'Acts 13:34', 'Raised never to decay; heir to the sure blessings promised to David'),
    ('Deuteronomy 30:12-13', 'Romans 10:6-7', 'Already come down from heaven: no one need fetch him'),
    ('Joel 2:32', 'Romans 10:13', 'Everyone who calls on him as Lord will be saved'),
    ('Isaiah 59:20-21', 'Romans 11:26-27', 'Deliverer from Zion who turns Jacob from ungodliness'),
    ('Isaiah 27:9', 'Romans 11:26-27', 'Takes away Israel''s sins'),
    ('Psalm 18:49', 'Romans 15:9', 'Praises God''s name among the Gentiles'),
    ('Isaiah 11:10', 'Romans 15:12', 'Descendant of Jesse who rules the Gentiles and is their hope'),
    ('Psalm 8:4-6', 'Hebrews 2:6-8', 'Made lower than the angels, then crowned with glory, all things under his feet'),
    ('Genesis 12:3', 'Galatians 3:8', 'Brings Abraham''s blessing to all nations'),
    ('Deuteronomy 21:23', 'Galatians 3:13', 'Became a curse for us by hanging on a tree'),
    ('Psalm 68:18', 'Ephesians 4:8', 'Ascended on high, led captives and gave gifts'),
    ('2 Samuel 7:14', 'Hebrews 1:5', 'God is his Father; he is God''s Son'),
    ('Deuteronomy 32:43', 'Hebrews 1:6', 'Worshipped by all God''s angels'),
    ('Psalm 45:6-7', 'Hebrews 1:8-9', 'Called God; eternal, righteous throne; anointed above his companions'),
    ('Psalm 102:25-27', 'Hebrews 1:10-12', 'Lord who made heaven and earth; unchanging and eternal'),
    ('Psalm 22:22', 'Hebrews 2:12', 'Declares God''s name to those he calls brothers'),
    ('Isaiah 8:17', 'Hebrews 2:13', 'Puts his trust in God'),
    ('Isaiah 8:18', 'Hebrews 2:13', 'Stands with the children God has given him'),
    ('Psalm 110:4', 'Hebrews 5:6', 'A priest forever in the order of Melchizedek'),
    ('Psalm 40:6-8', 'Hebrews 10:5-7', 'Given a body; comes to do God''s will in place of sacrifices'),
    ('Habakkuk 2:3-4', 'Hebrews 10:37-38', 'The coming one, who will not delay'),
    ('Isaiah 26:20', 'Hebrews 10:37-38', 'Will come in a very little while'),
    ('Isaiah 28:16', '1 Peter 2:6', 'Chosen, precious cornerstone laid in Zion; believers are not put to shame'),
    ('Isaiah 8:14', '1 Peter 2:8', 'A stone that makes the disobedient stumble'),
    ('Isaiah 53:9', '1 Peter 2:22', 'Sinless; no deceit in his mouth'),
    ('Isaiah 53:5', '1 Peter 2:24', 'His wounds heal us'),
    ('Isaiah 53:6', '1 Peter 2:25', 'The Shepherd to whom straying sheep return'),
    ('Isaiah 8:12-13', '1 Peter 3:14-15', 'To be revered as holy Lord, not fearing others'),
    ('Daniel 7:13-14', 'Revelation 1:7', 'Comes with the clouds')
)
UPDATE resources
SET resource_description = (
    SELECT i.text
    FROM evidence e
    JOIN information i ON i.ot_verse = e.primary_verse AND i.nt_verse = e.secondary_verse
    WHERE e.id = resources.evidence_id
)
WHERE list_key = 'ot-predictions'
  AND COALESCE(TRIM(resource_description), '') = ''
  AND evidence_id IN (
    SELECT e.id
    FROM evidence e
    JOIN information i ON i.ot_verse = e.primary_verse AND i.nt_verse = e.secondary_verse
  );
