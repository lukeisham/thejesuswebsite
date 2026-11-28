
## Validation: Evidence image speed
**Plan:** evidence-image-speed.md
**Date:** 2026-10-23

### Manual checks
- [x] `curl -s https://thejesuswebsite.org/api/evidence/the-logos` after the backfill: `image_width`, `image_height` and `image_display_path` are set, and `image` has a new file name. — verified live
- [x] `curl -sI` on the new `image` and `image_display_path` URLs: status 200, `cache-control: public, max-age=31536000, immutable`. — 200, immutable
- [x] `/evidence/the-logos` on a phone-width window: the primary `<img>` has the stored `width` and `height`, a `srcset` with the `720w` file, and no `loading="lazy"`. — verified at a 463 px window: stored size, `720w` srcset, no `loading`
- [x] The reserved box before the picture loads has the same size as the loaded picture (`getBoundingClientRect()` before and after the load event). The text below does not move. — 720 x 393 and 431 x 236, equal
- [ ] The picture looks the same as before at 412 px wide and at desktop width (same size, border, centring, caption). No bars, no crop. — not verified: no earlier screenshot to compare; screenshot at desktop width shows no bars or crop
- [ ] A record with no stored size still renders as it did (720 x 480 tag) and writes one console warning. — not verified live
- [ ] Admin: edit page of `the-logos` shows the picture in the picker, and the form values hold the three new fields. Uploading a new picture in a draft fills them (do not save a real record). — picker and the three fields verified; the upload into a draft was not run live (covered by `admin/tests/admin-image-picker.test.js`)
- [ ] Lighthouse mobile on `/evidence/the-logos`, three runs: CLS 0.1 or less, LCP 2500 ms or less, score 90 or more. Write the numbers down. — 2026-11-28: LCP 3.2, 3.2, 3.3 s (NOT met); CLS 0; score 91, 91, 90
- [x] Phase 4 decision written down: needed or not needed, with the LCP value. — needed, LCP 3.3 to 3.5 s
- [ ] Luke said yes before the backfill ran on the VPS. Dry run first, then `--apply`. Old image files are still on disk.

### Code-review checks
- [ ] MIG-1, MIG-3, MIG-4, MIG-5 — migration 051 is the next number, re-runnable in spirit, and `database/schema.sql` has the same three columns.
- [ ] MIG-7 — the backfill updates production rows only after Luke's yes and writes new file names.
- [ ] SQL-1, SQL-3 — the model whitelists the three columns; the backfill uses prepared, named statements.
- [ ] API-4 — a bad width or height is stored as `null`.
- [ ] JS-2 — a failed display copy still returns 201 with `display_path: null` and a warning; a missing stored size warns once.
- [ ] SR-4, SR-8 — the upload route and the backfill call one shared display-copy module; the picker change does not break the other editors.
- [ ] CSS-2, CSS-5 — `figures.css` change uses no literal visual values and no `!important`.
- [ ] Touch rule + CORE-5 — every `modified` file in the plan: comments give the why and the links, the guide matches the file.
- [x] TEST-10 — `api/tests/guide-image-display.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason; no pattern was widened only to pass. — `npm test` passes
- [ ] CORE-4 — the decisions-log row exists (after Luke's yes), and no decision sits in a comment.
