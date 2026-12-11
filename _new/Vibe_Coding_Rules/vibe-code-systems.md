---
type: reference
title: "Vibe Code Rules — Systems"
description: "API, SQL, migration, shell, hook, and config and index rules: the code that serves, stores, schedules and registers. One of five parts of the house coding standard; vibe-coding-rules.md is the index."
---

# Vibe Code Rules — Systems

Index: `vibe-coding-rules.md`.

## Contents

- [API Rules](#api-rules)
- [SQL Rules](#sql-rules)
- [Migration Rules](#migration-rules)
- [Shell Rules](#shell-rules)
- [Hook Rules](#hook-rules)
- [Config and Index Rules](#config-and-index-rules)


## API Rules

Lukeatron serves no public API. Its localhost app servers follow these rules.

**API-1 — Routes are a thin layer.**
A handler parses input, calls a data function, shapes the response. No SQL and no business
logic in the routing layer.

**API-2 — One route file per resource.**
Never bolt an endpoint for one resource onto another's file (SR-1).

**API-3 — Errors come from a registry.**
Every failure response goes through the shared `send_error()` with a code from the one
error-code registry. A new failure mode earns a new registry entry.

**API-5 — Write routes are gated.**
A write route exists only under a PY-12 grant. Every write verb, and any read exposing private
content, passes the request gate: the `Host` header must be this server's own
`127.0.0.1:<port>` or `localhost:<port>` (defeats DNS rebinding), and any `Origin` must match
it (stops another site posting). Reuse the app family's existing gate function rather than
writing a new one (SR-4). Not done until TEST-7's two tests exist.

**API-6 — Catch, log, respond.**
Every handler wraps its work in one `try`. Log the cause with method and path, then send a
registry error. No raw exception or stack trace reaches the client.

**API-8 — Bounded responses.**
List endpoints return named columns with a limit, never an unbounded dump (SR-3). Paginate
anything that grows without bound.

---

## SQL Rules

Two SQLite files exist (`Grammar/Grammar_lexicon.db`, `Medical/Medical
Database/Medicaldatabase.db`).

**SQL-4 — Identifiers from whitelists only.**
Table, column and index names come from hardcoded constants. A dict-built insert or update
filters its keys through a whitelist before they become `:column` parameters, so stray fields
cannot reach the database.

**SQL-5 — Full-text queries: sanitise the search string.**
Never pass raw input to `MATCH ?`. Tokenise and quote first, so FTS operators (`AND`, `OR`,
`NOT`, `*`) cannot throw or silently change the query.

**SQL-6 — `UPDATE` triggers need a `WHEN` guard.**
Every `AFTER UPDATE` trigger needs a `WHEN` clause, or its own write re-fires it.
`WHEN NEW.updated_at = OLD.updated_at` fires only when the caller did not set a timestamp.

**SQL-7 — FTS triggers: `WHEN` guard and index sync.**
FTS sync triggers list the exact content columns in their `WHEN` clause so unrelated updates do
not reindex. Remove stale rows with the `'delete'` directive rather than leaving orphans.

**SQL-8 — `PRAGMA foreign_keys = ON` on every connection.**
SQLite disables it by default.

**SQL-10 — Every filter and join has an index.**
Columns used in `WHERE`, `JOIN`, or `ORDER BY` are indexed. Confirm a hot query with
`EXPLAIN QUERY PLAN`.

**SQL-11 — Keep the default journal mode.**
A `.db` lives in Dropbox, which syncs the `-wal` and `-shm` files of WAL mode out of step with the
database. Never set `PRAGMA journal_mode = WAL`.

---

## Migration Rules

No migration runner exists. These bind from the first migration file.

**MIG-2 — Applied migrations are immutable.**
Never edit a migration once it has been applied anywhere. Fix a bad migration with a new one.

**MIG-3 — Idempotent.**
`IF EXISTS` / `IF NOT EXISTS` on every drop and create. Running a migration twice must not
error.

**MIG-4 — `schema.sql` updated in the same commit.**
The canonical schema file builds fresh databases. A structural change that skips it leaves new
and migrated databases out of sync.

**MIG-5 — Header comment: what it changes and how to run it.**
The reason is stated as a *why* (CORE-2), never as history.

**MIG-6 — Verify before you drop.**
Check the schema for what actually exists before dropping a table, trigger, or column.

**MIG-7 — Destructive changes need Luke's confirmation.**
`DROP TABLE`, `DROP COLUMN`, and bulk `DELETE`/`UPDATE` reach real content. Confirm with Luke
first; this fails closed.

---

## Shell Rules

Shell is for thin wrappers only: cron jobs and `.command` launchers.

**SH-1 — Anchored, zsh, one job.**
Start `#!/bin/zsh`. Derive the Lukeatron root from the script's own path (`${0:A:h:h:h:h}`); never
hardcode a home folder and never rely on the working directory, because the two Macs differ and cron
starts anywhere. Export a fixed `PATH`. The header comment says what the script runs, when, and why
it takes a lock.

**SH-2 — One run at a time.**
A job that can outlast its interval takes a lock file and removes it with `trap … EXIT`. A second
run logs `SKIPPED` and exits 0.

**SH-3 — Every run leaves a trail.**
Append a `START` and an `END` line with `date` to the job's log under `System/Tools/cron/out/`, and
send the command's stdout and stderr to the same log. A silent job is invisible when it dies. A job
that detects a fault also records it with `logs.py issue system "<text>" --severity X`.

**SH-4 — Quote, and hold no logic.**
Quote every expansion (`"$VAR"`). A wrapper starts one thing, a Python tool or one `claude -p`
prompt, and passes it exact arguments; branching, parsing and loops belong in the tool, where they
are tested (TEST-2).

**SH-5 — Registered and checked.**
A cron script has a row in `System/Tools/cron/schedule.json` naming the Mac that runs it, and
`schedule.py check` must pass. A launcher is listed where its host App lists it.

**SH-6 — A harness script has no schedule, lock or log.**
A script the harness calls on every event, such as `.claude/statusline-command.sh`, reads its input
once from stdin, prints one result and exits; it takes no lock and writes no log (SH-2, SH-3 stand
down). It still obeys SH-1 and SH-4, runs in milliseconds (HK-4), prints nothing on a fault rather
than an error, and is named in the `GUIDE.md` or docstring of the Tool that owns
`.claude/settings.json`.

**SH-7 — A setup script is safe to run twice.**
An `ensure-*` or `install-*` script checks what exists before it changes anything, so a second run
changes nothing (a doubled cron or launchd entry runs a job twice). It prints each change it makes
outside `_Lukeatron/` and makes none that Luke has not approved (SR-12 step 4).

---

## Hook Rules

A hook is a script the Claude Code harness runs on an event (`mark` after a tool call, `stop` at the
end of a turn). It is a Tool and the checker of its own wiring in `.claude/settings.json`.

**HK-1 — Fail open.**
A fault in a hook never blocks the session: catch it, record it with `logs.py issue system "<hook>
<text>"`, and exit 0. A hook holds work only by returning its explicit verdict, never by crashing.

**HK-2 — Hold once.**
A hold fires once per distinct finding, keyed in the hook's per-session state file, and never when
the harness sets `stop_hook_active`. A hook that holds the same turn twice traps the session.

**HK-3 — Notes and verdicts only.**
A hook reads, notes and reports. It never edits content. The only writes it may make are its own
state file and the generated index it owns (CFG-4). Its guide names every path it writes.

**HK-4 — Fast and bounded.**
Read stdin once. Every registered hook carries a `timeout` in `settings.json`, and the hook finishes
well inside it. State files older than 7 days are pruned on each run.

---

## Config and Index Rules

This covers registers and catalogs: `schedule.json`, `ports.json`, `System/Skillbank/_registry/*.yaml`,
the Long-Term store `_index.yaml` files, Home `catalog.json`, `.claude/settings.json`.

**CFG-1 — One register per thing, readable by hand.**
JSON or YAML, one entry per item, opening with a line (`about:` or a header comment) that says how
to add an entry and which checker to run afterwards.

**CFG-2 — Entries only.**
A register holds current entries, not history, dates of change or commentary. The decision behind a
change goes to an ADR in `System/Docs/adr/` (CORE-4). Only a field a checker reads, such as
`last_updated`, carries a date.

**CFG-3 — Every register has a checker.**
A Tool check fails on an entry whose target is missing and on a real item that has no entry, and has
a test. A register with no checker is listed as `none yet` in the Wiring table of
`SystemTaxonomy.md`, and its issue goes in the checker Tool's `issues.md`.

**CFG-4 — Generated or hand-written, never both.**
A generated index (a store's `_index.yaml`, written by `memory_index.py sync`) is never edited by
hand. A hand-written register is never rewritten by a tool except through its own documented add
command (`ports.py next`).

**CFG-5 — Paths are relative to `_Lukeatron/`.**
No absolute path, no home folder, no machine name except where the register's job is to name a
machine (`schedule.json` `runs_on`). The same register must read correctly on both Macs.

**CFG-6 — A workflow is a register that acts.**
A file in `.github/workflows/` starts with a comment saying what it publishes, to where, and which
secret it needs and what that secret may do (SR-5): a fine-grained token on one repository, nothing
wider. It triggers only on the paths it publishes and sets `concurrency` so two runs never overlap.
Changing a workflow is a High-impact edit that needs `!Checkpoint`, because it writes outside
`_Lukeatron/`. The guide of the app it publishes names it in Cross-app behaviour.

**CFG-7 — Built output is generated, never edited.**
A `build/` folder, a bundle or an assembled page is written only by the script that builds it, which
the app's `GUIDE.md` names. Change the source and rebuild; never edit the output by hand. A
generated file starts with a line saying what produced it, and comment-lint and `test_guide` skip
it.

**CFG-8 — Caches and temp files are ignored.**
Anything a script can regenerate (caches, temp files, local state) is listed in `.gitignore` before
the script first writes it, the same rule as SR-5 for secrets.

**CFG-9 — A settings change is High-impact and narrow.**
An edit to `permissions` or `hooks` in `.claude/settings.json` or `settings.local.json` needs
`!Checkpoint`, because it changes what the harness runs unasked. An allow entry names one command;
it never allows a shell or interpreter with a wildcard.

