// Guide test for setup/ARCHITECTURE/admin-shell.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when an admin page uses the Admin helper without loading admin.js, when the
// admin and public link checks allow different protocols, or when a page copies
// the sidebar markup or builds no sidebar. Each check is a pure
// function of file text, so the "each scan can fail" block can feed it a broken
// copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/admin-shell.md";
const SHELL_FILE = "admin/assets/js/admin.js";
const LAYOUT_FILE = "admin/assets/js/admin-layout.js";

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

/** The admin script that a page loads, as repo-relative paths. Only same-app `/admin/` and relative paths count. */
function loadedScripts(page, html) {
  return [...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((src) => !/^https?:/.test(src))
    .map((src) => (src.startsWith("/admin/") ? src.slice(1) : path.posix.join(path.posix.dirname(page), src)));
}

/** Row 1: a page that calls the Admin helper, itself or in a script it loads, also loads admin.js. */
function missingShell(page, html, readScript = read) {
  const scripts = loadedScripts(page, html).filter((f) => f.endsWith(".js"));
  const loadedOk = scripts.map((f) => path.posix.normalize(f));
  const scriptTexts = scripts.filter((f) => fs.existsSync(path.join(REPO, f))).map((f) => readScript(f));
  const usesHelper = [html, ...scriptTexts].some((t) => /\bAdmin\.[A-Za-z]/.test(t));
  return usesHelper && !loadedOk.includes(SHELL_FILE);
}

describe(`${GUIDE} cross-module behaviour: admin pages load the shell`, () => {
  const pages = htmlFilesUnder("admin");

  test("the scan finds the admin pages", () => {
    assert.ok(pages.length > 20, "Expected the admin pages.");
  });

  test("row 1: every admin page that calls Admin. loads admin.js", () => {
    const offenders = pages.filter((page) => missingShell(page, read(page)));
    assert.deepEqual(
      offenders,
      [],
      `${GUIDE} row 1: these pages use the Admin helper without loading ${SHELL_FILE}.`,
    );
  });
});

const protocols = (text) => [...new Set([...text.matchAll(/["'](\w+:)["']/g)].map((m) => m[1]))].sort().join();
const adminCheck = (text) => text.match(/Admin\.isHttpUrl = function[^{]*\{([\s\S]*?)\n\};/)?.[1] ?? "";
const linksAgree = (shell, helper) => protocols(helper) !== "" && protocols(adminCheck(shell)) === protocols(helper);
const PUBLIC_CHECK = "frontend/assets/js/utils/safe-url.js";

describe(`${GUIDE} row 2: link protocols`, () => {
  test("the admin check allows what the public helper allows", () => {
    assert.ok(linksAgree(read(SHELL_FILE), read(PUBLIC_CHECK)), `${GUIDE} row 2: ${SHELL_FILE} and ${PUBLIC_CHECK} allow different protocols.`);
  });

  test("an extra protocol is rejected", () => {
    const wider = read(SHELL_FILE).replace('protocol === "https:"', 'protocol === "https:" || protocol === "ftp:"');
    assert.ok(!linksAgree(wider, read(PUBLIC_CHECK)));
  });
});

const copiesSidebar = (html) => /class="admin-sidebar["\s]/.test(html);

const isShellPage = (html) => /class="admin-shell"/.test(html);
/** True when the page loads admin-layout.js and it, or a script it loads, asks for a sidebar. */
function buildsSidebar(page, html) {
  const scripts = loadedScripts(page, html).filter((f) => fs.existsSync(path.join(REPO, f)));
  const callers = [html, ...scripts.filter((f) => f !== LAYOUT_FILE).map(read)];
  return scripts.includes(LAYOUT_FILE) && callers.some((t) => t.includes("AdminLayout.injectSidebar("));
}

describe(`${GUIDE} row 3: one sidebar`, () => {
  test("no admin page holds sidebar markup", () => {
    const found = htmlFilesUnder("admin").filter((page) => copiesSidebar(read(page)));
    assert.deepEqual(found, [], `${GUIDE} row 3: call AdminLayout.injectSidebar.`);
  });

  test("every admin shell page builds its sidebar", () => {
    const shells = htmlFilesUnder("admin").filter((page) => isShellPage(read(page)));
    assert.ok(shells.length > 20, "Expected the admin shell pages.");
    assert.deepEqual(
      shells.filter((page) => !buildsSidebar(page, read(page))),
      [],
      `${GUIDE} row 3: these pages must load admin-layout.js and call AdminLayout.injectSidebar.`,
    );
  });

  test("a page with no sidebar call is found", () => {
    assert.ok(!buildsSidebar("admin/x/index.html", '<script src="../assets/js/admin-layout.js"></script>'));
  });

  test("a copied sidebar is found", () => {
    assert.ok(copiesSidebar('<nav class="admin-sidebar" aria-label="Admin navigation">'));
    assert.ok(!copiesSidebar('<div class="admin-shell"><main></main></div>'));
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a page that calls Admin. and does not load admin.js is found", () => {
    const broken = '<script src="assets/js/admin-http.js"></script><script>Admin.api.get("/x");</script>';
    assert.ok(missingShell("admin/x/index.html", broken, () => ""));
  });

  test("row 1: a page that loads admin.js is not found", () => {
    const fine = '<script src="../assets/js/admin.js"></script><script>Admin.api.get("/x");</script>';
    assert.ok(!missingShell("admin/x/index.html", fine, () => ""));
  });

  test("row 1: a page with no Admin call is not found", () => {
    assert.ok(!missingShell("admin/x/index.html", "<p>plain</p>", () => ""));
  });
});

// ── Manuscripts ──────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const manuscriptsNav = (layout, page) =>
  /key:\s*"manuscripts"[^}]*label:\s*"Manuscripts"[^}]*path:\s*"manuscripts\/index\.html"/.test(layout) &&
  page.length > 0 &&
  !/class="[^"]*admin-sidebar/.test(page);

describe(`${GUIDE} row 5: Manuscripts navigation`, () => {
  test("NAV_ITEMS holds Manuscripts and its page holds no sidebar markup", () => {
    const layout = readMs(LAYOUT_FILE);
    const page = readMs("admin/manuscripts/index.html");
    assert.ok(manuscriptsNav(layout, page), msgMs("row 5", LAYOUT_FILE, layout, "manuscripts/index.html"));
  });
  test("a missing nav entry or copied sidebar is rejected", () => {
    const layout = readMs(LAYOUT_FILE);
    const page = readMs("admin/manuscripts/index.html");
    assert.ok(!manuscriptsNav(layout.replaceAll("manuscripts/index.html", "manual-list.html"), page));
    assert.ok(!manuscriptsNav(layout, `${page}\n<nav class="admin-sidebar"></nav>`));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/admin-shell.md";
  const FILES_PIC = {"layout": "admin/assets/js/admin-layout.js", "shell": "admin/assets/js/admin.js", "guide": "setup/ARCHITECTURE/admin-shell.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.layout.includes('key: "pictures"') && t.layout.includes('path: "pictures/index.html"') &&
    !t.shell.includes("uploadImage") && t.guide.includes("no upload helper on `Admin`"));
  describe(`${GUIDE_PIC} row 6: Pictures nav entry and no Admin.uploadImage`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 6: Pictures nav entry and no Admin.uploadImage.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 6: Pictures nav entry and no Admin.uploadImage.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["layout", "key: \"pictures\"", "key: \"media\""]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 6: Pictures nav entry and no Admin.uploadImage.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 6: Pictures nav entry and no Admin.uploadImage.`);
      }
    });
  });
}

{
  const readRow9 = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
  const PROPERTY = "--admin-form-messages-height";
  const CSS_FILE = "admin/assets/css/admin-components/rich-text-editor.css";
  const holds = (layout, css) =>
    layout.includes(`setProperty("${PROPERTY}"`) && css.includes(`var(${PROPERTY}`);
  describe(`${GUIDE} row 9: the editor toolbar sticks below the save messages`, () => {
    test("the layout sets the height and the toolbar reads it", () => {
      assert.ok(holds(readRow9(LAYOUT_FILE), readRow9(CSS_FILE)),
        `${CSS_FILE}:1 or ${LAYOUT_FILE}:1 lost ${PROPERTY}. Rule: ${GUIDE}, row 9.`);
    });
    test("a broken copy is rejected", () => {
      assert.ok(!holds(readRow9(LAYOUT_FILE), readRow9(CSS_FILE).replaceAll(PROPERTY, "--other")),
        `The check accepted a broken ${CSS_FILE}. Rule: ${GUIDE}, row 9.`);
    });
  });
}
