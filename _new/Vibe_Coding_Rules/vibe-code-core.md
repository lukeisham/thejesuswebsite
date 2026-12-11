---
type: reference
title: "Vibe Code Rules — Core"
description: "Scope, core comment rules, agent conduct, modules, setup, vendored code and file formats: the rules that hold for every code type. One of five parts of the house coding standard; vibe-coding-rules.md is the index."
---

# Vibe Code Rules — Core

Index: `vibe-coding-rules.md`.

## Contents

- [Scope — every code type in `SystemTaxonomy.md`](#scope--every-code-type-in-systemtaxonomymd)
- [Core Rules](#core-rules)
- [Agent Rules](#agent-rules)
- [Module Rules](#module-rules)
- [Setup Rules](#setup-rules)
- [Vendored Code Rules](#vendored-code-rules)
- [File Format Rules](#file-format-rules)


## Scope — every code type in `SystemTaxonomy.md`

Every kind and form of code in `System/Docs/SystemTaxonomy.md` is held to this file, by the rules
below. Code that serves only one skill is the exception: its own rules are SK-22 and SK-25 in
`skill-writing-rules.md`, and the language sections here still apply to its lines.

| Code type | Rules |
| :-- | :-- |
| App, Widget, Tool, Part | APP-1, MOD-1 to MOD-7, SR-12, SR-13, the language sections, TEST, API, PY-12 |
| Wiring: register, schedule, launcher, harness config, CI workflow | CFG-1 to CFG-9, SH-5 |
| Shell: cron job, launcher, harness script, setup script | SH-1 to SH-7 |
| Hook | HK-1 to HK-5 |
| Vendored file, built output, generated cache | VEN-1 to VEN-4, CFG-7, CFG-8 |
| Data and schema file | FMT-1 to FMT-4, MIG, SQL |
| Test and fixture | TEST-1 to TEST-11, SR-14 |
| Credentials | SR-5, SR-14 |
| Draft or trial copy | SR-12 step 2, `!Checkpoint` Gate C |
| Rollback copy | SR-11 |
| Code kept in `Memory/` | SR-17 |
| Any code that writes a file or calls outside | SR-15, PY-13 |

---

## Core Rules

These rules hold in every file a task edits. The only breaks allowed are a rule exception Luke
grants and logs (CORE-4) and a vendored file (VEN-3). A breach in a file the task edits is dealt
with by AG-6's one rung, even outside the lines the task touches (AG-1); a file the task only
reads is left alone. `python3 System/Tools/comment-lint/comment_lint.py <changed files>` checks them;
run it before you report a change as done. It also runs over the whole tree in the weekly
memory-lint cron.

Each kind of information has exactly one home. An app's four files are set out in APP-1; the
other homes are:

| Home | Holds | Never holds |
| :--- | :--- | :--- |
| **The code** | What it does and how, through names and structure (CORE-1). Comments: the non-obvious *why* and the connections (CORE-2). | History, decisions, permissions, or a restatement of a line. |
| **`System/Docs/adr/`** (the Lukeatron ADR folder) | Important decisions, and permissions to break a vibe coding rule in a way that reaches beyond one app, as Architecture Decision Records (CORE-4). | Anything confined to one app. |
| **Commit message** | What changed and why, for this change. | — |

**CORE-1 — Code documents itself.**
Intention-revealing names, small focused functions, early returns, and a structure that reads
without commentary. If a comment is needed to say *what* a block does, rename or split the
block instead. Docstrings (Python) and JSDoc (JavaScript) go on public or exported functions
and on genuinely complex logic only.

**CORE-2 — Comments explain *why*, for a future AI.**
The reader of a comment is the next agent to change this code. A comment says only what that
agent cannot get from the names and signature: the non-obvious reason, the constraint, and how
the code connects to other functions or files — what calls it, what it depends on, what breaks
if the connection changes. It may cite a rule ID from this file (`API-5`), because this file is
permanent.

A comment never holds:

- history: what the code used to do, what changed, what was fixed, which task prompted it;
- a date, a version, or who decided or asked for something;
- a decision, an approval, a permission or a rule exception ("exception granted", "Luke chose");
- a spec, requirement or decision ID (`FR-14`, `AD-6`, `D13`): specs are retired after the
  build, so the ID points nowhere. State the reason itself instead;
- a narration of what the next line obviously does;
- a navigational pointer that only says where something else lives. A change worth recording that
  reaches beyond one file is an ADR in `System/Docs/adr/` (CORE-4).

A stale comment, or one that restates the code, in a file you are editing is deleted the moment it
is noticed.

- ✅ `# Host check defeats DNS rebinding; Origin check stops other sites posting.`
- ✅ `# Called by board.js on every drop; the order it returns is the saved order.`
- ❌ `# Loop over the items` · `# Fixed bug where X was null` · `# Changed to use Path`
- ❌ `# API-5 exception granted by Luke 2026-09-11` · `# per frontend.spec AD-2`

---

## Agent Rules

How an agent behaves while it writes code.

**AG-1 — Change only what the task names.**
No drive-by refactors, renames, reformatting, import reordering or "while I was here" fixes.
If you see another defect, leave the code alone, name it in your reply, and record it as a `bug`
row where AG-6 *The limit* says. The one exception is AG-6's rung for each file you touch.

**AG-2 — Done means you ran it.**
Before you report a change as done, run the script, the tests, or the page, and show the result.
Never write "this should work". If you could not run it, say so and say why.

**AG-3 — Build only what was asked.**
No configuration options, CLI flags, environment switches, abstraction layers, plugin hooks,
retries or fallbacks that the task did not ask for. Three similar lines are better than a helper
used once. Add the generality when a second real caller needs it.

**AG-4 — Never make an error disappear; fix it.**
Never edit a test to match broken output, loosen an assertion, skip a test, or wrap a call in
`try` to silence an exception. If the test is wrong, say why before you change it.

**AG-5 — Check before you call.**
If you are not sure a function, method, flag or file exists, check: `grep` the repo, read the
module, or run `python3 -c "help(module.name)"` / `node -e`. Never guess an API's name or
signature.

**AG-6 — Each touch moves a file up one rung.**
Whenever a task edits a file, read the whole file against this file's rules, find the first rung
below that is not yet met, and make that one change, no other. Repeated touches climb the ladder
until the file meets every rule. The last rung is "no further changes required for alignment with
the rules". Files the task does not touch are left alone.

1. **Comments (CORE-1, CORE-2).** Delete comments that restate the code or hold history; add the
   missing *why* and connections. This rung covers every such comment in the file.
2. **App files (APP-1).** The app, widget, tool or part the file belongs to carries the files
   APP-1 sets out, in their form. A missing `GUIDE.md` is made from the cross-boundary content of
   the README, and the README is cut to its short human form.
3. **Cross-app behaviour (CORE-3, TEST-10).** If the file touches behaviour that crosses an app,
   project or file boundary, check that `GUIDE.md`, and any other document that tells an agent how
   the code behaves (`seed/guides/`, a `REFACTORING_GUIDE.md`, a tool's module docstring),
   describes it, and that the file does what they say. Add a missing description, fix whichever
   side is wrong (AG-4), and add the `test_guide` check for any new boundary value.
4. **Any other rule.** Walk the checklist at the top, row by row, and fix the first row the file
   breaches, across the whole file.
5. **Modules (MOD-7).** Take the first MOD-7 rung not yet done for the module that holds the file.
   This rung is itself one step of MOD-7's ladder.

**Report the rung.** Say in the reply which rung was taken and what changed, or "no further
changes required for alignment with the rules". Name any lower rung left undone only if it is
risky (below); the next touch finds the rest.

**The limit.** A rung whose fix is a risky rewrite is not taken in this task; take the next rung
instead. A fix is risky when it could change behaviour that no test covers, when it needs a file
move, or when it reaches into files the task does not touch. Record the risky rung once as a `bug`
row through `entries.py`: in the `issues.md` of the app, widget, tool or part it belongs
to, or in `System/issues.md` for a file that belongs to none. Name it in your reply.

---

## Module Rules

How code is divided into modules. A module is one file or one folder that does one job behind a
declared interface. These rules hold for every App, Widget, multi-file Tool and Part. A one-file
Tool is one module and needs none of this. New code follows MOD-1 to MOD-6 from the PRD on
(`!AppDevelopment`); existing code reaches them by MOD-7.

**MOD-1 — One job per module.**
State the module's job in one sentence without "and". If you cannot, split it. Everything in a
module changes for the same reason. A catch-all `utils`, `helpers` or `common` module is a
defect: give each function the module whose job it serves.

**MOD-2 — Modules meet only through interfaces.**
A module uses another only through the names that module declares in its `interface`. Never
import a private name, read another module's internal data structure, or share mutable global
state. A file in another module is not reached into, even when it is one `import` away.

**MOD-3 — Hide what is likely to change.**
Export only what another module uses today (AG-3). Data structures, helpers, algorithms, file
formats and outside dependencies stay private. A private name in JavaScript is simply not
exported; in Python it starts with `_` and is not listed in `__all__`.

**MOD-4 — Divide by responsibility, never by type or size.**
Functions that always change together, or mean nothing apart, share a module. Never group by
technical type (all models, all views, all handlers) or split a file only because it is long.
Ask two questions: what changes together, and what should the rest of the code not know?

**MOD-5 — Interfaces change less than internals.**
When a detail inside one module forces edits in several others, the seam is wrong: narrow the
interface or move the code that changes together into one module. `depends_on` has no cycle.
Prefer several small modules to a few large ones, but stop before the dependency graph is hard
to follow.

**MOD-6 — `modules.json` is the one list of modules.**
It sits at the root and holds `complete` (`true` once every code file is listed) and `modules`,
one object per module:

| Field | Holds |
| :--- | :--- |
| `name` | The module's name, which is its folder or file stem |
| `purpose` | The MOD-1 sentence, which the module guide's Purpose expands |
| `guide` | Path to its guide (CORE-3) |
| `files` | Every file it owns, relative to the root |
| `interface` | The names other modules may use |
| `depends_on` | The modules whose interface it uses |

No other file lists the modules; the app guide's Navigation draws them but does not restate the
fields. JSON, so `test_guide` reads it with the standard library (SR-2).

**MOD-7 — Existing code converges one rung per touch.**
When a task edits a file in a thing that does not yet meet MOD-1 to MOD-6, take the first rung
below not yet done, for the module that holds the file, and only that rung (AG-6 item 4). First
judge by MOD-1 whether the thing has more than one job: one job ➔ it is one module, needs no
`modules.json`, and no rung applies. Choose the file's module by MOD-1 and MOD-4. Never move or
rename a file only to fit a module; a move is its own requested refactor. A rung that cannot be
taken without a file move, or without changing code no test covers, is not taken: record a `bug`
row (AG-6, *The limit*) and stop. MOD-7 is AG-6's last rung: it is reached only when rungs 1 to 4
are met.

1. The module has no entry ➔ add its `name`, `purpose` and `files`, creating `modules.json` with
   `complete: false` if it is missing. `guide`, `interface` and `depends_on` wait for later rungs.
2. The module has no guide ➔ write it, moving its cross-module rows out of `GUIDE.md`; set its
   `guide` path; add its checks to `test_guide`.
3. The app guide still says `## Cross-boundary behaviour` ➔ rename it `## Cross-app behaviour`
   and the heading `test_guide` looks for.
4. The module has no `interface` or `depends_on` ➔ declare them from what the code does now; add
   check 6 of TEST-10.
5. The edited file reaches into another module's internals ➔ route it through the interface.
6. Every code file is listed ➔ set `complete: true`, which turns on check 7 of TEST-10.

One rung is the whole of the touch: AG-6 allows no other change in the same touch.

---

## Setup Rules

How code is laid out and what it may depend on, in every language.

**SR-1 — One file, one job.**
A script, module, or viewer does one thing, named by its filename. Combine functions in one
file only when they form a single linear sequence or share one type and purpose (for example,
a loader and the validator for the same file format).

**SR-2 — Dependencies: none by default.**
**Lukeatron's baseline is the Python standard library and vanilla browser JavaScript** — no
`pip install`, no venv, no `requirements.txt`, no npm packages. Anything else needs Luke's
explicit sign-off before it enters the repo, and never for something the stdlib or a
twenty-line module already does. The one standing exception is `pytest`, for Python tests (TEST-1).

**SR-3 — Nothing Luke waits on is unbounded.**
A page, a build script or a cron sweep never reads, queries or returns without a bound: it reads
the targeted part of a store, not the whole store; it streams or limits a query (PY-9, API-8); it
caps a request body.

**SR-4 — Share, don't copy-paste.**
Before adding logic to one script, grep its siblings for it — if it exists, extract to a
shared importable module beside them and have all of them call it. Fixing a bug in one copy
means grepping the rest for the same pattern before closing it.
Inside one app, the shared module sits beside its callers. Logic shared by two or more apps,
widgets or tools becomes a part in `System/Parts/`. Copying a whole app or widget to make a new
one does not violate this rule.

**SR-5 — Secrets never enter the repo.**
Credentials, tokens, and API keys live in `System/Credentials/` or `.env` and are read at
runtime — never hardcoded, never in a test fixture, a comment or a log. Confirm `.gitignore`
covers a new secret file *before* writing to it. This repo lives in Dropbox and on GitHub: a
secret written here is synced to the cloud and committed to history.

**SR-6 — Match the neighbours before inventing.**
Read the closest existing sibling file before writing a new one, and absorb its conventions —
naming, argument handling, logging format, house idiom. A new file that looks nothing like the
file next to it is a defect even if it runs.

**SR-9 — Screen text serves only the person using the thing.**
Text that exists for whoever builds or maintains the code — a validation rule, an invariant, a
"this is required because…" justification — goes in a code comment (CORE-2), never into the
interface. An **error message shown after an action fails** is UI. A **permanent caption
restating the rule** is not: "Name is required" beside a field that just refused to save is
UI; "Name — required, a record cannot be saved without one" printed under the heading is a
comment that escaped. In the other direction, genuine user guidance — what a control does,
what a state means — belongs in the UI, not only in a comment.

**SR-11 — Code never reads from `Trash/`, `Archive/` or a `rollback/` folder.**
All three hold retired or superseded material. No script, app, viewer, test or tool opens, lists,
imports, globs or walks a path inside them, and none depends on a file being there. A tree walk
skips all three, and test discovery never starts inside a `rollback/` folder.

**SR-12 — An agent may create a Tool or Part when its work needs one.**
No request from Luke is needed. A Widget or App still needs his request (`!AppDevelopment`).
1. **Kind first.** Run the kind test in `SystemTaxonomy.md`. A script used by one thing stays
   inside that thing (SR-4). A Tool is run alone to do one job and exit. A Part is imported by
   two or more callers, or kept for reuse.
2. **Built as Trial.** Write it in `System/Sandbox/<Name>/`. Move it to `System/Tools/<Name>/` or
   `System/Parts/<Name>/` only after its tests pass, through `!Checkpoint` Gate C.
3. **Carries its kind's files** (`SystemTaxonomy.md` *What each kind carries*, APP-1) and its tests
   before promotion.
   A Tool states whether it fails open or closed. A Part's `GUIDE.md` names every caller, and each
   caller's tests pass (TEST-11).
4. **Wiring is not self-registered.** A schedule, port, hook or launcher for it needs Luke's yes,
   then its checker runs.
5. **Reported.** The reply names the new Tool or Part, its kind and why. One `accepted` ADR
   goes in its `docs/adr/`.

**SR-13 — A second caller promotes single-use code to a Part.**
The agent that adds the second caller makes the move, in the same task. Code that one thing uses
lives inside that thing (SR-4); the moment a second thing imports it, it is a Part.
1. **Move it.** Build `System/Parts/<Name>/` as SR-12 steps 2 and 3 set out. Code that is run
   alone, not imported, becomes a Tool instead.
2. **Repoint and delete.** Point the first caller at the Part and delete the original. No copy
   stays.
3. **Prove both.** The Part's `GUIDE.md` names both callers, and both callers' tests pass (TEST-11).

**SR-14 — Sealed content and real records stay out of code.**
Code never reads a path listed in `LukeatronWiki/_sealed.yaml` or the pastoral log, except the
tool or skill that owns it. No code, test, fixture, comment or log line holds text copied from
`People/`, a sealed path or the pastoral log. Fixtures are invented; an address ends in `.test`.
This repo is pushed to GitHub, so a copied line is published.

**SR-15 — Files are written whole or not at all.**
Code that overwrites a file another process, app or Mac reads writes to a temp file in the same
folder, then replaces the target with `os.replace`. Dropbox syncs a half-written file to the
other Mac. Appending one log line is exempt.

**SR-17 — Code kept in `Memory/` is never run by System.**
Nothing outside `Memory/Medium-Term/Projects/` imports, executes, serves or schedules code that
sits under `Memory/` (`SystemTaxonomy.md`, *Code kept in Memory/*). Reference code that a System
thing needs is copied in as a vendored file (VEN-1 to VEN-4). Projects wiring keeps its five limits;
one that breaks them moves to `System/Tools/` or `System/Parts/`.

---

## Vendored Code Rules

Vendored code is a third-party file copied into the tree, for example `sql-wasm.js` and
`sql-wasm.wasm` in `shell/build/vendor/`.

**VEN-1 — Needs sign-off, then a record.**
Vendoring is a dependency (SR-2) and needs Luke's explicit sign-off, recorded in an ADR in the owner's
`docs/adr/` (CORE-4). The app's `GUIDE.md` lists each vendored file with its source URL, its
version and why the stdlib or a twenty-line module does not do the job.

**VEN-2 — Pinned, never edited.**
Keep the file byte-for-byte as released, in a `vendor/` folder. A fix goes in a wrapper beside it,
not in the file. Update by replacing the file whole and re-running the app's tests (TEST-11).

**VEN-3 — Outside the house rules, inside the tests.**
CORE-1, CORE-2 and comment-lint do not apply to a vendored file, and AG-6 does not bring it up to
standard. A test still loads it and asserts the one behaviour the app relies on (TEST-9).

**VEN-4 — Licence kept.**
The licence text stays beside the file. A file with no clear licence is not vendored.

---

## File Format Rules

A file format is data that two sides share: an `.ahmap` map file, a seed JSON, a `.geojson` layer, a
`schema.sql`.

**FMT-1 — One reader and one writer.**
One module reads and writes a format (`mapfile.js` for `.ahmap`); nothing else parses it. The app's
`GUIDE.md` names that module, the keys it reads and writes, and what breaks if one changes (CORE-3).

**FMT-2 — Versioned and tolerant on read.**
A saved format carries a version key. A reader accepts every earlier version and tolerates a missing
optional key; a writer always writes the current version. A key is added with a default, never
repurposed.

**FMT-3 — Old files are fixtures.**
`tests/fixtures/` holds a saved file from each earlier version, and a compatibility test opens each
(TEST-9). A format change is not done until every fixture still opens.

**FMT-4 — A breaking change is a migration.**
When an old file can no longer be read, write a one-way migration that follows MIG-2 to MIG-7:
idempotent, verified before it replaces anything, and confirmed with Luke when it rewrites his data.

