---
type: reference
title: "Vibe Guide Rules"
description: "How a guide, README, ADR and document are written and what the wiring around them must show: CORE-3 to CORE-6, APP-1 and HK-5. One of five parts of the house coding standard; vibe-coding-rules.md is the index."
---

# Vibe Guide Rules

Index: `vibe-coding-rules.md`.

## Contents

- [App Rules](#app-rules)


**CORE-3 — Cross-boundary behaviour lives in the guides.**
Every app, widget, multi-file tool and part has a `GUIDE.md` at its root (APP-1), written for the
next agent to change the code and read by no one else. A thing with two or more modules (MOD-1)
also has one guide per module and a `modules.json` index (MOD-6). A single-file tool in
`System/Tools/` keeps the same three parts in its module docstring, which stands in for the guide.

| Guide | Where | Its boundary | Third section |
| :--- | :--- | :--- | :--- |
| App guide | `<root>/GUIDE.md` | The edge of the app, widget, tool or part | `## Cross-app behaviour` |
| Module guide | `<module folder>/GUIDE.md`, or `<root>/guides/<module>.md` for a one-file module | The edge of one module | `## Cross-module behaviour` |

Each guide holds three things and nothing else, besides its Contents (CORE-6):

- **Purpose** — the length CORE-5 sets. It states, in this order: what the thing (app or module)
  is for; its input (the stores, files, seeds, user actions or other modules it takes in); its
  output (the pages, files, writes or interface it produces); and the few functions essential to
  it. It names no screen, control or key, and no value that `test_guide` checks; those belong in
  the third section.
- **Navigation** — an ASCII map of what lives where. Structure only, no per-file commentary. An
  app guide's map shows its modules; a module guide's map shows its files.
- **Cross-app or cross-module behaviour** — everything outside the boundary that depends on it
  or that it depends on. For an app: a launcher, a port, a shared file, a copied file (such as
  `escape-html.js`), a seed hand-off, a cron job, another app or project it reads or writes, an
  outside tool or instruction it relies on. For a module: each name in its interface and who
  uses it, each name it uses from another module, a message or event one module sends and
  another handles, a data format one module writes and another reads. Give each one the exact
  name, path, key, shape or number, who sets it, who reads it, and what breaks if it changes. An
  ASCII life-cycle or layout diagram belongs here when a process or screen crosses files. If
  there is none, the section says so. A part's app guide names every caller.

A guide written before modules uses one heading, `## Cross-boundary behaviour`, for both scopes;
`test_guide` accepts it in an app guide until MOD-7 renames it.

Apart from Purpose's cap (CORE-5), a guide has no length limit: it is as long and as exact as the
behaviour needs, because `test_guide` turns each claim into a check (TEST-10). It never walks
through function bodies or restates logic. A behaviour that crosses a boundary and is not in a
guide is a defect, even if a comment mentions it. Each row lives in one guide only: the app guide
for the app's edge, the module guide for the module's edge.

**CORE-4 — Important decisions and permissions are recorded as ADRs, never commented.**
Every decision and permission is one Architecture Decision Record (ADR): one Markdown file in an
`adr/` folder, plus a status list in that folder's `index.md`.

**Permissions are always recorded; the bar below never filters them.** A permission is an access
grant (a write, a publish, a push, a deletion, a skipped check) or an allowed break from a rule.
Each one names what is allowed, its limit (the exact paths, the one change, the one pass) and the
reason. A spent permission stays, so a later agent can see what was ever allowed.

A decision or an approval is important when it passes at least one test:

- **Hard to reverse** — undoing it costs a migration, a deletion or a change outside the repo.
- **Surprising** — a future agent, reading only the code and the guide, would likely do it
  differently.
- **Load-bearing** — other code, apps or rules depend on it.

A minor, routine or easily guessed decision passes none and is never recorded; it lives in the
commit message. An approval that only confirms what the code or `GUIDE.md` already shows (a
count, a version bump, "build accepted") is not recorded.

**Where the folder lives** (one folder per scope; the scope is the one that owns the code):

| Scope | ADR folder |
| :--- | :--- |
| An app, widget, tool or part (a part's decisions stay in the part, though they reach its callers) | `<its folder>/docs/adr/` |
| A core skill or a Skillbank skill | `System/CoreSkills/docs/adr/` or `System/Skillbank/docs/adr/`; the ADR names the skill |
| Lukeatron-wide, or reaching beyond one app or skill | `System/Docs/adr/` |

**The shape of one ADR.**

```
adr/
├── index.md           status list, read first by an agent
├── 0001-database.md   Status: Superseded
├── 0002-jwt-auth.md   Status: Accepted
└── 0003-database.md   Status: Accepted (supersedes 0001)
```

- The file name is `NNNN-slug.md`: four digits counted up from `0001`, never reused, and a short
  lowercase slug of the decision.
- The frontmatter holds `status` (`proposed`, `accepted`, `rejected` or `superseded`), `kind`
  (`decision`, `permission` or `exception`), `date`, `supersedes` and `superseded_by` (a number or
  empty). A skill ADR adds `skill`. An `exception` ADR adds `rule` (the rule ID); a `permission`
  or `exception` ADR adds `limit` (the exact paths or the one change).
- The body has four short sections, in this order: `## Context` (the forces; why a choice was
  needed), `## Decision` (one rule or fact, in the present tense), `## Consequences` (what now
  holds, and what it costs) and `## Rejected alternatives`. Plain words, no build narration, no
  counts.
- `index.md` has one table: `#`, `Title`, `Kind`, `Status`, `Supersedes`. It carries no prose. An
  agent reads `index.md` first and opens only the ADRs whose rows it needs. Only `accepted` rows
  bind; a `superseded` row points at its replacement.
- An ADR is never edited after it is accepted, except to set `status: superseded` and
  `superseded_by`. A reversal or a change is a new ADR whose `supersedes` names the old number,
  with the old file's status set in the same pass and both `index.md` rows updated. A `rejected`
  ADR stays, so a future agent does not propose the same thing again.
- The agent judges first that the decision passes the bar above, and gives its reason in the
  `Context`. Luke's explicit grant makes a `permission` or `exception` ADR `accepted`; until then
  it is `proposed` and the matter is a defect.

A rule exception needs Luke's explicit grant. Until it is granted and recorded, a break from a
rule is a defect. Once an `accepted` `exception` ADR exists, code that matches it is intentional:
before you "fix" a rule break, read the folder's `index.md` and the ADR.

A single exception is recorded only in its ADR: granting one never edits this file. When the same
rule has exceptions in three or more places, the agent that finds the third proposes a change to
the rule to Luke, naming each exception; on his approval the rule changes and the exceptions it
makes redundant are superseded. A grant the rule itself provides for (a PY-12 write grant) is not
counted.

**CORE-5 — Purpose first, parts numbered in sequence, tables only for parallel items.**
This covers every Markdown document written for code: `GUIDE.md`, PRDs, specs, build prompts
and any other doc. It does not change the fixed forms of `README.md` (APP-1), `issues.md` (APP-1),
an ADR (CORE-4) or `SKILL.md` files (`skill-writing-rules.md`). A
document
in another form is converted the next time a task edits it; documents no task touches are left
alone.

1. **Purpose first.** The document opens with a `## Purpose` section: what the document is for,
   what it takes in and what it produces. Aim for 100 words and never go over 150. `test_guide`
   counts the 150 (TEST-10).
2. **Numbering.** Headings below the first level, steps and list items are numbered 1, 2, 3 in
   order, with no gaps. An item that stands for a permanent ID carries that ID instead of a
   sequence number: a rule ID such as `CORE-3`, or a spec ID that still resolves. A heading that a
   test or tool finds by its exact name stays unnumbered: `## Purpose`, `## Contents`, `## Navigation`,
   `## Cross-app behaviour`, `## Cross-module behaviour` and the older `## Cross-boundary
   behaviour`.
3. **Form.**

| Content | Form |
| :--- | :--- |
| Three or more items that share the same fields | A table |
| A reason or an explanation | Prose |
| Steps that happen in order | A numbered list |
| Anything one sentence says | One sentence, never a table |

**CORE-6 — A guide opens with its Contents.**
Every app guide and module guide (CORE-3) has a `## Contents` section at the very top. Only the
front matter (if any), the title and `## Purpose` come before it, in that order. Contents lists
every other `##` heading in the guide, in order, each as a link to its section. A guide without
one gains it the next time a task edits it. A single-file tool's module docstring is exempt.

---

## App Rules

What files an app, widget, tool or part carries, and the form of each.

**APP-1 — Every app, widget and multi-file tool carries four files at its root.**
Check them whenever a task touches the app. A missing file is added then, not later. AI writes all
four. The fourth is a `docs/adr/` folder (CORE-4), not a file.

| File | Read by | Holds | Never holds |
| :--- | :--- | :--- | :--- |
| `GUIDE.md` | AI only | Purpose, Navigation and Cross-app behaviour, exactly as CORE-3 sets out; each module guide the same at module scope. Present tense, edited in place, tested by `test_guide` (TEST-10). | History, dates, counts, status, decisions, permissions, or anything the code already says. |
| `README.md` | Humans only | What the app is, how to open it, how to use it (below). | Cross-app or cross-module behaviour, navigation, architecture, history, decisions. |
| `docs/adr/` | AI | One ADR per important decision, permission and granted rule exception, and an `index.md` status list (CORE-4). | Routine edits, build notes, how the code works. |
| `issues.md` | Luke first, then AI | Every open wish and every open bug, in one list. | Decisions, history, or how the code works. |

**Other kinds.** The kinds are defined in `System/Docs/SystemTaxonomy.md`. A tool with one code
file, not counting tests, has no `GUIDE.md` and no README: its module docstring stands in (CORE-3).
A part carries `GUIDE.md`, and no README unless a person uses it directly. Every tool and part also
carries `issues.md` and `docs/adr/`, as an app does.

**Modules.** A thing with two or more modules (MOD-1) also carries `modules.json` at its root
(MOD-6) and one guide per module (CORE-3). A one-module thing has neither: its `GUIDE.md` is the
whole guide.

**Wiring** (a register, schedule, hook list or launcher) carries none of these files. Its checker
Tool, named in `SystemTaxonomy.md`, holds it to account. The checker's guide or docstring describes
the
Wiring's shape and every reader of it, and the checker's tests check both. Issues with the Wiring
go in the checker's `issues.md`; decisions about it go in `System/Docs/adr/`.

**The README is for a person who wants to use the app.** It holds three short parts: one or two
sentences on what the app is; how to open it, as commands or a link that can be copied; and how
to use it, only where the screen does not already say. Nothing else. It has no table, no
navigation tree, no architecture, no port or file list, no decisions, no history, and no
developer instructions. Anything an agent needs goes in the guide, and the README does not repeat
it. It stays at most 30 lines; `test_guide` fails above that (TEST-10). A public app's README adds
only what a stranger needs to install it and know its licence (`!AppDevelopment` Going Public),
within the same cap.

**`issues.md` and each ADR `index.md` hold tables only.** No prose list or paragraph carries a
record. A file in any other form is converted the next time a task touches the app (AG-6). A
folder that still holds an `app-decisions.md` is converted to `docs/adr/` then: each *Key
decisions* row becomes an `accepted` ADR, each *Rule exceptions* row an `accepted` `exception` ADR,
and an *Approvals* row only if it passes the CORE-4 bar; the old file is then deleted.

- An ADR `index.md` is one table: `#`, `Title`, `Kind`, `Status`, `Supersedes` (CORE-4).
- `issues.md` is one table: `#`, `Kind`, `Item`, `Raised`. `Kind` is `wish` or `bug`. `Item` is
  plain words Luke can read cold; a bug says what happens and where. `#` is never reused. A row is
  deleted when it is fixed, built or declined; git keeps the history.

---

**HK-5 — Wiring is guide-visible and tested.**
The guide names each mode, matcher and timeout, and says what silently stops if one is renamed.
Tests feed the hook fake event JSON on stdin and assert the verdict for each mode (TEST-6),
including the fail-open path.

