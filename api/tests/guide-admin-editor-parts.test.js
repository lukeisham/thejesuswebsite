// Guide test for setup/ARCHITECTURE/admin-editor-parts.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when a copy in the admin drifts from the file it mirrors. Each check is a pure
// function of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/admin-editor-parts.md";
const ADMIN_UTILS = "admin/assets/js/admin-editor-utils.js";
const PUBLIC_ESCAPE = "frontend/assets/js/utils/escape-html.js";
const JOURNAL_VALIDATION = "api/lib/journal-field-validation.js";

// Row 3: each editor, and whether it fills the slug from the title.
const SLUG_EDITORS = {
  "admin/essays/new.html": true,
  "admin/essays/edit-[id].html": false,
  "admin/debate/new.html": true,
  "admin/debate/edit-[id].html": true,
  "admin/historiography/new.html": true,
  "admin/historiography/edit-[id].html": true,
  "admin/blog/new.html": true,
  "admin/blog/edit-[id].html": true,
  "admin/wikipedia/index.html": true,
};

// The one slug rule under admin/ (SR-4): Admin.slugify in admin.js. Any other file
// with the same character class is a second copy.
const SLUG_OWNER = "admin/assets/js/admin.js";
const SLUG_RULE = /\[\^a-z0-9\\s-\]/;

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** The entity map of an `ESCAPE_MAP = { … }` literal, as a plain object. */
function escapeMap(text) {
  const m = /ESCAPE_MAP = (\{[\s\S]*?\});/.exec(text);
  return m ? Function(`return ${m[1]};`)() : null;
}

/** The slug regex source of a `SLUG_PATTERN = /…/;` line. */
function slugSource(text) {
  const m = /SLUG_PATTERN = \/(.*)\/;/.exec(text);
  return m ? m[1] : null;
}

/** Row 1: the admin escapes exactly as the public helper does. */
function rowOneHolds(adminText, publicText) {
  const a = escapeMap(adminText);
  const p = escapeMap(publicText);
  return a !== null && p !== null && JSON.stringify(a) === JSON.stringify(p);
}

/** Row 2: the admin slug check equals the API's slug check. */
function rowTwoHolds(adminText, apiText) {
  const a = slugSource(adminText);
  const b = slugSource(apiText);
  return a !== null && b !== null && a === b;
}

/** Row 3: the page uses the shared auto-slug (if it has one) and no copy of it. */
function rowThreeHolds(pageText, autoSlugs) {
  const copies = /\[\^a-z0-9|slugAuto|SLUG_PATTERN|a-z0-9\]\+/.test(pageText);
  const shared = pageText.includes("AdminEditorUtils.wireAutoSlug(");
  return !copies && shared === autoSlugs;
}

describe(`${GUIDE} cross-module behaviour: the admin copies match the shared rules`, () => {
  test("row 1: AdminEditorUtils.esc escapes as escapeHTML does", () => {
    assert.ok(
      rowOneHolds(read(ADMIN_UTILS), read(PUBLIC_ESCAPE)),
      `${GUIDE} row 1: ESCAPE_MAP in ${ADMIN_UTILS} differs from ${PUBLIC_ESCAPE}.`,
    );
  });

  test("row 2: AdminEditorUtils.SLUG_PATTERN equals the API slug pattern", () => {
    assert.ok(
      rowTwoHolds(read(ADMIN_UTILS), read(JOURNAL_VALIDATION)),
      `${GUIDE} row 2: SLUG_PATTERN in ${ADMIN_UTILS} differs from ${JOURNAL_VALIDATION}. The form and the API would disagree on a slug.`,
    );
  });

  test("row 3: no record editor builds or checks a slug itself", () => {
    for (const [page, autoSlugs] of Object.entries(SLUG_EDITORS)) {
      assert.ok(
        rowThreeHolds(read(page), autoSlugs),
        `${GUIDE} row 3: ${page} must use AdminEditorUtils for its slug.`,
      );
    }
  });
});

/** Row 3: the page holds no copy of the slug-building code. */
const SLUG_BUILDER = /\[\^a-z0-9/;

function adminPages() {
  return fs
    .readdirSync(path.join(REPO, "admin"), { recursive: true })
    .filter((f) => f.endsWith(".html"))
    .map((f) => `admin/${f}`);
}

describe(`${GUIDE} cross-module behaviour: one slug builder`, () => {
  test("row 3: no admin page copies the slug-building code", () => {
    const pages = adminPages();
    assert.ok(pages.length > 20, "The scan found too few admin pages.");
    assert.deepEqual(
      pages.filter((p) => SLUG_BUILDER.test(read(p))),
      [],
      `${GUIDE} row 3: use AdminEditorUtils.wireAutoSlug.`,
    );
    assert.ok(SLUG_BUILDER.test('t.replace(/[^a-z0-9]/g, "")'), "The check accepted a copied slug builder.");
  });
});

/** Row 3: the files under admin/ that hold the slug rule, as a list of paths. */
function slugRuleOwners(files) {
  return files.filter(([, text]) => SLUG_RULE.test(text)).map(([file]) => file);
}

describe(`${GUIDE} cross-module behaviour: one slug function under admin/`, () => {
  test("row 3: only Admin.slugify in admin.js holds the slug rule", () => {
    const files = [];
    const walk = (rel) => {
      for (const name of fs.readdirSync(path.join(REPO, rel))) {
        const child = `${rel}/${name}`;
        if (fs.statSync(path.join(REPO, child)).isDirectory()) walk(child);
        else if (/\.(js|html)$/.test(name)) files.push([child, read(child)]);
      }
    };
    walk("admin");
    assert.ok(files.length > 20, "The scan found too few admin files.");
    assert.deepEqual(
      slugRuleOwners(files),
      [SLUG_OWNER],
      `${GUIDE} row 3: the slug rule must live only in ${SLUG_OWNER} (Admin.slugify). Call it from the page instead.`,
    );
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 3: a second slug function under admin/ is found", () => {
    const copy = "function slugify(title) { return title.replace(/[^a-z0-9\\s-]/g, \"\"); }";
    const files = [
      [SLUG_OWNER, read(SLUG_OWNER)],
      ["admin/assets/js/admin-editor-utils.js", copy],
    ];
    assert.deepEqual(slugRuleOwners(files), [SLUG_OWNER, "admin/assets/js/admin-editor-utils.js"]);
    assert.notDeepEqual(slugRuleOwners(files), [SLUG_OWNER], "The check missed a second slug function.");
  });

  test("row 1: an admin map with one entity changed is rejected", () => {
    const adminText = read(ADMIN_UTILS);
    const broken = adminText.replace('"&": "&amp;"', '"&": "&"');
    assert.ok(rowOneHolds(adminText, read(PUBLIC_ESCAPE)));
    assert.ok(!rowOneHolds(broken, read(PUBLIC_ESCAPE)), "The check accepted a changed entity.");
  });

  test("row 2: a looser admin slug pattern is rejected", () => {
    const adminText = read(ADMIN_UTILS);
    const broken = adminText.replace("SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;", "SLUG_PATTERN = /^[a-z0-9-]+$/;");
    assert.ok(rowTwoHolds(adminText, read(JOURNAL_VALIDATION)));
    assert.ok(!rowTwoHolds(broken, read(JOURNAL_VALIDATION)), "The check accepted a different slug pattern.");
  });

  test("row 3: a page with its own slug code is rejected", () => {
    const page = "admin/debate/new.html";
    const broken = read(page) + 'value.replace(/[^a-z0-9\\s-]/g, "")';
    assert.ok(rowThreeHolds(read(page), true));
    assert.ok(!rowThreeHolds(broken, true), "The check accepted a copied slug builder.");
  });
});

// ── Manuscripts (plan §2.9) ──────────────────────────────────────────────────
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

const MS_HELP = "admin/assets/js/admin-shortcode-help.js";
const manuscriptHelp = (text) =>
  /manuscript/i.test(text) &&
  (/Manuscripts page/i.test(text) || text.includes("manuscripts.html#manuscript-")) &&
  /entry/i.test(text) &&
  /renam|correct/i.test(text);

describe(`${GUIDE} row 4: manuscript shortcode help`, () => {
  test("the [id:N] help states the manuscript badge rule", () => {
    const text = readMs(MS_HELP);
    assert.ok(manuscriptHelp(text), msgMs("row 4", MS_HELP, text, "Manuscripts page"));
  });
  test("help with no entry rule is rejected", () => {
    assert.ok(!manuscriptHelp(readMs(MS_HELP).replace(/entry/gi, "place").replace(/renam\w*|correct\w*/gi, "change")));
  });
});
