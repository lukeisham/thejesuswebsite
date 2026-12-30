## Validation: World event globe
**Plan:** world-event-globe.md
**Date:** 2026-12-30

### Manual checks
- [ ] A world event page shows the globe beside the facts, with the event facing the reader
- [ ] A single place shows a dot and ring; a region shows a shaded circle
- [ ] The globe has no buttons and no caption, and the Jerusalem diamond shows when the globe faces it
- [ ] An event near Jerusalem shows the event mark on top of the diamond
- [ ] A mouse drag turns the globe every way
- [ ] On a phone, a sideways swipe turns the globe and an upward swipe scrolls the page
- [ ] With the globe focused, the arrow keys turn it and the focus ring shows
- [ ] "Read more" sits under the date and names Britannica or Wikipedia
- [ ] At 375px the globe sits above the facts and nothing scrolls sideways
- [ ] An event with no position shows no empty space
- [ ] Witness and apologetics pages look as before and do not request the globe files
- [ ] The admin saves latitude 0 and shows it again; latitude 100 is refused by name

### Code-review checks
- [ ] MIG-4 — the migration and `schema.sql` have the same columns and checks
- [ ] CSS-2 — `globe.css` uses tokens only
- [ ] JS-6 — the globe view sets no `innerHTML`
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-event-globe.test.js`: fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-document-records.test.js`: fails with the rule, file, line and guide path
