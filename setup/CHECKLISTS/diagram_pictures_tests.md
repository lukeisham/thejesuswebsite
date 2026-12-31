## Validation: Jerusalem renders and dashboard editing
**Plan:** jerusalem-renders-and-editing.md
**Date:** 2027-01-01

### Manual checks
- [ ] Each of the eight views loads; zoom swaps in the sharp picture without a jump
- [ ] Each pin and leader sits on its place in each view
- [ ] Callouts are readable over roofs, shadows and open ground
- [ ] Cutaway views show the inside of the Temple, palace and fortress
- [ ] Copy image pastes the render with its labels, in Chrome and Safari
- [ ] Dashboard: open Jerusalem, link a record, change a title, set a highlight; all eight views show it
- [ ] Dashboard: Draw box and Place pin are absent for Jerusalem
- [ ] The live public Jerusalem page answers 404; signed out, the preview route answers 401

### Code-review checks
- [ ] API-5 / TEST-7 — the preview route has both tests
- [ ] SR-5 — no downloaded texture or model in the repo
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Editable diagram text
**Plan:** diagram-editable-text.md
**Date:** 2027-01-01

### Manual checks
- [ ] Words mode: a click on a drawn line selects that line; Save changes it on the public page
- [ ] Heading, introduction and footnote can be found in the list and saved
- [ ] Reset brings back the page's words
- [ ] Copy image shows the saved words
- [ ] With the API off, the page shows its own words
- [ ] Signed out, the text write answers 401

### Code-review checks
- [ ] JS-6 — saved words go in with `textContent`
- [ ] API-5 / TEST-7 — the text route has both tests
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] No red ring shows on a linked part, on screen or in the copied image; hover and Tab still outline it
