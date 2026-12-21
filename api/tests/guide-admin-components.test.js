// Guide test for setup/ARCHITECTURE/admin-components.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when an admin page calls showToast without loading the toast bridge, when
// the admin toast styles miss a class of the public toast script, or when the
// stacked card class is not in a sheet that every admin page gets. Each check is
// a pure function of file text, so a test can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/admin-components.md";
const BRIDGE_FILE = "admin/assets/js/admin-toasts.js";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Every .html file below `relDir`, outside test folders, as repo-relative paths. */
function htmlFilesUnder(relDir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tests" || entry.name === "node_modules") continue;
      out.push(...htmlFilesUnder(rel));
    } else if (entry.name.endsWith(".html")) {
      out.push(rel);
    }
  }
  return out;
}

/** The scripts that a page loads, as repo-relative paths. Only same-app `/admin/` and relative paths count. */
function loadedScripts(page, html) {
  return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((src) => !/^https?:/.test(src))
    .map((src) => (src.startsWith("/admin/") ? src.slice(1) : path.posix.join(path.posix.dirname(page), src)))
    .map((f) => path.posix.normalize(f));
}

/** Row 1: a page that calls showToast, itself or in a script it loads, also loads the toast bridge. */
function missingBridge(page, html, readScript = read) {
  const scripts = loadedScripts(page, html).filter((f) => f.endsWith(".js"));
  const scriptTexts = scripts.filter((f) => fs.existsSync(path.join(REPO, f))).map((f) => readScript(f));
  const callsToast = [html, ...scriptTexts].some((t) => /\bshowToast\s*\(/.test(t));
  return callsToast && !scripts.includes(BRIDGE_FILE);
}

/** Row 1: a page that loads the bridge links the toast styles, which admin.css does not import. */
const missingStyles = (page, html) =>
  loadedScripts(page, html).includes(BRIDGE_FILE) && !/<link[^>]*\/admin-components\/toasts\.css"/.test(html);

describe(`${GUIDE} cross-module behaviour: admin pages load the toast bridge`, () => {
  const pages = htmlFilesUnder("admin");

  test("the scan finds the admin pages", () => {
    assert.ok(pages.length > 20, "Expected the admin pages.");
  });

  test("row 1: every admin page that calls showToast loads admin-toasts.js", () => {
    const offenders = pages.filter((page) => missingBridge(page, read(page)));
    assert.deepEqual(
      offenders,
      [],
      `${GUIDE} row 1: these pages call showToast without loading ${BRIDGE_FILE}.`,
    );
  });

  test("row 1: every admin page that loads the bridge links the toast styles", () => {
    const offenders = pages.filter((page) => missingStyles(page, read(page)));
    assert.deepEqual(offenders, [], `${GUIDE} row 1: these pages show an unstyled toast.`);
  });
});

const TOAST_SCRIPT = "frontend/assets/js/utils/toasts.js";
const TOAST_STYLES = "admin/assets/css/admin-components/toasts.css";

/** Row 2: the toast classes that the script names, with one `toast--` class for each variant. */
function toastClasses(script) {
  const named = [...script.matchAll(/['"` ](toast(?:-container|__[\w-]+|--[a-z]+)?)(?=['"` ])/g)].map((m) => m[1]);
  const variants = script.match(/const VARIANTS = \[([^\]]*)\]/)?.[1].match(/\w+/g) ?? [];
  return [...new Set([...named, ...variants.map((v) => `toast--${v}`)])];
}

const unstyled = (script, styles) => toastClasses(script).filter((c) => !new RegExp(`\\.${c}(?![\\w-])`).test(styles));

describe(`${GUIDE} row 2: the admin styles the public toast`, () => {
  test("each class of the toast script has a rule", () => {
    const found = toastClasses(read(TOAST_SCRIPT));
    assert.ok(["toast-container", "toast__copy", "toast--visible", "toast--error"].every((c) => found.includes(c)), `The class scan missed a class: ${found.join(", ")}.`);
    assert.deepEqual(unstyled(read(TOAST_SCRIPT), read(TOAST_STYLES)), [], `${GUIDE} row 2: ${TOAST_STYLES} has no rule for these classes.`);
  });

  test("a missing rule is reported", () => {
    const short = read(TOAST_STYLES).replace(".toast__copy {", ".gone {").replace(/\.toast--warning \{/, ".gone {");
    assert.deepEqual(unstyled(read(TOAST_SCRIPT), short).sort(), ["toast--warning", "toast__copy"]);
  });
});

const ADMIN_CSS = "admin/assets/css/admin.css";
const FORM_STYLES = "admin/assets/css/admin-components/forms.css";

/** Row 3: true when the entry sheet imports forms.css and forms.css defines the class. */
const stackedCardIsGlobal = (entry, forms) =>
  entry.includes('@import "./admin-components/forms.css"') && /^\.admin-form-card--stacked\s*\{/m.test(forms);

describe(`${GUIDE} row 3: every admin page gets the stacked card spacing`, () => {
  test("forms.css defines the class and admin.css imports it", () => {
    assert.ok(
      stackedCardIsGlobal(read(ADMIN_CSS), read(FORM_STYLES)),
      `${GUIDE} row 3: ${FORM_STYLES} must define .admin-form-card--stacked and ${ADMIN_CSS} must import it.`,
    );
  });

  test("a missing rule is reported", () => {
    const short = read(FORM_STYLES).replace(".admin-form-card--stacked {", ".gone {");
    assert.ok(!stackedCardIsGlobal(read(ADMIN_CSS), short));
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a page that calls showToast and does not load the bridge is found", () => {
    const broken = '<script src="assets/js/admin-http.js"></script><script>showToast("Saved");</script>';
    assert.ok(missingBridge("admin/x/index.html", broken, () => ""));
  });

  test("row 1: a page that loads the bridge is not found", () => {
    const fine = '<script src="../assets/js/admin-toasts.js"></script><script>showToast("Saved");</script>';
    assert.ok(!missingBridge("admin/x/index.html", fine, () => ""));
  });

  test("row 1: a page with the bridge and no toast styles is found", () => {
    assert.ok(missingStyles("admin/x/index.html", '<script src="../assets/js/admin-toasts.js"></script>'));
  });

  test("row 1: a page with no toast call is not found", () => {
    assert.ok(!missingBridge("admin/x/index.html", "<p>plain</p>", () => ""));
  });
});

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/admin-components.md";
  const FILES_PIC = {"page": "admin/pictures/index.html", "guide": "setup/ARCHITECTURE/admin-components.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.page.includes("admin-toasts.js") && t.page.includes("toasts.css") &&
    t.guide.includes("Pictures page loads the toast bridge"));
  describe(`${GUIDE_PIC} row 4: Pictures page toast bridge and stylesheet`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 4: Pictures page toast bridge and stylesheet.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 4: Pictures page toast bridge and stylesheet.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["page", "admin-toasts.js", "admin-toast.js"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 4: Pictures page toast bridge and stylesheet.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 4: Pictures page toast bridge and stylesheet.`);
      }
    });
  });
}
