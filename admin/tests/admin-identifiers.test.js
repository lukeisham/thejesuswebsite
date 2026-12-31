// AdminIdentifiers row-link tests — node:test + node:assert.
// Runs the real admin-identifiers.js in a vm sandbox with a hand-built fake
// DOM (TEST-8), with the real link check of admin.js. The behaviour under test is that a stored external_url only
// becomes a link when it is http(s) (JS-6, HTML-6).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { isHttpUrl } = require("../assets/js/admin.js");

const source = fs.readFileSync(
  path.resolve(__dirname, "..", "assets", "js", "admin-identifiers.js"),
  "utf8",
);

function makeElement(tag) {
  return {
    tagName: tag,
    dataset: {},
    children: [],
    textContent: "",
    className: "",
    appendChild(child) {
      this.children.push(child);
      return child;
    },
  };
}

function loadBuildRow() {
  const sandbox = {
    window: {},
    document: {
      createElement: makeElement,
      addEventListener() {},
    },
    Admin: { statusBadge: () => makeElement("span"), isHttpUrl },
    URL,
    console,
  };
  vm.runInNewContext(source, sandbox);
  return sandbox.buildRow;
}

function urlCell(item) {
  const row = loadBuildRow()(item);
  return row.children[2];
}

describe("AdminIdentifiers.buildRow external_url", () => {
  test("an https URL becomes a new-tab link", () => {
    const cell = urlCell({ id: 1, title: "t", external_url: "https://example.org/a" });
    const link = cell.children[0];
    assert.equal(link.tagName, "a");
    assert.equal(link.href, "https://example.org/a");
    assert.equal(link.rel, "noopener noreferrer");
  });

  test("a javascript: URL is shown as plain text, not a link", () => {
    const cell = urlCell({ id: 2, title: "t", external_url: "javascript:alert(1)" });
    assert.equal(cell.children.length, 0);
    assert.equal(cell.textContent, "javascript:alert(1)");
  });

  test("an empty URL shows the em dash", () => {
    const cell = urlCell({ id: 3, title: "t", external_url: "" });
    assert.equal(cell.children.length, 0);
    assert.equal(cell.textContent, "—");
  });
});

describe("AdminIdentifiers Edit in Manuscripts link", () => {
  function actionLinks(item) {
    const row = loadBuildRow()(item);
    return row.children[5].children.filter((child) => child.tagName === "a");
  }

  test("a manuscript row offers the Edit in Manuscripts link", () => {
    const links = actionLinks({
      id: 1, title: "t", external_url: "",
      manuscript_number: "𝔓52", manuscript_title: "", manuscript_location: "",
    });
    assert.equal(links.length, 1);
    assert.equal(links[0].textContent, "Edit in Manuscripts");
    assert.equal(links[0].href, "../manuscripts/index.html");
  });

  test("a non-manuscript row does not", () => {
    const links = actionLinks({
      id: 2, title: "t", external_url: "",
      isbn: "9780000000000", manuscript_number: "", manuscript_title: null,
    });
    assert.equal(links.length, 0);
  });
});

describe("AdminIdentifiers GA number", () => {
  test("a manuscript's number shows under its title", () => {
    const row = loadBuildRow()({ id: 1, external_url: "", manuscript_number: "Invented", manuscript_ga_number: "P52" });
    assert.equal(row.children[1].children[1].textContent, "GA P52");
  });
});

describe("AdminIdentifiers form actions", () => {
  async function run(editingId, publish) {
    const calls = [];
    const sandbox = {
      window: {},
      document: {
        createElement: makeElement,
        addEventListener() {},
        getElementById: () => ({ value: "" }),
      },
      Admin: {
        api: {
          post: async (url, body) => calls.push({ url, body }),
          put: async (url, body) => calls.push({ url, body }),
          get: async () => [],
        },
        publishItem: async (type, id) => calls.push({ url: `publish ${type}/${id}` }),
      },
      URL,
      console,
    };
    vm.runInNewContext(source, sandbox);
    sandbox.editingId = editingId;
    sandbox.els = {
      title: { value: "T" }, externalUrl: { value: "" }, error: { style: {} },
      save: {}, publish: {}, form: { style: {} }, tbody: {}, empty: { style: {} }, tableWrapper: { style: {} },
      typeFilter: { value: "" }, statusFilter: { value: "" }, pager: { style: {} },
      pageLabel: {}, previous: {}, next: {},
    };
    await sandbox.submitForm(publish);
    return calls;
  }

  test("a new record posts its state", async () => {
    assert.equal((await run(null, false))[0].body.published_draft, 0);
    assert.equal((await run(null, true))[0].body.published_draft, 1);
  });

  test("a save of an existing record sends no state, and Publish uses the publish route", async () => {
    const calls = await run(5, true);
    assert.ok(!("published_draft" in calls[0].body));
    assert.equal(calls[1].url, "publish identifiers/5");
  });
});

describe("AdminIdentifiers type column", () => {
  function typeLabel(item) {
    return loadBuildRow()(item).children[3].children[0].textContent;
  }

  test("a site number names its own type", () => {
    assert.equal(typeLabel({ id: 6, mega_jordan_number: "2743" }), "MEGA-Jordan");
    assert.equal(typeLabel({ id: 7, eamena_number: "EAMENA-0000001" }), "EAMENA");
    assert.equal(typeLabel({ id: 8, viaf_number: "1" }), "VIAF");
    assert.equal(typeLabel({ id: 9, chinese_historical_number: "1" }), "Chinese historical");
    assert.equal(typeLabel({ id: 10, trismegistos_number: "1" }), "Trismegistos");
    assert.equal(typeLabel({ id: 11, orcid_id: "1" }), "ORCID");
  });
});

describe("AdminIdentifiers loading on request", () => {
  async function load(type, status) {
    const urls = [];
    const sandbox = {
      window: {},
      document: { addEventListener() {} },
      Admin: { api: { get: async (url) => { urls.push(url); return { items: [], totalPages: 1 }; } } },
      URLSearchParams,
      console,
    };
    vm.runInNewContext(source, sandbox);
    sandbox.els = { typeFilter: { value: type }, statusFilter: { value: status } };
    await sandbox.loadIdentifiers();
    return urls;
  }

  test("no type chosen asks for nothing", async () => {
    assert.deepEqual(await load("", ""), []);
  });

  test("a chosen type asks for one page of its columns", async () => {
    assert.deepEqual(await load("pleiades", "0"), [
      "/identifiers/admin?has=pleiades_number%2Cpleiades_name&page=1&limit=50&published=0",
    ]);
  });
});
