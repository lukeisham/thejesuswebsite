# Diagram picture checks

Manual checks that show each diagram change reads and works for a visitor and the admin.

## 1. Validation: Jerusalem renders and dashboard editing
**Plan:** jerusalem-renders-and-editing.md
**Date:** 2027-01-01

### 1.1 Manual checks
- [ ] Each of the eight views loads; zoom swaps in the sharp picture without a jump
- [ ] Each pin and leader sits on its place in each view
- [ ] Callouts are readable over roofs, shadows and open ground
- [ ] Cutaway views show the inside of the Temple, palace and fortress
- [ ] Copy image pastes the render with its labels, in Chrome and Safari
- [ ] Dashboard: open Jerusalem, link a record, change a title, set a highlight; all eight views show it
- [ ] Dashboard: Draw box and Place pin are absent for Jerusalem
- [ ] The live public Jerusalem page answers 404; signed out, the preview route answers 401

### 1.2 Code-review checks
- [ ] API-5 / TEST-7 — the preview route has both tests
- [ ] SR-5 — no downloaded texture or model in the repo
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## 2. Validation: Editable diagram text
**Plan:** diagram-editable-text.md
**Date:** 2027-01-01

### 2.1 Manual checks
- [ ] Words mode: a click on a drawn line selects that line; Save changes it on the public page
- [ ] Heading, introduction and footnote can be found in the list and saved
- [ ] Reset brings back the page's words
- [ ] Copy image shows the saved words
- [ ] With the API off, the page shows its own words
- [ ] Signed out, the text write answers 401

### 2.2 Code-review checks
- [ ] JS-6 — saved words go in with `textContent`
- [ ] API-5 / TEST-7 — the text route has both tests
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] No red ring shows on a linked part, on screen or in the copied image; hover and Tab still outline it

## 3. Validation: Life of Jesus, one consensus dating
**Plan:** life-of-jesus-consensus.md
**Date:** 2027-01-01

### 3.1 Manual checks
- [ ] No diagram draws four options, an AD 33 view or a 4 BC birth track
- [ ] Source lines name authors who support the dating, each checked at its page, and none of Dickin, Humphreys and Waddington, or Steinmann and Young
- [ ] Each diagram shows, top to bottom: Biblical, rulers, manuscripts, inscriptions and coins, Life of Jesus
- [ ] Local ruler bars show on Birth and Death only; the overview draws Roman rulers only
- [ ] Coin, inscription and core icons are readable at start zoom
- [ ] Life: the Biblical track draws every marker in section 1.5 of the plan, with no overlapping labels
- [ ] Life: Start walks the 13 steps; the census step shows readings A and B and one birth date
- [ ] Birth: the Herod's death block comes first; broom star and Magi sit at 5 BC, after the birth
- [ ] Death: three Passovers are clear; the sediment marker says it does not choose the year
- [ ] Each dot and icon sits on its year; year columns and right-click impact light the right years
- [ ] Copy image keeps the icon colours
- [ ] Live: no old saved line shows; each record link opens its record; the dashboard preview draws all three

### 3.2 Code-review checks
- [ ] CSS-2 — no literal colour in the drawings or `diagram-data.css`
- [ ] MIG-4 — migration and `schema.sql` hold the same links
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Dating arguments as tests and weights
**Plan:** dating-arguments.md
**Date:** 2027-01-02

### Manual checks
- [ ] The Life diagram looks the same as before with every weight at 1
- [ ] Raise a weight so another date wins: the bar, key, text file and JSON all move together
- [ ] Ask an agent for the diagram as text, as a picture and as reasoning: it picks the right file each time

### Code-review checks
- [ ] AG-3 — a rule is only `min`, `max` or `in` on one value
- [ ] SR-4 — no copy of the tests or weights outside `dating-argument.json`
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
