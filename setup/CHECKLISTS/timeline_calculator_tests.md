## Validation: Timeline-Calculator
**Plan:** timeline-calculator.md
**Date:** 2027-01-02

This list says what to check by hand before the Timeline-Calculator is accepted.

### Manual checks
- [ ] Run "born 1 BC": the life parts move, the failed parts are hollow and the graph is red
- [ ] Best fit is green, and a theory that fails 1 to 3 tests is orange
- [ ] Empty the "Died" box: the tests that need it read "Not tested", score nothing and stop a green result
- [ ] Change one date far from the life of Jesus: the dates after it, the tests and the score change with it
- [ ] Every label outside the life of Jesus shows its lines, and a higher connection score gives a wider line
- [ ] Select a name: its chain stands out
- [ ] Add many copies of one coin: no marker number changes
- [ ] The timeline-data lists scroll, and the Terms list opens and closes
- [ ] Drag the birth, type a year and use the arrow keys: all three give the same result
- [ ] Remove records in the menu: markers with fewer than two separate facts go away
- [ ] Viewer mode has no editing. The live public page answers 404
- [ ] Admin: add a timeline-data record and promote it. The witness gets its own code
- [ ] Robot: create and edit a timeline-data record with the key. A delete and a promotion are refused
- [ ] Search: `agent.js find` and the admin all-content view show a draft timeline-data record, by title and by `TD` code
- [ ] Batch: `td-preview` changes nothing. `td-batch` with one bad record saves none, and a good file saves all

### Code-review checks
- [ ] MOD-5 — the engine imports nothing from the page or the API
- [ ] API-5, TEST-7 — each write and unpublished read needs sign-in
- [ ] Touch rule + CORE-5 — each `modified` file: comments give the why and the links, and the guide matches
- [ ] TEST-10 — `api/tests/guide-calculator-engine.test.js` fails with the rule, file, line and guide path
- [ ] Two or more connections into one life label add to its score; a second type adds 1 more; reasoning adds nothing
- [ ] Each timeline-data record has the consensus date, description and title. A note only explains an unclear title, with no doubt or gloss
- [ ] Change the ministry length: the death moves. Change the first Passover: the ministry length stays
- [ ] Open "Readings": each change fails or passes only its own tests, and the title counts the changes
- [ ] No setting lets the crucifixion pass outside a Friday year
- [ ] The census has three readings, and "Quirinius, AD 6" shows what it costs
- [ ] The best fit lists every tied theory
