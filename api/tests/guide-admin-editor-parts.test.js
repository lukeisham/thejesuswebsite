// Guide test for setup/ARCHITECTURE/admin-editor-parts.md ("Cross-module behaviour", rows 1 to 14).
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

// ── Rich-text editor (rows 4 to 9) ───────────────────────────────────────────
// Each check is a pure function of file texts, so the fail-proof block can
// feed it a broken copy and watch it refuse.

const crypto = require("crypto");

const EDITOR = "admin/assets/js/admin-rich-text-editor.js";
const VALIDATOR = "api/lib/rich-text-document.js";
const RENDERER = "frontend/assets/js/utils/rich-text.js";
const HELP = "admin/assets/js/admin-shortcode-help.js";
const INSERT_IMAGE = "admin/assets/js/admin-insert-image.js";
const VENDOR_JS = "admin/assets/vendor/prosemirror/prosemirror.js";
const VENDOR_CSS = "admin/assets/vendor/prosemirror/prosemirror.css";
const VENDOR_LICENSE = "admin/assets/vendor/prosemirror/LICENSE";
const DECISIONS = "setup/Decisions_log.md";
const EDITOR_PAGES = [
  "admin/essays/new.html", "admin/essays/edit-[id].html",
  "admin/debate/new.html", "admin/debate/edit-[id].html",
  "admin/historiography/new.html", "admin/historiography/edit-[id].html",
  "admin/blog/new.html", "admin/blog/edit-[id].html",
  "admin/evidence/new.html", "admin/evidence/edit-[id].html",
];

/** The quoted strings of a `NAME = [ … ];` or `NAME = new Set([ … ])` list. */
function listLiteral(text, name) {
  const m = new RegExp(`${name.replace(/\./g, "\\.")}\\s*=\\s*(?:new Set\\()?\\[([\\s\\S]*?)\\]`).exec(text);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : null;
}

const sorted = (list) => [...list].sort();
const sameSet = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

/** Rows 5 and 8: editor and validator hold the same block, inline and mark lists. */
function contractListsEqual(editorText, validatorText) {
  const pairs = [
    ["AdminRichTextEditor.BLOCK_TYPES", "BLOCK_TYPES"],
    ["AdminRichTextEditor.INLINE_TYPES", "INLINE_TYPES"],
    ["AdminRichTextEditor.MARK_TYPES", "MARK_TYPES"],
  ];
  return pairs.every(([a, b]) => {
    const left = listLiteral(editorText, a);
    const right = listLiteral(validatorText, b);
    return left !== null && right !== null && sameSet(left, right);
  });
}

/** Row 8: figure fields equal across the validator, the editor and the picker result. */
function figureFieldsEqual(validatorText, editorText, insertText) {
  const schema = listLiteral(validatorText, "FIGURE_FIELDS");
  // withAiUses() adds aiUses to the literal only when the figure has one.
  const attrs = /return withAiUses\(\{\s*pictureId:[\s\S]*?\n  \}, block\);/.exec(editorText);
  const editorFields = attrs
    ? [...[...attrs[0].matchAll(/^\s{4}(\w+):/gm)].map((x) => x[1]), "aiUses"]
    : null;
  const picker = /\["caption", "alt", "credit", "align", "size"\]/.test(insertText) &&
    insertText.includes("result.picture") &&
    editorText.includes("pictureId: reference.id");
  return schema !== null && editorFields !== null &&
    sameSet(schema, editorFields) && picker;
}

/** Row 4: help entries are gated by the feature they name. */
function helpGatedByFeature(helpText) {
  return helpText.includes("featureEnabled(features, entry.feature)") &&
    ["bold", "heading", "table", "picture", "pullQuote", "cite", "footnote"]
      .every((f) => helpText.includes(`feature: "${f}"`));
}

// Row 14: the editor pages of the five record types that take footnotes.
const FOOTNOTE_PAGES = ["essays", "debate", "historiography", "blog", "evidence"].flatMap((dir) =>
  [`admin/${dir}/new.html`, `admin/${dir}/edit-[id].html`]);

/** Row 14: the page loads the Footnotes card and mounts it on its body editor. */
function mountsFootnoteCard(pageText) {
  return pageText.includes("assets/js/admin-footnotes-panel.js") &&
    /AdminFootnotesPanel\.mountCard\([\s\S]{0,160}?editor: function \(\) \{ return bodyEditor; \}/.test(pageText);
}

/** Row 7: spellcheck and lang reach the editable surface in the wrapper. */
function spellcheckOnSurface(editorText) {
  return editorText.includes('spellcheck: "true"') &&
    editorText.includes('lang: "en-AU"');
}

/** Row 6: no CDN editor URL in an editor page or house editor script. */
function noCdnEditor(text) {
  return !/(?:src|href)\s*=\s*"https?:\/\/[^"]*(?:prosemirror|editor)/i.test(text) &&
    !/https?:\/\/[^\s"']*(?:cdn|unpkg|jsdelivr)[^\s"']*/i.test(text);
}

/** Row 6: editor assets present on an editor page, vendored CSS before house CSS. */
function editorAssetsInOrder(pageText) {
  const at = (needle) => pageText.indexOf(needle);
  const css = at("vendor/prosemirror/prosemirror.css");
  const houseCss = at("admin-components/rich-text-editor.css");
  const js = at("vendor/prosemirror/prosemirror.js");
  const table = at("admin-rich-text-table.js");
  const paste = at("admin-rich-text-paste.js");
  const wrapper = at("admin-rich-text-editor.js");
  return css !== -1 && houseCss > css && js !== -1 &&
    table > js && paste > table && wrapper > paste;
}

function walkFiles(rel, exts) {
  const out = [];
  for (const name of fs.readdirSync(path.join(REPO, rel))) {
    const child = `${rel}/${name}`;
    if (fs.statSync(path.join(REPO, child)).isDirectory()) {
      if (name !== "tests" && name !== "node_modules") out.push(...walkFiles(child, exts));
    } else if (exts.some((e) => name.endsWith(e))) out.push(child);
  }
  return out;
}

describe(`${GUIDE} rows 4 to 9: rich-text editor contract`, () => {
  test("row 5: block, inline and mark lists equal across editor and validator", () => {
    assert.ok(
      contractListsEqual(read(EDITOR), read(VALIDATOR)),
      `${GUIDE} row 5: ${EDITOR} lists differ from ${VALIDATOR}.`,
    );
  });

  test("row 8: figure fields equal across schema, editor and picker result", () => {
    assert.ok(
      figureFieldsEqual(read(VALIDATOR), read(EDITOR), read(INSERT_IMAGE)),
      `${GUIDE} row 8: figure fields differ between ${VALIDATOR}, ${EDITOR} and ${INSERT_IMAGE}.`,
    );
  });

  test("row 6: the wrapper turns on no input rule", () => {
    const usesInputRules = (text) => /vendor\.(?:inputRules|\w+InputRule)\b/.test(text);
    assert.ok(!usesInputRules(read(EDITOR)), `${GUIDE} row 6: ${EDITOR} turns on an input rule.`);
    assert.ok(usesInputRules("vendor.wrappingInputRule(/x/, type)"), "The scan cannot fail.");
  });

  test("row 4: editor help names only enabled features", () => {
    assert.ok(helpGatedByFeature(read(HELP)), `${GUIDE} row 4: ${HELP} help is not feature-gated.`);
  });

  test("row 7: spellcheck and lang are set on the editable surface", () => {
    assert.ok(
      spellcheckOnSurface(read(EDITOR)),
      `${GUIDE} row 7: ${EDITOR} does not pass spellcheck/lang to the surface.`,
    );
  });

  test("row 6: vendored licence present, hash and version match guide and D-139", () => {
    const guide = read(GUIDE);
    const decisions = read(DECISIONS);
    for (const [file, size] of [[VENDOR_JS, 255581], [VENDOR_CSS, 2734]]) {
      const bytes = fs.readFileSync(path.join(REPO, file));
      const hash = crypto.createHash("sha256").update(bytes).digest("hex");
      assert.equal(bytes.length, size, `${GUIDE} row 6: ${file} size changed.`);
      assert.ok(guide.includes(hash), `${GUIDE} row 6: guide does not name the sha256 of ${file}.`);
      assert.ok(decisions.includes(hash), `${GUIDE} row 6: D-139 does not name the sha256 of ${file}.`);
    }
    const licence = read(VENDOR_LICENSE);
    const packages = [...licence.matchAll(/^(\S+) (\d+\.\d+\.\d+) \(MIT\)$/gm)];
    assert.equal(packages.length, 15, `${GUIDE} row 6: ${VENDOR_LICENSE} must hold 15 MIT licence texts.`);
    for (const [, name, version] of packages) {
      const short = name.replace(/^prosemirror-/, "");
      assert.ok(
        guide.includes(`${short} ${version}`) || guide.includes(`${name} ${version}`),
        `${GUIDE} row 6: guide does not name ${name} ${version}.`,
      );
    }
    assert.ok(read(EDITOR).includes("prosemirror-model@1.25.13"),
      `${GUIDE} row 6: wrapper version string does not name the vendored model version.`);
  });

  test("row 6: editor assets on every editor page, in order, with no CDN", () => {
    for (const page of EDITOR_PAGES) {
      const text = read(page);
      assert.ok(editorAssetsInOrder(text), `${GUIDE} row 6: ${page} editor assets missing or out of order.`);
      assert.ok(noCdnEditor(text), `${GUIDE} row 6: ${page} loads the editor from a CDN.`);
    }
    assert.ok(noCdnEditor(read(EDITOR)), `${GUIDE} row 6: ${EDITOR} names a CDN editor URL.`);
    assert.ok(!read("admin/assets/css/admin.css").includes('@import "./admin-components/rich-text-editor.css"'),
      `${GUIDE} row 6: admin.css must not import the house editor sheet.`);
  });

  test("rows 5 and 9: no editor page keeps a markdown textarea, banner or format field", () => {
    const pages = [...EDITOR_PAGES,
      "admin/debate/challenge-edit-page.js", "admin/debate/challenge-new-page.js"];
    for (const page of pages) {
      const text = read(page);
      assert.ok(!/not-yet-converted|notConverted|_format/.test(text),
        `${GUIDE} rows 5 and 9: ${page} still branches on a body format.`);
    }
    assert.ok(/not-yet-converted/.test("not-yet-converted banner"),
      "The scan cannot fail.");
  });

  test("row 6: no editor assets anywhere in the frontend", () => {
    const files = walkFiles("frontend", [".js", ".html", ".css"]);
    assert.ok(files.length > 50, "The frontend scan found too few files.");
    const hits = files.filter((f) => /vendor\/prosemirror|AdminRichTextEditor|ProseMirrorVendor/.test(read(f)));
    assert.deepEqual(hits, [], `${GUIDE} row 6: editor assets reached the frontend.`);
  });
});

describe(`${GUIDE} rows 4 to 9: each scan can fail`, () => {
  test("a block added on one side only is rejected", () => {
    const broken = read(EDITOR).replace('"pullQuote", "figure"', '"pullQuote", "figure", "codeBlock"');
    assert.ok(contractListsEqual(read(EDITOR), read(VALIDATOR)));
    assert.ok(!contractListsEqual(broken, read(VALIDATOR)));
  });

  test("a figure field renamed in the editor is rejected", () => {
    const broken = read(EDITOR).replace("    credit: block.credit", "    credits: block.credit");
    assert.ok(figureFieldsEqual(read(VALIDATOR), read(EDITOR), read(INSERT_IMAGE)));
    assert.ok(!figureFieldsEqual(read(VALIDATOR), broken, read(INSERT_IMAGE)));
  });

  test("ungated help is rejected", () => {
    assert.ok(!helpGatedByFeature(read(HELP).replace("featureEnabled(features, entry.feature)", "true")));
  });

  test("spellcheck stripped from the surface is rejected", () => {
    assert.ok(!spellcheckOnSurface(read(EDITOR).replace('spellcheck: "true"', 'spellcheck: "false"')));
    assert.ok(!spellcheckOnSurface(read(EDITOR).replace('lang: "en-AU"', 'lang: "en"')));
  });

  test("a CDN editor URL is rejected", () => {
    assert.ok(!noCdnEditor('<script src="https://cdn.example.com/prosemirror.js"></script>'));
    assert.ok(noCdnEditor(read(EDITOR_PAGES[0])));
  });

  test("house CSS before vendored CSS is rejected", () => {
    const page = read(EDITOR_PAGES[0]);
    const swapped = page
      .replace("vendor/prosemirror/prosemirror.css", "HOUSE")
      .replace("admin-components/rich-text-editor.css", "vendor/prosemirror/prosemirror.css")
      .replace("HOUSE", "admin-components/rich-text-editor.css");
    assert.ok(editorAssetsInOrder(page));
    assert.ok(!editorAssetsInOrder(swapped));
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

const MS_HELP = "admin/assets/js/admin-shortcode-help.js";
const manuscriptHelp = (text) =>
  /manuscript/i.test(text) &&
  (/Manuscripts page/i.test(text) || text.includes("manuscripts.html#manuscript-")) &&
  /entry/i.test(text) &&
  /renam|correct/i.test(text);

describe(`${GUIDE} row 10: manuscript shortcode help`, () => {
  test("the [id:N] help states the manuscript badge rule", () => {
    const text = readMs(MS_HELP);
    assert.ok(manuscriptHelp(text), msgMs("row 4", MS_HELP, text, "Manuscripts page"));
  });
  test("help with no entry rule is rejected", () => {
    assert.ok(!manuscriptHelp(readMs(MS_HELP).replace(/entry/gi, "place").replace(/renam\w*|correct\w*/gi, "change")));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/admin-editor-parts.md";
  const FILES_PIC = {"editor": "admin/assets/js/admin-rich-text-editor.js", "panel": "admin/assets/js/admin-figure-captions.js", "guide": "setup/ARCHITECTURE/admin-editor-parts.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (!t.editor.includes("AdminPictureLibrary") && !t.editor.includes("AdminInsertImage") &&
    t.editor.includes("opts.uploadPicture") && t.panel.includes("alt") && t.panel.includes("credit") &&
    t.guide.includes("no file in this foundation module names a Pictures global"));
  describe(`${GUIDE_PIC} row 11: no layer-1 call into Pictures, panel edits alt and credit`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 11: no layer-1 call into Pictures, panel edits alt and credit.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 11: no layer-1 call into Pictures, panel edits alt and credit.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["editor", "opts.uploadPicture", "globalScope.AdminPictureLibrary.upload"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 11: no layer-1 call into Pictures, panel edits alt and credit.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 11: no layer-1 call into Pictures, panel edits alt and credit.`);
      }
    });
  });
}

// A body that was never saved is stored as NULL (api/models create functions skip an absent body).
// The edit pages must read NULL as an empty document; an empty object is not a document and blocks editing.
const BODY_EDIT_PAGES = [
  "admin/essays/edit-[id].html",
  "admin/historiography/edit-[id].html",
  "admin/blog/edit-[id].html",
  "admin/debate/edit-[id].html",
  "admin/evidence/edit-[id].html",
];

/** Load the real rich-text editor module the way an editor page does (vendor first). */
function loadRichTextEditor() {
  const assetDir = path.join(REPO, "admin", "assets");
  require(path.join(assetDir, "vendor", "prosemirror", "prosemirror.js"));
  require(path.join(assetDir, "js", "admin-rich-text-table.js"));
  require(path.join(assetDir, "js", "admin-rich-text-paste.js"));
  return require(path.join(assetDir, "js", "admin-rich-text-editor.js"));
}

describe("an empty stored body opens as an empty document", () => {
  test("each body read on the edit pages defaults to null, not to an empty object", () => {
    for (const page of BODY_EDIT_PAGES) {
      const text = read(page);
      assert.ok(/bodyDocumentValue = JSON\.parse\(data\.\w+ \|\| "null"\);/.test(text),
        `${page}: the body read must default to "null" so an unsaved body opens as an empty document.`);
      assert.ok(!/bodyDocumentValue = JSON\.parse\(data\.\w+ \|\| "\{\}"\);/.test(text),
        `${page}: the body read defaults to "{}", which the editor refuses as not a document.`);
    }
  });

  test("the challenge edit page reads an unsaved summary or body as null", () => {
    const page = "admin/debate/challenge-edit-page.js";
    assert.ok(read(page).includes('JSON.parse(raw || "null")'),
      `${page}: the document read must default to "null" so an unsaved field opens as an empty document.`);
  });

  test("the real editor maps null to an empty document and refuses an empty object", () => {
    const Editor = loadRichTextEditor();
    assert.deepEqual(Editor.validateDocument(JSON.parse(null || "null")), []);
    assert.notDeepEqual(Editor.validateDocument(JSON.parse(null || "{}")), []);
  });
});

// ── Row 13: browser spelling check ──────────────────────────────

/** Ids and script names of boxes that hold no prose, or hold a name or place. */
const UNCHECKED_ID = /(?:slug|keywords?|url|verse|evidence|identifiers?|lat|lng|date|date-display|search|handle|author|publisher|name|location)$/i;
const UNCHECKED_VAR = /\b(?:url|slug|date|search|handle|pleiades|bulk|biblical|author|publisher)\w*\.spellcheck = true/i;
const SPELL_LIBRARY = /\bnspell\b|\btypo\.js\b|\bretext\b|admin-spellcheck|SpellcheckController|spellcheck-dictionary/i;

const spellLine = (text, index) => text.slice(0, index).split("\n").length;

/** Each break of row 13 in one file, as { key, line, why }. */
function spellingBreaks(file, text) {
  const breaks = [];
  if (file.endsWith(".html") && !/<html lang="en-AU"[ >]/.test(text)) {
    breaks.push({ key: `${file} html`, line: 1, why: 'the page is not lang="en-AU"' });
  }
  for (const tag of text.matchAll(/<(?:input|textarea)\b[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    if (tag[0].includes('spellcheck="true"') && UNCHECKED_ID.test(id)) {
      breaks.push({ key: `${file} ${id}`, line: spellLine(text, tag.index), why: `${id} must not be checked` });
    }
  }
  for (const hit of text.matchAll(new RegExp(UNCHECKED_VAR, "gi"))) {
    const name = hit[0].split(".")[0];
    breaks.push({ key: `${file} ${name}`, line: spellLine(text, hit.index), why: `${name} must not be checked` });
  }
  const library = SPELL_LIBRARY.exec(text);
  if (library) breaks.push({ key: `${file} library`, line: spellLine(text, library.index), why: `${library[0]} is a spelling library` });
  return breaks;
}

const headingsChecked = (text) => /id: "historiography-headings",\s*spellcheck: true,/.test(text);

describe(`${GUIDE} row 13: browser spelling check`, () => {
  const files = [...walkFiles("admin", [".html", ".js"]), ...walkFiles("api", [".js"])]
    .filter((f) => !f.startsWith("admin/assets/vendor/"));
  const found = files.flatMap((f) => spellingBreaks(f, read(f)));

  test("admin pages are en-AU, unchecked boxes stay unchecked, no library loads", () => {
    assert.ok(files.filter((f) => f.endsWith(".html")).length > 40, "The scan found too few admin pages.");
    assert.deepEqual(
      found.map((b) => `${b.key}:${b.line} ${b.why}. Rule: ${GUIDE}, row 13.`),
      [],
    );
  });

  test("the historiography headings box is checked", () => {
    const page = "admin/historiography/edit-[id].html";
    assert.ok(headingsChecked(read(page)), `${GUIDE} row 13: ${page} lost spellcheck: true on its headings box.`);
  });

  test("each scan can fail", () => {
    const why = (file, text) => spellingBreaks(file, text).length;
    assert.equal(why("admin/a.html", '<html lang="en">'), 1);
    assert.equal(why("admin/a.html", '<html lang="en-AU"><input id="x-slug" spellcheck="true">'), 1);
    assert.equal(why("admin/a.js", "urlInput.spellcheck = true;"), 1);
    assert.equal(why("admin/a.js", 'require("nspell")'), 1);
    assert.equal(why("admin/a.html", '<html lang="en-AU"><input id="x-title" spellcheck="true">'), 0);
    assert.ok(!headingsChecked('id: "historiography-headings",\nlabel: "Headings",'));
  });
});

describe(`${GUIDE} row 14: every footnote editor page has the Footnotes card`, () => {
  for (const page of FOOTNOTE_PAGES) {
    test(`${page} mounts the card`, () => {
      assert.ok(mountsFootnoteCard(read(page)), `Row 14 of ${GUIDE}: ${page} must load admin-footnotes-panel.js and mount AdminFootnotesPanel.mountCard on bodyEditor.`);
    });
  }

  test("the scan can fail", () => {
    const broken = read(FOOTNOTE_PAGES[0]).replace("AdminFootnotesPanel.mountCard", "removed");
    assert.equal(mountsFootnoteCard(broken), false);
  });
});
