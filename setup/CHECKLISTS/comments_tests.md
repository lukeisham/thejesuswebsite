# Comments validation

A person can confirm that comments work for readers and stay under the owner's control.

## Validation: Comments on blog posts and news pages
**Plan:** comments-section.md
**Date:** 2026-12-17

### Manual checks
- [ ] Blog post: the comments section shows under the bibliography, only after the post has loaded
- [ ] News page: the comments section shows under the article
- [ ] Signed out: "Sign in to comment" shows, and no form
- [ ] Sign in with Google: you return to the same post, signed in
- [ ] Post a comment: it shows "Waiting for approval", and a private window does not see it
- [ ] `/admin/comments/`: the comment is in the queue. Approve it, and the private window sees it
- [ ] Edit the approved comment: it leaves the public page until you approve it again
- [ ] Reply twice: the second-level reply has no Reply button
- [ ] Delete a comment that has a reply: it shows `[deleted]` and the reply stays
- [ ] Shadowban a test account: its author sees its comments and a private window does not
- [ ] Report a comment: the report shows in the admin
- [ ] `/my-comments.html`: the list, the download and delete-my-account work
- [ ] Sign in as a commenter only, then open `/admin/`: you are sent to the admin login
- [ ] Print and Copy Contents on a post leave the comments out
- [ ] Open five tabs of one post: the rest of the site still loads

### Code-review checks
- [ ] API-5, TEST-7 — each reader write route has both gate tests and a logged permission
- [ ] API-9 — both calls in `api/lib/google-oauth.js` have a timeout
- [ ] JS-6 — comment text is escaped in `comments-format.js` and set as text in `admin-comments.js`
- [ ] SR-5 — no Google secret is in the repo or in a log line
- [ ] TEST-10 — `api/tests/guide-comments.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `database/schema.sql`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/lib/error-codes.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/server.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/rules-api.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-layout.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/api.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/news-and-blog/blog/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/blog-detail.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/news-and-blog/news/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/news-detail.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/footer.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/scripts/generate-sitemap.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/about.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `deploy/nginx-http.conf`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `deploy/nginx.conf`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/news-and-blog-pages.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/api-wiring.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/Website_guide.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/server-core.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/public-data-access.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/public-dom-helpers.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/admin-api-client.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/admin-shell.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/database.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/INDEX.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/modules.json`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/components.md`: comments give the why and the links, the guide matches the file

## Validation: Comments on blog posts
**Plan:** comments-section.md
**Date:** 2026-12-23

Replaces the section dated 2026-12-17 above, which still expects comments on news pages.

### Manual checks
- [ ] Blog post: the comments section shows under the article; a news page has none
- [ ] Deployed `closed`: a private window shows no section; the signed-in owner can preview it
- [ ] Sign in with Google: no profile exists until you confirm age, rules and privacy
- [ ] A new comment shows "Waiting for approval" to its author only, until approved in `/admin/comments/`
- [ ] An edited approved comment leaves public view until approved again
- [ ] Deleting a profile removes the name and text and keeps other people's replies
- [ ] `paused` stops new comments and keeps old ones; `hidden` removes them at once
- [ ] Commenter, My comments and privacy pages work at 360px and 390px with no horizontal scrolling
- [ ] An invited editor cannot open the comments admin
- [ ] A report and a complaint can each be recorded and resolved

### Code-review checks
- [ ] API-5, TEST-7 — each reader write route has both gate tests and is named in D-136
- [ ] API-9 — calls in `api/lib/google-oauth.js` have a timeout
- [ ] JS-6, HTML-6 — comment text is escaped or set as text
- [ ] SR-5 — no Google secret is in the repo or a log
- [ ] TEST-10 — `api/tests/guide-comments.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
