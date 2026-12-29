# Collections validation

Lists the manual checks that show the collections pages work for a visitor before the plan is closed.

## Validation: Collections
**Plan:** collections.md
**Date:** 2026-12-24

### Manual checks
- [ ] The sidebar shows Collections directly after Resources on the home page, an evidence record, a map and a blog post
- [ ] Collections is the highlighted sidebar item on `/collections/` and on each collection page
- [ ] `/collections/` shows two cards, and each opens its page
- [ ] The prophecies note shows the four tests, and its link opens the "Messianic Prophecies?" post
- [ ] The prophecies table has one row for each published OT Predictions record, in the same order
- [ ] In five sample rows, the information text opens the right evidence record and matches the blog table
- [ ] The people note says that earlier generations and spiritual beings are not included
- [ ] The people page shows no "Unnamed" person, and not Matthias, Joseph Barsabbas, The Logos or Zechariah, son of Barachiah
- [ ] Five sample names open the right evidence record
- [ ] At a width of 375px, the note, table and lists are readable and the page itself does not scroll sideways
- [ ] Each page prints with all of its rows
- [ ] With the API stopped, each collection page shows its error state, and "Try again" works when the API returns

### Code-review checks
- [ ] JS-6, HTML-6 — each database value in the three new scripts is escaped, and record links go through `safeHref`
- [ ] JS-5 — no page script calls `fetch()`
- [ ] SR-4, MOD-2 — `named-in-gospels.js` imports `isNamed` and `bookOf`, and both are in Exposes
- [ ] MIG-1, MIG-3, MIG-7 — the migration number is free, a second run changes nothing, and Luke confirmed the update
- [ ] AG-1 — the sidebar change adds one list item to each page and nothing else
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-collections.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: One kind of collection, run from the dashboard
**Plan:** collections-one-kind.md
**Date:** 2026-12-29

### Manual checks
- [ ] Admin: a new page and a new slide show can be created, filled, published, unpublished and deleted
- [ ] Admin: a slide can be added, moved and removed, and the public show follows
- [ ] Admin: the two moved collections can be edited and deleted like any other
- [ ] Public: both old `.html` addresses load, with the same words as before the deploy
- [ ] Public: the prophecy count and table match the OT Predictions list
- [ ] Public: the Rembrandt show has 17 slides in order, and the PowerPoint matches
- [ ] Public: a deleted collection is gone from the page address, contents page, sitemap and MCP list, and stays gone after a deploy

### Code-review checks
- [ ] API-5, TEST-7 — every write route has auth and both tests; the public read shows no draft record
- [ ] MIG-3, MIG-4, MIG-7 — a second run changes nothing, schema matches, no table dropped without Luke
- [ ] JS-6 — item words are escaped
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-collections.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-publishing.test.js`: the same
- [ ] TEST-10 — `api/tests/guide-mcp-server.test.js`: the same
