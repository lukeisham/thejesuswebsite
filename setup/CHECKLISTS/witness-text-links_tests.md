# Witness text links checklist

## Validation: Witness text links
**Plan:** witness-text-links.md
**Date:** 2026-12-30

### Manual checks
- [ ] A witness with all three sources shows three buttons below the record; one with none shows none
- [ ] On a phone width the buttons stack in one column
- [ ] The text page shows source and formatting at the top, and says "I", not "we"
- [ ] Highlighted quotes show in gold on screen and with no background in print
- [ ] A draft witness's text page shows not-found
- [ ] In the admin, the Highlight button shows in the two witness text editors and nowhere else
- [ ] A text with no source cannot be saved, and the error names the field

### Code-review checks
- [ ] API-5, TEST-7 — each new signed-in route has both gate tests
- [ ] MIG-4 — schema and migration match
- [ ] JS-6 — only `renderRichText` output goes into `innerHTML`
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-document-records.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
