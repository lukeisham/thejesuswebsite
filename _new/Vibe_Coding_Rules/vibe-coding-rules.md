---
type: reference
title: "Vibe Coding Rules"
description: "Index of the house coding standard for all code written in or for Lukeatron. Names the file for each rule ID; holds the checklist read before every change. Only rules a capable model would not follow unprompted."
---

# Vibe Coding Rules

The house standard for **code**. Distinct from `skill-writing-rules.md` beside it, which governs `SKILL.md` files. `Archive/` is retired code: these rules do not apply to it, and it is not a pattern to copy from.

This standard holds only what a capable model would not do unprompted: Lukeatron's own facts, and checks against known agent habits. Rule IDs are stable and never reused. An ID cited elsewhere but absent from every file is resolved in *IDs Without a Rule Here* below.

## Contents — which file holds which rule

| File | Rule IDs | Open when |
| :-- | :-- | :-- |
| [vibe-code-core.md](vibe-code-core.md) | Scope, CORE-1, CORE-2, AG, MOD, SR, VEN, FMT | any code change: which rules apply, comments, agent conduct, modules, setup |
| [vibe-code-languages.md](vibe-code-languages.md) | PY, JS, RS, HTML, CSS, SVG | writing or editing a file in that language |
| [vibe-code-systems.md](vibe-code-systems.md) | API, SQL, MIG, SH, HK-1 to HK-4, CFG | a route, query, migration, shell script, hook or register |
| [vibe-guide-rules.md](vibe-guide-rules.md) | CORE-3 to CORE-6, APP-1, HK-5 | writing a guide, README, ADR or the four app files |
| [vibe-testing-rules.md](vibe-testing-rules.md) | TEST | writing, running or repairing a test or guide test |

---

## Checklist — read before every change

| # | Check | Rule |
| :-- | :--- | :--- |
| 1 | Code explains itself; comments hold only the *why*, for a future AI. `comment_lint.py` passes. | CORE-1, CORE-2 |
| 1a | Every file you change parses, its imports resolve, no bare or silent `except`, and each outside call has a timeout. `code_lint.py` passes on the changed files. | PY-6, PY-13, TEST-12 |
| 2 | No history, dates, names, decisions, permissions or spec IDs in a comment. | CORE-2 |
| 3 | Behaviour that crosses apps, projects, files or modules is in the app's `GUIDE.md` or the module's guide, and `test_guide` checks it. | CORE-3, TEST-10 |
| 4 | An important decision or a permission is logged, not commented. | CORE-4 |
| 5 | Change only what the task names; a defect you see is named and logged, not fixed, unless it is the one rung AG-6 takes in a file you edit. | AG-1 |
| 6 | Run it and show the output before you say it is done. | AG-2 |
| 7 | No option, flag, fallback or layer nobody asked for. | AG-3 |
| 8 | Python stdlib only; JS vanilla ES modules, no build step; Rust `std` only. | SR-2, JS-7, RS-1 |
| 9 | Interpolated text is escaped: `html.escape` in Python, `escapeHtml` in JS. | HTML-6, JS-6 |
| 10 | A write needs a grant, one write module, the request gate and gate tests. | PY-12, API-5 |
| 11 | Every visual value comes from `tokens.css`. | CSS-2 |
| 12 | Smoke tests for the code, plus the guide test; run both. | TEST-2, TEST-2a, TEST-10 |
| 13 | Each file you touch moves up one rung (easiest first) towards every rule here and its `GUIDE.md`; the rung is reported; a risky rung becomes a `bug` row. | AG-6 |
| 14 | The app, widget, tool or part carries the files its kind needs, and its README stays short. | APP-1 |
| 15 | No code reads, lists, imports or walks `Trash/`, `Archive/` or a `rollback/` folder. | SR-11 |
| 16 | A document opens with a purpose of the length CORE-5 sets, numbers its parts in sequence, and tables only three or more items that share fields; a guide puts its Contents right after Purpose. | CORE-5, CORE-6 |
| 17 | A shell script, hook or register meets its section: locked and logged, fail-open, one checker each. | SH-1 to SH-5, HK-1 to HK-5, CFG-1 to CFG-8 |
| 18 | Vendored code is recorded and never edited; a shared file format is versioned and read by one module; built output is never hand-edited. | VEN-1 to VEN-4, FMT-1 to FMT-4, CFG-7 |
| 19 | A file another process reads is replaced whole; every outside call has a timeout; no sealed or real record sits in code or a fixture. | SR-15, PY-13, SR-14 |
| 20 | A setup script is safe to run twice; code under `Memory/` is never run by System; a settings change goes through `!Checkpoint`. | SH-7, SR-17, CFG-9 |
| 21 | Each module has one job, a declared interface and hidden internals; `modules.json` lists them; existing code moves one rung towards modules per touch. | MOD-1 to MOD-7 |
| 22 | Rust builds outside Dropbox, carries the RS-3 lints table, and passes `cargo clippy` and `cargo fmt --check`. | RS-2, RS-3 |

---

## IDs Without a Rule Here

Older specs and app files cite these IDs. Each resolves as shown.

| ID | Resolves to |
| :--- | :--- |
| SR-7 | CORE-3 |
| SR-8, JS-1, CSS-6 | CORE-1, CORE-2 |
| PY-1 | SR-2 |
| SVG-5 | SVG-6, CSS-2 |
| SQL-1, SQL-2 | General practice: parameterised queries, values only via `?` or `:name`; see SQL-4 |
| PY-3, HTML-1, HTML-3 to HTML-5, SVG-1 to SVG-3, TEST-5, API-4, API-7 | General practice, assumed of any capable model |

Retired and cited nowhere, never reused: PY-2, PY-7, PY-11, SR-10, HTML-2, CSS-4, SVG-4, SQL-3,
SQL-9, MIG-1, MIG-8.
