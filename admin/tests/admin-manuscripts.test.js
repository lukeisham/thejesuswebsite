// AdminManuscripts tests — node:test + node:assert.
// Runs the real admin-manuscripts.js in a vm sandbox with a hand-built fake
// DOM (TEST-8), so the helpers under test are the page's own (TEST-9).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const RealAdmin = require("../assets/js/admin.js");

const source = fs.readFileSync(
  path.resolve(__dirname, "..", "assets", "js", "admin-manuscripts.js"),
  "utf8",
);

function makeElement(tag) {
  return {
    tagName: tag,
    dataset: {},
    children: [],
    style: {},
    textContent: "",
    className: "",
    value: "",
    disabled: false,
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    setAttribute(name, value) {
      this[name] = value;
    },
  };
}

function load(overrides = {}) {
  const toasts = [];
  const sandbox = {
    window: {
      showToast: (message, type, options) => toasts.push({ message, type, options }),
    },
    document: {
      createElement: makeElement,
      addEventListener() {},
    },
    Admin: {
      statusBadge: (published) => {
        const span = makeElement("span");
        span.textContent = published ? "Published" : "Draft";
        return span;
      },
      isHttpUrl: RealAdmin.isHttpUrl,
      api: {
        get: async () => ({ items: [], total: 0, page: 1, totalPages: 1 }),
        post: async () => ({ id: 9 }),
        put: async () => ({ id: 9 }),
        del: async () => null,
      },
      publishItem: async () => {},
      unpublishItem: async () => {},
    },
    confirm: () => true,
    navigator: { clipboard: { writeText: async () => {} } },
    URL,
    URLSearchParams,
    console,
    ...overrides,
  };
  vm.runInNewContext(source, sandbox);
  return { sandbox, toasts, api: sandbox.window.AdminManuscripts };
}

function editorEls(values = {}) {
  const field = (value) => ({ value: value || "" });
  return {
    error: { style: {}, textContent: "" },
    commonName: field(values.common_name),
    technicalName: field(values.technical_name),
    dateDisplay: field(values.date_display),
    dateStartYear: field(values.date_start_year),
    dateStartEra: field(values.date_start_era || "AD"),
    dateEndYear: field(values.date_end_year),
    dateEndEra: field(values.date_end_era || "AD"),
    location: field(values.location),
    description: field(values.description),
    type: field(values.type),
    csntmId: field(values.csntm_id),
    dssId: field(values.dss_id),
    gaNumber: field(values.ga_number),
    preview: { textContent: "" },
    save: {},
    publish: {},
    state: makeElement("span"),
    editorTitle: { textContent: "" },
    search: field(""),
    filter: field("all"),
    tbody: makeElement("tbody"),
    empty: { style: {} },
    tableWrapper: { style: {} },
    pageStatus: { textContent: "" },
    prevPage: {},
    nextPage: {},
  };
}

describe("chronological order", () => {
  test("drafts sit in place and undated manuscripts come last", () => {
    const { api } = load();
    const sorted = api.sortManuscripts([
      { id: 1, common_name: "Undated", date_start_year: null, date_end_year: null, published_draft: 1 },
      { id: 2, common_name: "Later draft", date_start_year: 350, date_end_year: 400, published_draft: 0 },
      { id: 3, common_name: "Earliest", date_start_year: -125, date_end_year: -100, published_draft: 1 },
      { id: 4, common_name: "Middle", date_start_year: 125, date_end_year: 175, published_draft: 1 },
    ]);
    assert.deepEqual([...sorted.map((item) => item.id)], [3, 4, 2, 1]);
  });

  test("a row flags missing date and location in words, with counts and actions", () => {
    const { api } = load();
    const row = api.buildRow({
      id: 7,
      common_name: "Codex Example",
      technical_name: "𝔓7",
      date_display: null,
      date_start_year: null,
      date_end_year: null,
      location: null,
      published_draft: 0,
      mention_count: 3,
      linked_count: 2,
    });
    assert.equal(row.children[1].children[0].textContent, "Undated — missing date");
    assert.equal(row.children[2].children[0].textContent, "Missing location");
    assert.equal(row.children[3].children[0].textContent, "Draft");
    assert.equal(row.children[4].textContent, "3");
    assert.equal(row.children[5].textContent, "2");
    const actions = row.children[6].children;
    assert.equal(actions[1].href, "/resources/manuscripts.html#manuscript-7");
    assert.equal(actions[1].textContent, "View entry");
    assert.equal(actions[2].textContent, "Copy [id:7]");
  });
});

describe("search and filters", () => {
  test("the filter values are the agreed set", () => {
    const { api } = load();
    assert.deepEqual([...api.FILTERS], [
      "all",
      "published",
      "draft",
      "missing-date",
      "missing-location",
      "no-webpage",
      "never-mentioned",
    ]);
  });

  test("each filter, search and page go to the server", () => {
    const { api } = load();
    for (const filter of api.FILTERS) {
      const url = api.buildListUrl({ page: 2, limit: 25, filter, search: "Codex Sinaiticus" });
      assert.equal(
        url,
        `/manuscripts/admin?page=2&limit=25&filter=${filter}&search=Codex+Sinaiticus`,
      );
    }
  });
});

describe("BC/AD conversion", () => {
  test("converts both ways and refuses year 0", () => {
    const { api } = load();
    assert.equal(api.signedYear("125", "BC"), -125);
    assert.equal(api.signedYear("175", "AD"), 175);
    assert.equal(api.signedYear("", "BC"), null);
    assert.throws(() => api.signedYear("0", "AD"), /no year 0/);
    assert.throws(() => api.signedYear("0", "BC"), /no year 0/);
    assert.throws(() => api.signedYear("-5", "AD"), /whole year/);
    assert.deepEqual({ ...api.splitSignedYear(-125) }, { year: "125", era: "BC" });
    assert.deepEqual({ ...api.splitSignedYear(175) }, { year: "175", era: "AD" });
    assert.deepEqual({ ...api.splitSignedYear(null) }, { year: "", era: "AD" });
  });
});

describe("webpage rows", () => {
  test("add, remove and reorder reach the payload in editor order", () => {
    const { api } = load();
    let rows = [{ label: "One", url: "https://example.org/1" }];
    rows.push({ label: "Two", url: "https://example.org/2" });
    rows.push({ label: "Three", url: "https://example.org/3" });
    rows = api.moveLink(rows, 2, -1);
    rows.splice(0, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(api.cleanLinks(rows))), [
      { label: "Three", url: "https://example.org/3" },
      { label: "Two", url: "https://example.org/2" },
    ]);
    assert.deepEqual(JSON.parse(JSON.stringify(api.cleanLinks([{ label: "", url: "" }]))), []);
    assert.throws(
      () => api.cleanLinks([{ label: "Half", url: "" }]),
      /Webpage 1 needs both/,
    );
    assert.throws(
      () => api.cleanLinks([{ label: "Bad", url: "javascript:alert(1)" }]),
      /must start with http/,
    );
  });
});

describe("preview line", () => {
  test("common-only, technical-only, and missing date/location", () => {
    const { api } = load();
    assert.equal(
      api.previewText({
        common_name: "Codex Sinaiticus",
        technical_name: "",
        date_display: "c. 330–360 AD",
        date_start_year: "330",
        location: "(British Library, London, England)",
      }),
      "Preview: Codex Sinaiticus — c. 330–360 AD · (British Library, London, England). " +
        "Mention badge: Codex Sinaiticus.",
    );
    assert.equal(
      api.previewText({ common_name: "", technical_name: "𝔓52", date_display: "", location: "" }),
      "Preview: 𝔓52 — No date yet · No location yet. Mention badge: 𝔓52.",
    );
    assert.equal(
      api.previewText({
        common_name: "Codex Sinaiticus",
        technical_name: "א",
        date_display: "",
        location: "",
      }),
      "Preview: Codex Sinaiticus — א · No date yet · No location yet. " +
        "Mention badge: Codex Sinaiticus.",
    );
  });
});

describe("part-filled date", () => {
  const cases = [
    [{ date_start_year: "125" }, "Add the Date shown text, or clear the years."],
    [{ date_display: "c. 125 AD" }, "Add the Earliest year, or clear Date shown."],
    [{ date_end_year: "175" }, "Add the Earliest year, or clear the Latest year."],
  ];

  test("the preview and the save name the missing box, and nothing is sent", async () => {
    for (const [date, message] of cases) {
      const { sandbox, toasts, api } = load();
      let posts = 0;
      sandbox.Admin.api.post = async () => {
        posts += 1;
        return { id: 9 };
      };
      assert.ok(api.previewText({ technical_name: "𝔓7", ...date }).includes(message));
      sandbox.els = editorEls({ technical_name: "𝔓7", ...date });
      sandbox.webpageRows = [];
      sandbox.editingId = null;
      sandbox.editingItem = null;

      await sandbox.saveManuscript();
      assert.equal(toasts[0].options.details, message);
      assert.equal(posts, 0);
    }
  });
});

describe("location format", () => {
  test("bracketed and capitalised passes, anything else warns", () => {
    const { api } = load();
    assert.equal(api.locationMatchesFormat("(British Library, London, England)"), true);
    assert.equal(api.locationMatchesFormat("(Mount Sinai)"), true);
    assert.equal(api.locationMatchesFormat(""), true);
    assert.equal(api.locationMatchesFormat("British Library, London"), false);
    assert.equal(api.locationMatchesFormat("(british library, london, england)"), false);
  });
});

describe("save and publish", () => {
  test("the payload never sends published_draft", () => {
    const { api } = load();
    const payload = api.buildPayload({
      common_name: "Codex Example",
      technical_name: "𝔓7",
      date_display: "c. 125–175 AD",
      date_start_year: "125",
      date_start_era: "AD",
      date_end_year: "175",
      date_end_era: "AD",
      location: "(British Library, London, England)",
      description: "",
      type: "papyrus",
      csntm_id: " MNTGRCP52 ",
      dss_id: "",
      links: [],
    });
    assert.ok(!("published_draft" in payload));
    assert.equal(payload.date_start_year, 125);
    assert.equal(payload.description, null);
    assert.equal(payload.type, "papyrus");
    assert.equal(payload.csntm_id, "MNTGRCP52");
    assert.equal(payload.dss_id, null);
  });

  test("a new manuscript saves as one atomic draft, then publish is separate", async () => {
    const calls = [];
    const { sandbox } = load();
    sandbox.Admin.api.post = async (url, body) => {
      calls.push({ url, body });
      return { id: 9 };
    };
    sandbox.els = editorEls({ common_name: "Codex Example", technical_name: "𝔓7" });
    sandbox.webpageRows = [{ label: "Record", url: "https://example.org/7" }];
    sandbox.editingId = null;
    sandbox.editingItem = null;

    await sandbox.saveManuscript();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/manuscripts");
    assert.ok(!("published_draft" in calls[0].body));
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].body.links)), [
      { label: "Record", url: "https://example.org/7" },
    ]);
    assert.equal(sandbox.editingId, 9);
    assert.equal(sandbox.editingItem.published_draft, 0);
  });

  test("an edit saves manuscript and webpages in the same call", async () => {
    const calls = [];
    const { sandbox } = load();
    sandbox.Admin.api.put = async (url, body) => {
      calls.push({ url, body });
      return { id: 9 };
    };
    sandbox.els = editorEls({ technical_name: "𝔓7" });
    sandbox.webpageRows = [];
    sandbox.editingId = 9;
    sandbox.editingItem = { id: 9, published_draft: 1 };

    await sandbox.saveManuscript();
    assert.equal(calls[0].url, "/manuscripts/9");
    assert.ok(!("published_draft" in calls[0].body));
    assert.equal(sandbox.editingItem.published_draft, 1);
  });

  test("publish and unpublish call /publish/identifiers/:id only", async () => {
    const calls = [];
    const originalPost = RealAdmin.api.post;
    const originalDel = RealAdmin.api.del;
    RealAdmin.api.post = async (url) => calls.push({ method: "POST", url });
    RealAdmin.api.del = async (url) => calls.push({ method: "DELETE", url });
    try {
      const { sandbox } = load();
      sandbox.Admin.publishItem = RealAdmin.publishItem;
      sandbox.Admin.unpublishItem = RealAdmin.unpublishItem;
      await sandbox.publishManuscript(9, false);
      await sandbox.publishManuscript(9, true);
    } finally {
      RealAdmin.api.post = originalPost;
      RealAdmin.api.del = originalDel;
    }
    assert.deepEqual(calls, [
      { method: "POST", url: "/publish/identifiers/9" },
      { method: "DELETE", url: "/publish/identifiers/9" },
    ]);
  });

  test("a duplicate technical name toasts with details and keeps the editor intact", async () => {
    const { sandbox, toasts } = load();
    sandbox.Admin.api.post = async () => {
      throw new Error("technical name already exists");
    };
    sandbox.els = editorEls({ common_name: "Codex Example", technical_name: "𝔓7" });
    sandbox.webpageRows = [];
    sandbox.editingId = null;
    sandbox.editingItem = null;

    await sandbox.saveManuscript();
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].type, "error");
    assert.equal(toasts[0].options.details, "technical name already exists");
    assert.equal(sandbox.els.commonName.value, "Codex Example");
    assert.equal(sandbox.editingId, null);
  });

  test("a non-matching location warns and asks before storing it as typed", async () => {
    let asked = "";
    let posts = 0;
    const { sandbox } = load({
      confirm: (message) => {
        asked = message;
        return false;
      },
    });
    sandbox.Admin.api.post = async () => {
      posts += 1;
      return { id: 9 };
    };
    sandbox.els = editorEls({ technical_name: "𝔓7", location: "British Library, London" });
    sandbox.webpageRows = [];
    sandbox.editingId = null;
    sandbox.editingItem = null;

    await sandbox.saveManuscript();
    assert.match(asked, /Store it exactly as typed/);
    assert.equal(posts, 0);
  });
});

describe("guarded delete", () => {
  test("refused while mentioned or linked, with the counts named", () => {
    const { api } = load();
    assert.equal(api.canDelete({ mention_count: 0, linked_count: 0 }), true);
    assert.equal(api.canDelete({ mention_count: 1, linked_count: 0 }), false);
    assert.equal(api.canDelete({ mention_count: 0, linked_count: 2 }), false);
    assert.match(
      api.deleteMessage({ id: 7, common_name: "Codex Example", mention_count: 3, linked_count: 2 }),
      /cannot be deleted while it is in use\. It is mentioned 3 time\(s\) and linked 2 time\(s\)\./,
    );
    assert.match(
      api.deleteMessage({ id: 7, common_name: "Codex Example", mention_count: 0, linked_count: 0 }),
      /Delete Codex Example\?/,
    );
  });
});
