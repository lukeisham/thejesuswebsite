-- Need: the Old Testament prophecies and Rembrandt pages are edited and removed
-- like any other collection.
-- Fix: make each a published collection from the words that the admin saved in
-- collection_pages and page_cards.
-- Run: deploy.sh applies numbered migrations once. A second run changes nothing.

INSERT OR IGNORE INTO collections (slug, title, description, description_plain, summary, kind, published_draft)
SELECT 'rembrandt', p.heading, p.above, s.words, s.words, 'slideshow', 1
  FROM collection_pages p
  JOIN (SELECT trim(replace(COALESCE(
          (SELECT description FROM page_cards WHERE card_url = '/collections/rembrandt.html'),
          'The 17 works by Rembrandt and his workshop that this site uses.'), '{count}', '')) AS words) s
 WHERE p.page_key = 'rembrandt';

INSERT OR IGNORE INTO collections (slug, title, description, description_plain, summary, kind, published_draft)
SELECT 'old-testament-prophecies', p.heading, p.above, s.words, s.words, 'page', 1
  FROM collection_pages p
  JOIN (SELECT trim(replace(COALESCE(
          (SELECT description FROM page_cards WHERE card_url = '/collections/old-testament-prophecies.html'),
          'Old Testament verses that the New Testament quotes and applies to Jesus.'), '{count}', '')) AS words) s
 WHERE p.page_key = 'old-testament-prophecies';

WITH pictures(image, alt, width, height, record_type, record_slug) AS (VALUES
    ('/assets/images/rembrandt/praise-from-childrens-mouths.jpg', 'Painting of Jesus raising a whip of cords as the money changers scramble over their overturned table', 594, 789, 'evidence', 'praise-from-childrens-mouths'),
    ('/assets/images/rembrandt/thirty-pieces-of-silver.jpg', 'Painting of a kneeling Judas throwing down the silver before the priests', 1219, 960, 'evidence', 'thirty-pieces-of-silver'),
    ('/assets/images/rembrandt/the-righteous-shall-live-by-faith.jpg', 'Painting of the elderly apostle Paul seated at his desk, deep in thought, with a book and a sword beside him', 602, 720, 'evidence', 'the-righteous-shall-live-by-faith'),
    ('/assets/images/rembrandt/fear-not-your-god-will-come.jpg', 'Painting of Jesus raising his hand over the open tomb as the pale Lazarus rises and onlookers recoil in amazement', 805, 960, 'evidence', 'fear-not-your-god-will-come'),
    ('/assets/images/rembrandt/your-salvation-comes.jpg', 'Painting of the aged Simeon holding the infant Jesus in a vast, dim temple, with Mary and Joseph kneeling in a pool of light', 757, 960, 'evidence', 'your-salvation-comes'),
    ('/assets/images/rembrandt/i-will-put-my-trust-in-him.jpg', 'Painting of the disciples struggling to hold a small boat together in huge waves while Jesus wakes at the stern', 635, 789, 'evidence', 'i-will-put-my-trust-in-him'),
    ('/assets/images/rembrandt/cursed-is-everyone-hung-on-a-tree.jpg', 'Painting of soldiers and labourers heaving the cross upright with Jesus nailed to it, against a dark sky', 591, 789, 'evidence', 'cursed-is-everyone-hung-on-a-tree'),
    ('/assets/images/rembrandt/nations-raging-against-the-lords-anointed.jpg', 'Brown oil sketch of Jesus, bound, presented to the crowd by Pilate as people shout below', 632, 789, 'evidence', 'nations-raging-against-the-lords-anointed'),
    ('/assets/images/rembrandt/the-deliverer-will-come-from-zion.jpg', 'Painting of an angel throwing open the lid of the tomb in a blaze of light as the soldiers tumble back and Christ rises', 580, 789, 'evidence', 'the-deliverer-will-come-from-zion'),
    ('/assets/images/rembrandt/his-feet-on-the-mount-of-olives.jpg', 'Painting of Christ rising into the sky in a burst of light above the disciples gathered on the mountain', 708, 960, 'evidence', 'his-feet-on-the-mount-of-olives'),
    ('/assets/images/rembrandt/i-will-declare-your-name-to-my-brothers.jpg', 'Painting of the risen Jesus, in a gardener''s hat, appearing to Mary Magdalene at dawn by the empty tomb', 653, 789, 'evidence', 'i-will-declare-your-name-to-my-brothers'),
    ('/assets/images/rembrandt/he-took-up-our-infirmities.jpg', 'Etching of Christ standing in light among the sick and poor who are brought to him', 1280, 919, 'evidence', 'he-took-up-our-infirmities'),
    ('/assets/images/rembrandt/messianic-prophecies.jpg', 'Pen and ink drawing of Jesus walking between two disciples on a country road, talking with them', 1233, 960, 'blog_posts', 'messianic-prophecies'),
    ('/assets/images/rembrandt/the-sceptre-of-judah.jpg', 'Painting of the aged Jacob in bed blessing Joseph''s two young sons while Joseph and his wife look on', 959, 813, 'evidence', 'the-sceptre-of-judah'),
    ('/assets/images/rembrandt/cut-off-from-the-people.jpg', 'Etching of Peter and John at the temple gate healing a lame man who sits begging before a crowd', 933, 789, 'evidence', 'cut-off-from-the-people'),
    ('/assets/images/rembrandt/sanctify-the-lord-of-hosts.jpg', 'Painting of a servant girl holding a candle to Peter''s face as soldiers question him, with Jesus looking back in the distance', 862, 789, 'evidence', 'sanctify-the-lord-of-hosts'),
    ('/assets/images/rembrandt/when-i-take-away-their-sins.jpg', 'Painting of a ragged son kneeling before his father, who lays his hands on his shoulders in welcome', 605, 789, 'evidence', 'when-i-take-away-their-sins')
)
INSERT INTO collection_items (collection_id, sort_order, kind, record_type, record_id, data)
SELECT c.id, slide.key, 'slide',
       CASE WHEN COALESCE(e.id, b.id) IS NULL THEN NULL ELSE pictures.record_type END,
       COALESCE(e.id, b.id),
       json_object(
         'image', pictures.image, 'alt', pictures.alt, 'width', pictures.width, 'height', pictures.height,
         'title', json_extract(slide.value, '$.title'), 'artist', json_extract(slide.value, '$.artist'),
         'medium', json_extract(slide.value, '$.medium'), 'label', json_extract(slide.value, '$.label'),
         'verses', json_extract(slide.value, '$.verses'), 'credit', json_extract(slide.value, '$.credit'))
  FROM collections c
  JOIN collection_pages p ON p.page_key = c.slug
  JOIN json_each(p.slides) AS slide
  JOIN pictures ON pictures.image = json_extract(slide.value, '$.image')
  LEFT JOIN evidence e ON pictures.record_type = 'evidence' AND e.slug = pictures.record_slug
  LEFT JOIN blog_posts b ON pictures.record_type = 'blog_posts' AND b.slug = pictures.record_slug
 WHERE c.slug = 'rembrandt'
   AND NOT EXISTS (SELECT 1 FROM collection_items i WHERE i.collection_id = c.id);

INSERT INTO collection_items (collection_id, sort_order, kind, data)
SELECT c.id, 1000, 'text', json_object('body', json(p.below))
  FROM collections c
  JOIN collection_pages p ON p.page_key = c.slug
 WHERE c.slug = 'rembrandt' AND p.below IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM collection_items i WHERE i.collection_id = c.id AND i.kind = 'text');

INSERT INTO collection_items (collection_id, sort_order, kind, list_key, data)
SELECT c.id, part.sort_order, part.kind, part.list_key, part.data
  FROM collections c
  JOIN (
    SELECT 0 AS sort_order, 'list' AS kind, 'ot-predictions' AS list_key, NULL AS data
    UNION ALL
    SELECT 1, 'text', NULL, json_object('body', json(below))
      FROM collection_pages WHERE page_key = 'old-testament-prophecies' AND below IS NOT NULL
  ) AS part
 WHERE c.slug = 'old-testament-prophecies'
   AND NOT EXISTS (SELECT 1 FROM collection_items i WHERE i.collection_id = c.id);
