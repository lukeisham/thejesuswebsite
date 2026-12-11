---
type: reference
title: "Vibe Testing Rules"
description: "Smoke tests, guide tests and gate tests: TEST-1 to TEST-11. One of five parts of the house coding standard; vibe-coding-rules.md is the index."
---

# Vibe Testing Rules

Index: `vibe-coding-rules.md`.

## Contents

- [Test Rules](#test-rules)
- [How each rule is tested](#how-each-rule-is-tested)


## Test Rules

The tests every app, widget, tool and part carries, and how they run.

**TEST-1 — Stdlib runners only.**
Python: `pytest`. Java: JUnit. Rust: `cargo test` (RS-10). JavaScript: `node:test` +
`node:assert/strict`. No Jest, Vitest or mocking libraries (SR-2) — hand-build fakes.

**TEST-2 — Smoke, not exhaustive.**
About three tests per module: it imports cleanly, the happy path gives the right output, one
guard or failure path behaves. Plus TEST-7's gate tests and TEST-10's guide test, which are not
counted among the three and have no cap. Do not add tests for code the task did not change
(AG-1).

**TEST-2a — Run the suite before you report.**
Run the module's tests after every change and show the pass/fail summary (AG-2). Python:
`python3 -m pytest tests`. JavaScript: `node --test tests/<file>.test.js`. A red
test is reported, never hidden (AG-4).

**TEST-3 — One test file per module, in `tests/` beside the source.**
Named after the module, not the feature.

**TEST-4 — Isolated, in-memory, no network.**
Database tests build a fresh `sqlite3.connect(":memory:")` — never touch `Grammar_lexicon.db`
or any real store. No real network requests; no writes anywhere under `Memory/`.

**TEST-6 — Assert on behaviour.**
"It didn't crash" is not a test. Assert the actual output, return value, status, or state
change.

**TEST-7 — Anything with a gate gets a gate test.**
Where code enforces a permission, a read-only mode, or a write gate, it needs two tests: the
blocked path is genuinely blocked, and the permitted path passes through. The code is not done
until both exist.

**TEST-8 — DOM-dependent modules: a hand-built fake DOM.**
Run the real source against a small fake exposing only what the module uses. No jsdom (SR-2).

**TEST-9 — Import the real module.**
If a test must recreate source logic, a comment names the file and function it mirrors — a
passing test against a stale copy proves nothing.

**TEST-10 — The guide is tested against the thing, by four tests.**
These four are the only tests of a guide, for a skill and for an app, widget, multi-file tool or
part alike. The **record** is what the guide says: a skill's guide row (SK-19), or an app's
`GUIDE.md`, each module guide and `modules.json` (CORE-3, MOD-6). The **thing** is what the record
describes: a skill's `SKILL.md`, `reference/` files and `memory_footprint`, or an app's code. An app
keeps `tests/test_guide.py` (or `test_guide.mjs`) as its entry to the block. An app is held to
its guides first: the code is checked against `GUIDE.md` and the module guides, and the README only
against them, never the reverse. READ `System/Docs/guide-tests.md` WHEN you write or repair a guide test: it holds the method.

| # | Name | What it checks | Ends in |
| :-- | :-- | :-- | :-- |
| 1 | **Fingerprint** | One hash of the record and the thing, against the ledger | CHANGED or UNCHANGED; never FAIL. An item with no ledger entry is CHANGED. |
| 2 | **Anchors** | Record to thing: each hard fact the record states is found in the thing | PASS or FAIL |
| 3 | **Footprint** | Thing to record: each store, file or boundary value the thing holds is in the record | PASS or FAIL |
| 4 | **Stale eval** | The Intent is the same word for word everywhere it is copied | PASS, FAIL or SKIP |

1. **Fingerprint.** A skill's hash covers its guide row, its `SKILL.md` and `reference/` files, and its guide test. An
   app's covers its guide, module guides and `modules.json`, and the list of its code files (a line
   edit moves nothing a guide states; Anchors and Footprint catch a changed value). The ledger is one
   file beside the guide it covers and holds each item's hash from its last accepted run.
2. **Anchors.** A skill's anchors are the backticked names, paths, scripts, stores and `!Skill`
   names in its Inputs and Outputs cells, each found in `SKILL.md` or its `reference/` files. An
   app's are every path its third section names (which must exist), and each port, storage key,
   constant, message shape and "A calls B" row, found in the code (TEST-9). The scan must find
   something, so a broken scan cannot fail to report. Anchors also holds the record's form: a skill's row
   exists once, in the right guide, with its cells filled and no file inside the skill folder
   named; an app's `## Purpose` is within CORE-5's cap; the README
   is at most 30 lines, with no table, no tree in a code fence, no `Cross-app`, `Cross-module`,
   `Cross-boundary` or `Navigation` heading, and every path it names exists. A single-file tool
   has its docstring's paths checked the same way (APP-1).
3. **Footprint.** A skill: every store in `memory_footprint.read` and `.write` is covered by the
   Inputs or Outputs cell, every file the skill uses has a Files row (SK-26), and every row's file
   exists. An app: every boundary value the code holds appears in the guide's third section (a
   port, launcher path, copied or shared file, seed hand-off, storage key, magic number, cron job
   in `schedule.json`, a route another app calls), imported from the real file (TEST-9) or, for
   browser code, read from the one line that defines it. Where `modules.json` exists: every
   `guide` and `files` path exists and every module guide on disk is some module's `guide`; a file
   imports only names in another module's `interface`, and only from a module in its own
   `depends_on`, which has no cycle; when `complete` is `true` every code file, tests aside, is in
   exactly one module's `files` (while `false` the test prints the unlisted files); a module guide
   has `## Cross-module behaviour` and an app guide `## Cross-app behaviour`, or the older
   `## Cross-boundary behaviour` until MOD-7 rung 3. A field not yet given (MOD-7) is skipped.
4. **Stale eval.** A skill's row Intent equals its frontmatter `intent`, and the `intent` eval in
   its `guide-tests/` file quotes that Intent. An app has no eval, so the test prints SKIP.

**Run order.** The four tests always run together as one scripted block, with no model call:
`python3 System/Tools/skill-evals/guide_drift.py`. It prints only FAIL and CHANGED lines and a count.
Luke reviews each CHANGED item, then `--accept` records those that passed 2 to 4. The ledger takes an
item's hash only on `--accept`, so an unaccepted item stays CHANGED and drift cannot be hidden.
Whether a guide still reads true is judged by hand, not by a model; no guide test calls one (ADR 0010).

For a failure, fix whichever side is wrong, never the test (AG-4). An app claim the code cannot
confirm, such as a human step or an outside instruction, is exempt; a skill has none. Prove each
test can fail: break one fact on purpose, see the matching test fail, then restore it.

**TEST-11 — A change to a part runs every caller's tests.**
The callers are the ones the part's `GUIDE.md` names. Run each caller's suite, and the part's own,
before reporting (TEST-2a). A caller that fails because of the change is fixed in the same task.

**TEST-12 — Every rule names how it is tested.**
A rule is marked in *How each rule is tested* below with exactly one of: a linter type (`pointer`,
`syntax`, `style`, `nomenclature`, `bug`, `practice`), a guide test (`drift`,
`boundary`), `unit`, or `model` (no script can decide it). A new rule is added to that table in the
same change. The mark is the test a script should carry, not a promise that the script exists.

**TEST-13 — How each kind of check is coded.**

| Kind | Coded as | Why |
| :-- | :-- | :-- |
| `pointer` | A script that resolves each path, ID or link the rule names | Exact answer, no judgement |
| `syntax` | The language's own parser or checker (`ast`, `zsh -n`, `node --check`, `cargo check`, a JSON or YAML loader) | A regex misreads real syntax |
| `style` | The language's formatter in check mode (`cargo fmt --check`), else an `ast` check | Matches the tool Luke already runs |
| `nomenclature` | A name check over the parsed names or the folder listing | Names are data once parsed |
| `bug` | An `ast` walk with one check per rule, or `clippy` for Rust; each check fails loudly | One rule, one failure message |
| `practice` | The same walk as `bug`, reported as a warning, never a failure | Advice must not block work |
| `drift` | A script that compares each value a guide states with the code or the file (`test_guide`, TEST-10) | A value is either equal or not |
| `boundary` | A dependency-graph parser that finds missing, extra or wrong connections to dependents | A graph answers it exactly |
| `unit` | `pytest` for Python, JUnit for Java, `cargo test` for Rust, `node:test` for JavaScript (TEST-1) | One runner per language |
| `model` | A cold run by a Sonnet reviewer against the rule's text | No script can decide it |


## How each rule is tested

One mark per rule (TEST-12). A checker may not exist yet; `System/issues.md` lists those still to build. Checkers today: `comment_lint.py` (CORE-2), `code_lint.py` (syntax of every JSON, YAML, Python, JavaScript and shell file; JS imports; PY-6, PY-13, SH-NO, RS-2), `lint_skills.py` (skills), `test_guide` (TEST-10), `memory-lint.sh` (index, wiki and port pointers).

| Mark | Rules |
| :-- | :-- |
| pointer | APP-1, MOD-6, SR-11, SR-17, JS-5, RS-2, TEST-3, TEST-12, SH-5, CFG-3, CFG-8, VEN-1, VEN-2, VEN-4, FMT-3 |
| syntax | PY-10, RS-3, SH-1, SH-4 |
| style | CORE-2, CORE-4, CORE-5, CORE-6, PY-4, JS-3, JS-4, RS-8, CSS-1, CSS-2, CSS-3, SVG-6, MIG-5, CFG-2 |
| nomenclature | API-2 |
| bug | AG-4, SR-3, SR-5, SR-14, SR-15, PY-5, PY-6, PY-8, PY-13, JS-2, JS-6, RS-4, RS-5, RS-11, HTML-6, TEST-4, TEST-9, API-3, API-6, API-8, SQL-4, SQL-5, SQL-6, SQL-7, SQL-8, SH-2, HK-4, CFG-5 |
| practice | SR-2, SR-4, JS-7, RS-1, RS-9, CSS-5, TEST-1, SQL-10, SQL-11, SH-3, SH-6 |
| drift | MOD-5, TEST-10, MIG-2, MIG-4, CFG-4, CFG-7, HK-5 |
| boundary | CORE-3, MOD-1, MOD-2, SR-13, PY-12, TEST-7, TEST-11, API-1, API-5, CFG-1, VEN-3, FMT-1 |
| unit | RS-10, TEST-8, MIG-3, SH-7, HK-1, HK-2, FMT-2 |
| model | CORE-1, AG-1, AG-2, AG-3, AG-5, AG-6, MOD-3, MOD-4, MOD-7, SR-1, SR-6, SR-9, SR-12, PY-9, RS-6, RS-7, RS-12, TEST-2, TEST-2a, TEST-6, MIG-6, MIG-7, HK-3, CFG-6, CFG-9, FMT-4, TEST-13 |

