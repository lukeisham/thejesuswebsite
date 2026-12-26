// AdminEditorUtils tests — uses node:test + node:assert.
// Insert wiring belongs to AdminInsertImage.wireButton (Pictures module): a
// layer 1 helper calling it would break MOD-8, so the tests assert that
// AdminEditorUtils has no wireInsertImageButton and no editor calls one.
// Loads the real admin-editor-utils.js source into a sandboxed VM context
// with a minimal fake DOM, so we exercise the actual implementation rather
// than a hand-copied replica.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const utilsPath = path.resolve(
  __dirname,
  "..",
  "assets",
  "js",
  "admin-editor-utils.js",
);
const utilsSource = fs.readFileSync(utilsPath, "utf8");
// The real Admin, so wireAutoSlug's slug rule is the one the pages use.
const RealAdmin = require("../assets/js/admin.js");

// ── Minimal fake DOM ──────────────────────────────────────────────────────

function makeElement() {
  var classSet = new Set();
  return {
    style: {},
    id: "",
    value: "",
    textContent: "",
    parentNode: null,
    nextSibling: null,
    children: [],
    classList: {
      add: function (c) {
        classSet.add(c);
      },
      remove: function (c) {
        classSet.delete(c);
      },
      contains: function (c) {
        return classSet.has(c);
      },
    },
    appendChild: function (child) {
      this.children.push(child);
      return child;
    },
    insertBefore: function (child) {
      this.children.push(child);
      return child;
    },
    attrs: {},
    setAttribute: function (name, v) {
      this.attrs[name] = v;
    },
  };
}

/**
 * Build a fresh sandboxed AdminEditorUtils, with a `document.getElementById`
 * that resolves from `elementsById`, and stub AdminInsertImage/AdminMlaSources
 * globals whose calls are recorded on `calls`.
 */
function makeSandbox(elementsById, extras) {
  var warnings = [];
  var calls = { insertImageWire: null, mlaMount: null, figureCaptionsMount: null };

  var fakeDocument = {
    getElementById: function (id) {
      return (elementsById || {})[id] || null;
    },
    createElement: function () {
      return makeElement();
    },
  };

  var AdminInsertImage = {
    wire: function (buttonSelector, textareaSelector) {
      calls.insertImageWire = { buttonSelector, textareaSelector };
    },
  };

  var AdminMlaSources = {
    mount: function (container, opts) {
      calls.mlaMount = { container, opts };
      return { getSelectedIds: function () { return opts.initialSourceIds; } };
    },
  };

  var AdminFigureCaptions = {
    mount: function (container, opts) {
      calls.figureCaptionsMount = { container, opts };
      return { rescan: function () {} };
    },
  };

  var sandbox = {
    window: {},
    document: fakeDocument,
    Admin: RealAdmin,
    AdminInsertImage: AdminInsertImage,
    AdminMlaSources: AdminMlaSources,
    AdminFigureCaptions: AdminFigureCaptions,
    console: {
      warn: function (msg) {
        warnings.push(msg);
      },
      error: function () {},
      log: function () {},
    },
  };

  Object.assign(sandbox, extras || {});
  vm.runInNewContext(utilsSource, sandbox);

  return { AdminEditorUtils: sandbox.window.AdminEditorUtils, AdminMlaSources, warnings, calls };
}

// ── parseIdList ───────────────────────────────────────────────────────────

describe("AdminEditorUtils.parseIdList", () => {
  test("parses a comma-separated list", () => {
    var { AdminEditorUtils } = makeSandbox();
    assert.deepEqual(Array.from(AdminEditorUtils.parseIdList("1, 3, 7")), [1, 3, 7]);
  });

  test("drops non-numeric entries", () => {
    var { AdminEditorUtils } = makeSandbox();
    assert.deepEqual(Array.from(AdminEditorUtils.parseIdList("1, foo, 3")), [1, 3]);
  });

  test("returns an empty list for blank input, so a save clears the links", () => {
    var { AdminEditorUtils } = makeSandbox();
    assert.deepEqual(Array.from(AdminEditorUtils.parseIdList("")), []);
    assert.deepEqual(Array.from(AdminEditorUtils.parseIdList("   ")), []);
    assert.deepEqual(Array.from(AdminEditorUtils.parseIdList(undefined)), []);
  });
});

// ── esc ───────────────────────────────────────────────────────────────────

describe("AdminEditorUtils.esc", () => {
  test("escapes html-significant characters", () => {
    var { AdminEditorUtils } = makeSandbox();
    assert.equal(
      AdminEditorUtils.esc(`<a href="x">&Tom</a>`),
      "&lt;a href=&quot;x&quot;&gt;&amp;Tom&lt;/a&gt;",
    );
  });

  test("treats null/undefined as empty string", () => {
    var { AdminEditorUtils } = makeSandbox();
    assert.equal(AdminEditorUtils.esc(null), "");
    assert.equal(AdminEditorUtils.esc(undefined), "");
  });

  test("escapes single quotes and converts non-strings without throwing", () => {
    var { AdminEditorUtils } = makeSandbox();
    assert.equal(AdminEditorUtils.esc("it's"), "it&#x27;s");
    assert.equal(AdminEditorUtils.esc(42), "42");
    assert.equal(AdminEditorUtils.esc(0), "0");
  });

  test("output equals the frontend escapeHTML for the same input", async () => {
    var { escapeHTML } = await import(
      path.resolve(__dirname, "..", "..", "frontend", "assets", "js", "utils", "escape-html.js")
    );
    var { AdminEditorUtils } = makeSandbox();
    var samples = [
      `<a href="x">&Tom's</a>`,
      "plain text",
      "",
      null,
      undefined,
      7,
      `"'&<>`,
    ];
    samples.forEach(function (sample) {
      assert.equal(AdminEditorUtils.esc(sample), escapeHTML(sample));
    });
  });
});

// ── clearErrors / validate ───────────────────────────────────────────────

describe("AdminEditorUtils.clearErrors / validate", () => {
  test("validate flags blank required fields and populates messages", () => {
    var { AdminEditorUtils } = makeSandbox();
    var formError = makeElement();
    formError.style.display = "block";
    formError.textContent = "stale error";

    var titleInput = makeElement();
    titleInput.value = "  ";
    var titleErr = makeElement();

    var slugInput = makeElement();
    slugInput.value = "a-slug";
    var slugErr = makeElement();

    var fields = [
      { input: titleInput, errEl: titleErr, label: "Title" },
      { input: slugInput, errEl: slugErr, label: "Slug" },
    ];

    var valid = AdminEditorUtils.validate(formError, fields);

    assert.equal(valid, false);
    assert.equal(formError.style.display, "none");
    assert.equal(formError.textContent, "");
    assert.equal(titleErr.textContent, "Title is required.");
    assert.equal(titleErr.style.display, "block");
    assert.equal(titleInput.classList.contains("admin-input--error"), true);
    assert.equal(slugErr.style.display, "none");
    assert.equal(slugInput.classList.contains("admin-input--error"), false);
  });

  test("validate passes when all required fields are filled", () => {
    var { AdminEditorUtils } = makeSandbox();
    var titleInput = makeElement();
    titleInput.value = "Title";
    var slugInput = makeElement();
    slugInput.value = "slug";

    var fields = [
      { input: titleInput, errEl: makeElement(), label: "Title" },
      { input: slugInput, errEl: makeElement(), label: "Slug" },
    ];

    assert.equal(AdminEditorUtils.validate(null, fields), true);
  });
});

// ── validate slug check ─────────────────────────────────────────────────────

describe("AdminEditorUtils.validate slug check", () => {
  function runSlug(value) {
    var { AdminEditorUtils } = makeSandbox();
    var input = makeElement();
    input.value = value;
    var errEl = makeElement();
    var valid = AdminEditorUtils.validate(makeElement(), [
      { input: input, errEl: errEl, label: "Slug", slug: true },
    ]);
    return { valid, message: errEl.textContent };
  }

  test("accepts a lowercase hyphenated slug", () => {
    assert.equal(runSlug("the-historical-jesus").valid, true);
  });

  test("rejects uppercase, spaces and doubled hyphens with a message", () => {
    ["Bad-Slug", "has space", "a--b", "-lead"].forEach(function (value) {
      var result = runSlug(value);
      assert.equal(result.valid, false, value);
      assert.equal(result.message, "Slug must be lowercase letters, numbers, and hyphens.");
    });
  });

  test("a blank slug still reports required", () => {
    assert.equal(runSlug("  ").message, "Slug is required.");
  });

  test("SLUG_PATTERN equals the API pattern in journal-field-validation.js", () => {
    var apiSource = fs.readFileSync(
      path.resolve(__dirname, "..", "..", "api", "lib", "journal-field-validation.js"),
      "utf8",
    );
    var apiPattern = apiSource.match(/const SLUG_PATTERN = (\/.+\/);/)[1];
    var { AdminEditorUtils } = makeSandbox();
    assert.equal(String(AdminEditorUtils.SLUG_PATTERN), apiPattern);
  });
});

describe("AdminEditorUtils.wireInsertImageButton (removed)", () => {
  test("the helper no longer exists on AdminEditorUtils", () => {
    var { AdminEditorUtils } = makeSandbox();
    assert.equal(AdminEditorUtils.wireInsertImageButton, undefined);
  });

  test("no editor page or script calls it", () => {
    var adminRoot = path.resolve(__dirname, "..");
    var offenders = [];
    (function walk(dir) {
      fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
        var full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== "tests" && entry.name !== "vendor") walk(full);
        } else if (/\.(html|js)$/.test(entry.name)) {
          if (fs.readFileSync(full, "utf8").includes("wireInsertImageButton")) {
            offenders.push(path.relative(adminRoot, full));
          }
        }
      });
    })(adminRoot);
    assert.deepEqual(offenders, []);
  });
});

// ── mountMlaPanel (regression guard for the mla_source_id -> id bug) ────────

describe("AdminEditorUtils.mountMlaPanel", () => {
  test("reads link.id, not link.mla_source_id, from the mla_sources fixture", () => {
    var { AdminEditorUtils, AdminMlaSources, calls } = makeSandbox();
    var container = makeElement();

    // Fixture shaped like the API response: each link carries both an `id`
    // (the correct field) and a legacy-looking `mla_source_id` decoy, so a
    // regression back to reading the wrong field would be caught here.
    var mlaSourcesFixture = [
      { id: 11, mla_source_id: 999 },
      { id: 12, mla_source_id: 998 },
    ];

    AdminEditorUtils.mountMlaPanel(container, mlaSourcesFixture, { sourcesPanel: AdminMlaSources });

    assert.deepEqual(Array.from(calls.mlaMount.opts.initialSourceIds), [11, 12]);
  });

  test("passes hintVariant through when provided", () => {
    var { AdminEditorUtils, AdminMlaSources, calls } = makeSandbox();
    AdminEditorUtils.mountMlaPanel(makeElement(), [], { hintVariant: "blog", sourcesPanel: AdminMlaSources });
    assert.equal(calls.mlaMount.opts.hintVariant, "blog");
  });

  test("omits hintVariant when not provided", () => {
    var { AdminEditorUtils, AdminMlaSources, calls } = makeSandbox();
    AdminEditorUtils.mountMlaPanel(makeElement(), [], { sourcesPanel: AdminMlaSources });
    assert.equal("hintVariant" in calls.mlaMount.opts, false);
  });

  test("returns null and warns when opts.sourcesPanel is missing, even if a global exists", () => {
    var { AdminEditorUtils, calls, warnings } = makeSandbox();
    var result = AdminEditorUtils.mountMlaPanel(makeElement(), []);
    assert.equal(result, null);
    assert.equal(calls.mlaMount, null);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /opts\.sourcesPanel is required/);
  });
});

// ── mountFigureCaptionsPanel ──────────────────────────────────────────────────

describe("AdminEditorUtils.mountFigureCaptionsPanel", () => {
  test("builds the Images card and mounts the panel against the given editor", () => {
    var { AdminEditorUtils, calls } = makeSandbox();
    var container = makeElement();

    var editor = { listFigures: function () { return []; } };
    AdminEditorUtils.mountFigureCaptionsPanel(container, { editor: editor });

    assert.equal(container.children.length, 1, "expected one card appended");
    var card = container.children[0];
    assert.equal(card.className, "admin-form-card admin-form-card--stacked");
    assert.equal(card.style.marginTop, undefined);

    var title = card.children.find((c) => c.textContent === "Images");
    assert.notEqual(title, undefined, "expected an Images title element");

    assert.notEqual(calls.figureCaptionsMount, null);
    assert.equal(calls.figureCaptionsMount.opts.editor, editor);
  });

  test("returns null and warns when containerEl is missing", () => {
    var { AdminEditorUtils, warnings, calls } = makeSandbox();

    var result = AdminEditorUtils.mountFigureCaptionsPanel(null, { editor: {} });

    assert.equal(result, null);
    assert.equal(calls.figureCaptionsMount, null);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /containerEl is required/);
  });

  test("returns null with a visible error card when AdminFigureCaptions is not loaded", () => {
    var errors = [];
    var fakeDocument = {
      getElementById: function () { return null; },
      createElement: function () { return makeElement(); },
    };
    var sandbox = {
      window: {},
      document: fakeDocument,
      console: {
        warn: function () {},
        error: function (msg) { errors.push(msg); },
        log: function () {},
      },
    };
    vm.runInNewContext(utilsSource, sandbox);

    var container = makeElement();
    var result = sandbox.window.AdminEditorUtils.mountFigureCaptionsPanel(
      container,
      { editor: {} },
    );

    assert.equal(result, null);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /AdminFigureCaptions is not loaded/);
    // Not a console-only failure: the editor shows the reason.
    assert.equal(container.children.length, 1);
    var errorText = container.children[0].children.find(
      (c) => c.attrs && c.attrs.role === "alert",
    );
    assert.notEqual(errorText, undefined);
    assert.match(errorText.textContent, /Images panel could not load/);
  });

  test("passes an editor handle through for figure-node rows", () => {
    var { AdminEditorUtils, calls } = makeSandbox();
    var editor = { listFigures: function () { return []; } };
    AdminEditorUtils.mountFigureCaptionsPanel(makeElement(), { editor: editor });
    assert.equal(calls.figureCaptionsMount.opts.editor, editor);
  });
});

describe("AdminEditorUtils.wireAutoSlug", () => {
  function makeInput(value) {
    const handlers = [];
    return {
      value,
      addEventListener: (type, fn) => handlers.push(fn),
      type: (text, input) => {
        input.value = text;
        handlers.forEach((fn) => fn());
      },
    };
  }

  test("builds the slug from the title until the slug is edited by hand", () => {
    const { AdminEditorUtils } = makeSandbox();
    const title = makeInput("");
    const slug = makeInput("");
    AdminEditorUtils.wireAutoSlug(title, slug);

    title.type("  The Historical Jesus: A.D. 30! ", title);
    assert.equal(slug.value, "the-historical-jesus-ad-30");

    slug.type("my-slug", slug);
    title.type("Another title", title);
    assert.equal(slug.value, "my-slug");
  });

  test("never rewrites a slug that is already filled", () => {
    const { AdminEditorUtils } = makeSandbox();
    const title = makeInput("Old title");
    const slug = makeInput("published-url");
    AdminEditorUtils.wireAutoSlug(title, slug);

    title.type("New title", title);
    assert.equal(slug.value, "published-url");
  });
});

// ── mountRichTextEditor ───────────────────────────────────────────────────

describe("AdminEditorUtils.mountRichTextEditor", () => {
  test("mounts through the wrapper and returns its handle", () => {
    var mounted = null;
    var handle = { getValue: function () { return { version: 1, blocks: [] }; } };
    var { AdminEditorUtils } = makeSandbox(null, {
      AdminRichTextEditor: {
        mount: function (container, opts) {
          mounted = { container, opts };
          return handle;
        },
      },
    });
    var container = makeElement();
    var value = { version: 1, blocks: [{ type: "paragraph", content: [] }] };
    var result = AdminEditorUtils.mountRichTextEditor(container, {
      value: value,
      features: { video: false },
    });
    assert.equal(result, handle);
    assert.equal(mounted.container, container);
    assert.equal(mounted.opts.value, value);
    assert.deepEqual(mounted.opts.features, { video: false });
  });

  test("a missing editor script is a visible error, not a dead field", () => {
    var { AdminEditorUtils } = makeSandbox();
    var container = makeElement();
    var result = AdminEditorUtils.mountRichTextEditor(container, { value: null });
    assert.equal(result, null);
    assert.equal(container.children.length, 1);
    assert.match(container.children[0].textContent, /could not load/);
  });

  test("Ctrl/Cmd+Enter in the editor runs the save shortcut", () => {
    var { AdminEditorUtils } = makeSandbox(null, {
      AdminRichTextEditor: { mount: function () { return {}; } },
    });
    var keydown = null;
    var container = {
      children: [],
      appendChild: function (c) { this.children.push(c); return c; },
      addEventListener: function (type, handler) { if (type === "keydown") keydown = handler; },
    };
    var saves = 0;
    AdminEditorUtils.mountRichTextEditor(container, {
      value: null,
      onSaveShortcut: function () { saves += 1; },
    });
    keydown({ ctrlKey: true, key: "Enter", preventDefault: function () {} });
    keydown({ metaKey: true, key: "Enter", preventDefault: function () {} });
    keydown({ key: "Enter", preventDefault: function () {} });
    assert.equal(saves, 2);
  });
});

test("identifierName names a manuscript and falls back to the id", () => {
  const { AdminEditorUtils } = loadIdentifierName();
  assert.equal(AdminEditorUtils.identifierName({ id: 3, iaa_number: "IAA-1" }), "IAA-1");
  assert.equal(AdminEditorUtils.identifierName({ id: 3, manuscript_number: "P0" }), "P0");
  assert.equal(AdminEditorUtils.identifierName({ id: 3, isbn: "9780000000002" }), "9780000000002");
  assert.equal(AdminEditorUtils.identifierName({ id: 3, wikidata_id: "Q0" }), "Q0");
  assert.equal(AdminEditorUtils.identifierName({ id: 3 }), "Identifier 3");
});

function loadIdentifierName() {
  const context = { window: {} };
  vm.runInNewContext(utilsSource, context);
  return context.window;
}
