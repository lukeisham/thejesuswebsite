-- Migration 153: Correct the slug of the Messianic Prophecies post.
--
-- Need: the post's slug is misspelt "messanic-prophecies" (issue 869). Two
-- collection pages link to that address, and its body may link to it too.
--
-- Fix: rewrite each link to the old address in the stored body, then rename the
-- slug. The old address gets a 301 from deploy/nginx.conf. Both statements are
-- guarded, so a second run changes nothing.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

UPDATE blog_posts
SET blog_content = replace(
    blog_content,
    '/news-and-blog/blog/messanic-prophecies',
    '/news-and-blog/blog/messianic-prophecies'
)
WHERE instr(blog_content, '/news-and-blog/blog/messanic-prophecies') > 0;

-- The NOT EXISTS guard keeps the UNIQUE slug from failing when a post already
-- uses the new slug.
UPDATE blog_posts
SET slug = 'messianic-prophecies'
WHERE slug = 'messanic-prophecies'
  AND NOT EXISTS (SELECT 1 FROM blog_posts WHERE slug = 'messianic-prophecies');
