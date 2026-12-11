---
type: reference
title: "Vibe Code Rules — Languages"
description: "Python, JavaScript, Rust, HTML, CSS and SVG rules. One of five parts of the house coding standard; vibe-coding-rules.md is the index."
---

# Vibe Code Rules — Languages

Index: `vibe-coding-rules.md`.

## Contents

- [Python Rules](#python-rules)
- [JavaScript Rules](#javascript-rules)
- [Rust Rules](#rust-rules)
- [HTML Rules](#html-rules)
- [CSS Rules](#css-rules)
- [SVG Rules](#svg-rules)


## Python Rules

Python is for local scripts, build tooling, skill wrappers, and the localhost app servers —
never for anything exposed beyond localhost.

**PY-4 — Modern type hints.**
Annotate every parameter and return with `list[str]`, `dict[str, int]`, `str | None` — never
`typing.List` or `Optional`. No `from __future__ import annotations` in new files (PY-10).

**PY-5 — Paths anchored to the file.**
`pathlib` only. Anchor project paths to `Path(__file__).resolve().parents[n]`, never the
working directory — cron wrappers and double-click `.command` launchers start in unpredictable
directories.

**PY-6 — Fail loudly, but only where it can fail.**
Catch the specific exception you expect, raise with context, and exit non-zero so callers and
cron wrappers see the failure. Never a bare `except:` or a silent `except Exception:`. No `try`
around code that cannot fail in a way you would handle differently; let an unexpected error
rise to the one top-level handler (`main()` or API-6's handler).

- ✅ `except FileNotFoundError: sys.exit(f"no store at {path}")`
- ❌ `try: total = a + b` / `except Exception: total = 0`

**PY-8 — `sqlite3` read-only by default.**
A script that only reads opens read-only: `sqlite3.connect("file:...?mode=ro", uri=True)`.

**PY-9 — Stream, don't load everything.**
Iterate the cursor or file handle; no `.fetchall()` or `.read()` on anything unbounded — the
Bible and lexicon data are large enough for this to matter. Bulk writes go in one transaction
with `executemany`.

**PY-10 — Target the installed Python, 3.14.**
Use what 3.14 gives you: `match`, `@dataclass(frozen=True, slots=True)`, `tomllib`,
`itertools.batched`, `Path.walk`. No compatibility shims for older versions. No formatter or
linter config in the repo (SR-2).

**PY-12 — Reads by default; writes only through a granted gate.**
A localhost app or tool reads only, unless Luke has granted it a write in a
`permission` ADR in its `docs/adr/`. The grant names the exact paths it may write. A granted write must:

1. go through one write module (for example `writes.py`), never scattered across handlers;
2. touch only the granted paths, checked in code before the write;
3. pass API-5's request gate;
4. have TEST-7's two tests.

Any write into `Memory/Long-Term/` beyond a granted path is a Long-Term mutation, which is
`!Checkpoint` territory, not a code change made in passing.

**PY-13 — Every outside call has a timeout.**
`subprocess.run`, `urlopen` and socket calls pass `timeout=`, and the caller handles the expiry
(PY-6). A call with no timeout can hang a cron job while it holds its lock (SH-2).

---

## JavaScript Rules

Browser JavaScript targets current Safari and Chrome; tests and tools target the installed
Node (26).

**JS-2 — Never fail silently.**
A guard against a "shouldn't happen" state must `console.warn` with enough context to locate
the call site. Only genuinely optional absences may return quietly.

**JS-3 — Modern and plain.**
- ES modules only: `import` / `export`, loaded with `<script type="module">`. Nothing is put on
  `window`, and there are no IIFE wrappers in new files.
- `const` by default, `let` when the value changes, never `var`.
- Plain functions and object literals. A `class` only when it holds both state and behaviour
  that change together.
- Current features are welcome: `?.`, `??`, `structuredClone`, `Array.prototype.at`,
  `Object.groupBy`, `AbortController`, top-level `await`.

**JS-4 — Types on exports.**
Every exported function carries JSDoc `@param {Type}` and `@returns {Type}`, so a later agent
calls it correctly without reading the body.

**JS-5 — All `fetch()` calls live in one `api.js`.**
`async`/`await` with `try`/`catch`. Show a loading state before a fetch and an error state on
failure.

**JS-6 — Text reaches the page safely.**
In this order of preference:

1. `textContent`, or `document.createElement` / `createElementNS` with properties set.
2. `innerHTML` with a static literal string that holds no data.
3. `innerHTML` with data only through `escapeHtml()` from `escape-html.js`. The canonical file
   is `System/Tools/web-shared/escape-html.js`. Each app serves only its own folder, so the app
   copies that file verbatim; its test fails if any copy drifts. Never write a local `esc()`.

Store text from `Memory/` is Luke-authored but still untrusted input to a renderer.
`escapeHtml` is safe for text and quoted attributes only — never for a URL, inline script or
style. Use event delegation for dynamic elements.

**JS-7 — No build step, no framework, no bundler.**
Vanilla ES modules served directly. A framework is a dependency decision requiring sign-off
(SR-2), not a default.

---

## Rust Rules

No Rust code exists yet. These bind from the first crate. Rust targets the installed stable
toolchain and edition 2024; no nightly feature is used.

**RS-1 — `std` only; the lock file is committed.**
SR-2's baseline in Rust is `std`. Every crate under `[dependencies]`, `[dev-dependencies]` or
`[build-dependencies]` needs Luke's sign-off first, including the ones an agent adds by reflex:
`serde`, `anyhow`, `thiserror`, `clap`, `tokio`, `regex`. Commit `Cargo.lock`, so both Macs build
the same code.

**RS-2 — Build output stays out of Dropbox.**
A `target/` folder holds gigabytes of files that Dropbox would sync to the other Mac. Every `cargo`
command runs with `CARGO_TARGET_DIR` set to `~/Library/Caches/Lukeatron/cargo/<Name>/`, and the
launcher exports it (SH-1). A `target/` folder inside `_Lukeatron/` is a defect: delete it and
rebuild. Each Mac builds its own binary; no binary is committed.

**RS-3 — The lints table is in every `Cargo.toml`.**
Each rule below that a lint can check is checked by this table. `cargo clippy --all-targets -- -D
warnings` and `cargo fmt --check` pass before a change is reported (AG-2). No `clippy.toml` or
`rustfmt.toml` enters the repo.

```toml
[lints.rust]
unsafe_code = "forbid"

[lints.clippy]
unwrap_used = "deny"
expect_used = "deny"
indexing_slicing = "deny"
string_slice = "deny"
todo = "deny"
unimplemented = "deny"
dbg_macro = "deny"
cast_possible_truncation = "deny"
cast_sign_loss = "deny"
cast_possible_wrap = "deny"
let_underscore_must_use = "deny"
allow_attributes_without_reason = "deny"
```

Never add `#[allow(…)]` to make a lint pass; fix the code (AG-4). Where a lint is truly wrong for
one item, put `#[expect(<lint>, reason = "…")]` on that item only, with the *why* as its reason
(CORE-2). A file in `tests/` may open with `#![allow(clippy::unwrap_used, clippy::expect_used,
clippy::indexing_slicing, reason = "a test panic is the failure report")]`.

**RS-4 — No panic outside tests.**
A panic in a localhost server kills every open page. Return `Result` and pass errors up with `?`
to `main` (RS-8). Reach into a slice or map with `.get()`. Cut a `str` with `.get(a..b)` or at
offsets from `char_indices`: a byte slice panics inside a multi-byte character, and the Greek and
Hebrew stores are full of them.

**RS-5 — Numbers convert through `From` and `TryFrom`, never `as`.**
`as` truncates and changes sign silently. Arithmetic on a value read from a file, a request or an
argument uses `checked_*` or `saturating_*`: an overflow panics in a debug build but wraps silently
in a release build, so the tests pass and the binary is wrong.

**RS-6 — Fix the ownership; never clone past the borrow checker.**
When a borrow is rejected, change the structure: borrow for a shorter scope, pass a reference, or
move the value. Never add `.clone()`, `Rc<RefCell<…>>`, `Arc<Mutex<…>>` or a `'static` bound only
to make an error go away. Each of these is allowed where the design needs shared or owned data,
and a comment then says why (CORE-2).

**RS-7 — Synchronous by default.**
No `async fn` and no runtime: `std::thread` and blocking I/O carry a localhost load. If Luke signs
off a runtime (RS-1), an `async fn` never calls `std::fs`, `std::thread::sleep` or any other
blocking call, and never holds a `std::sync` lock guard across an `.await`.

**RS-8 — `main.rs` is thin; the library holds the code.**
A file in `tests/` cannot import from a binary crate, so all logic lives in `src/lib.rs` and its
modules. `main` reads the arguments, calls one library function and returns `ExitCode`. Never call
`std::process::exit` below `main`: it skips destructors and leaves a temp file or lock behind
(SR-15, SH-2). Each crate has one error enum that implements `std::error::Error`; no `pub`
function returns `Box<dyn Error>` or a `String` error.

**RS-9 — Private by default.**
MOD-3 in Rust: an item is `pub` only when it is in the module's `interface` (MOD-6). Sharing
inside the crate uses `pub(crate)`. `lib.rs` re-exports exactly the interface, so the compiler
enforces MOD-2. A `///` doc comment goes on `pub` items only (CORE-1).

**RS-10 — Tests run on `cargo test`, in `tests/`.**
TEST-1 and TEST-3 in Rust: the built-in `#[test]` harness, no test or mocking crate, and one file
`tests/<module>.rs` that uses the module's interface only. A `#[cfg(test)]` module inside a source
file is for a private function the interface cannot reach, and for nothing else. The guide test
stays `tests/test_guide.py` (TEST-10) and reads each boundary value from the one source line that
defines it.

**RS-11 — The root is passed in, never baked in.**
`env!("CARGO_MANIFEST_DIR")` compiles this Mac's home folder into the binary, and the binary sits
outside the tree (RS-2), so `current_exe` does not find the root either. The launcher passes the
Lukeatron root as an argument (SH-1). Never rely on the working directory.

**RS-12 — House rules that `std` does not do for you.**
- **SR-15:** write to a temp file in the same folder, then `std::fs::rename` over the target.
- **PY-13:** `std::process::Command` has no timeout. `spawn` the child, poll `try_wait` against a
  deadline, then `kill` and `wait`. A socket uses `TcpStream::connect_timeout`, `set_read_timeout`
  and `set_write_timeout`; the defaults block for ever.

---

## HTML Rules

HTML built by Python or JavaScript for an app's pages.

**HTML-6 — Escape everything interpolated.**
Markdown, titles, and store text rendered into a page are escaped before insertion. In
Python, HTML built as strings uses `html.escape(value, quote=True)`. In JavaScript, follow
JS-6.

---

## CSS Rules

Visual values and design choices come from `System/Docs/Style/Lukeatron/_index.md`; these rules
govern how the CSS is
written.

**CSS-1 — One file, one component.**
Split a file when it starts to style a second component, not at a line count. `tokens.css` is
exempt: it holds every token, however long.

**CSS-2 — Every value is a token.**
Every colour, space, size, font and duration is a custom property defined in the app's one
`tokens.css`, including its dark-mode and print blocks. Component files reference `var(--…)`
only. A part or widget that renders defines no tokens of its own; it uses its caller's or host's.

**CSS-3 — Mobile rules inside the component file.**
`@media (max-width)` rules live in the same file as the component, using breakpoints from
`tokens.css`. No separate mobile files.

**CSS-5 — Low specificity; modern CSS welcome.**
Prefer single classes. Avoid IDs. Never `!important`. Native nesting is allowed one level deep
for states and pseudo-elements (`&:hover`, `&::before`, `&[aria-expanded="true"]`), never for
descendant chains. Use current CSS instead of JavaScript or extra markup where it does the job:
`:has()`, container queries, `color-mix()`, logical properties, `clamp()`.

---

## SVG Rules

SVG in app interfaces. Drawn illustrations follow `!SvgImage`.

**SVG-6 — Icons take the text colour.**
An interface icon uses `fill="currentColor"` or `stroke="currentColor"`, so it follows dark
mode; any other colour comes from a token by class, never inline. A decorative icon carries
`aria-hidden="true"`. An icon that is the only label of a control carries a `<title>`, or the
control carries `aria-label`.

