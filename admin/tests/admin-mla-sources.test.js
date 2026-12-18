// AdminMlaSources smoke tests — uses node:test + node:assert.
// Runs the real admin-mla-sources.js in a VM context against a small hand-built
// fake DOM (TEST-8), so the blank-save guard runs the way the admin reaches it.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const panelPath = path.resolve(__dirname, "..", "assets", "js", "admin-mla-sources.js");
const panelSource = fs.readFileSync(panelPath, "utf8");

// ── Minimal fake DOM ──────────────────────────────────────────────────────

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.listeners = {};
    this.dataset = {};
    this.style = {};
    this.className = "";
    this.value = "";
    this.hidden = false;
    this.disabled = false;
    this._text = "";
  }

  get textContent() {
    return this._text;
  }

  // Clearing text also drops child nodes, as the panel relies on it to reset lists.
  set textContent(text) {
    this._text = String(text);
    if (this._text === "") this.children = [];
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  addEventListener(type, listener) {
    (this.listeners[type] ||= []).push(listener);
  }

  setAttribute() {}

  click() {
    const event = { target: this };
    return Promise.all((this.listeners.click || []).map((listener) => listener(event)));
  }
}

function findAll(node, predicate, found = []) {
  if (predicate(node)) found.push(node);
  node.children.forEach((child) => findAll(child, predicate, found));
  return found;
}

function findOne(node, predicate) {
  const [match] = findAll(node, predicate);
  assert.ok(match, "expected element not found in the fake DOM");
  return match;
}

const byText = (text) => (el) => el.textContent === text;
const byClass = (name) => (el) => el.className.split(" ").includes(name);

// Lets the panel's initial catalog load finish; the stub resolves in microtasks.
const flush = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Load the real panel into a sandbox with a stub Admin.api and mount it into
 * a fake container. Stub calls are recorded on `calls`.
 */
function loadPanel(catalog = [], refusal = null) {
  const calls = { get: 0, post: [], put: [], del: [] };
  const Admin = {
    api: {
      get: async () => {
        calls.get += 1;
        return catalog;
      },
      del: async (url) => {
        calls.del.push(url);
        if (refusal) throw new Error(refusal);
      },
      put: async (url, body) => {
        calls.put.push({ url, body });
        return { id: 3, ...body };
      },
      post: async (url, body) => {
        calls.post.push({ url, body });
        return { id: 7, ...body };
      },
    },
  };

  const sandbox = {
    window: {},
    document: { createElement: (tagName) => new FakeElement(tagName) },
    Element: FakeElement,
    Admin,
    confirm: () => true,
    console,
  };
  vm.runInNewContext(panelSource, sandbox);

  return { AdminMlaSources: sandbox.window.AdminMlaSources, calls };
}

/** Mount the panel and open its "Add new source" form. */
async function openNewForm() {
  const { AdminMlaSources, calls } = loadPanel();
  const container = new FakeElement("div");
  const panel = AdminMlaSources.mount(container, { initialSourceIds: [] });
  await flush();
  findOne(container, byText("+ Add new source")).click();
  return { container, panel, calls, saveBtn: findOne(container, byText("Create & Attach")) };
}

/** Mount the panel with one attached source and press its Edit button. */
async function openEditForm(source) {
  const { AdminMlaSources, calls } = loadPanel([source]);
  const container = new FakeElement("div");
  AdminMlaSources.mount(container, { initialSourceIds: [source.id] });
  await flush();
  // The list delegates its clicks, so the target answers the two closest() calls.
  const item = { dataset: { sourceId: String(source.id) } };
  const button = { dataset: { action: "edit" }, closest: () => item };
  findOne(container, byClass("amla-panel__list")).listeners.click[0]({ target: { closest: () => button } });
  return { container, calls, saveBtn: findOne(container, byText("Save Changes")) };
}

describe("AdminMlaSources.mount", () => {
  test("mounts into a DOM element and refuses any other container", () => {
    const { AdminMlaSources } = loadPanel();
    assert.throws(() => AdminMlaSources.mount({}), /requires a DOM element container/);
  });
});

describe("AdminMlaSources save guard", () => {
  test("blank create shows the reason and sends no request", async () => {
    const { container, calls, saveBtn } = await openNewForm();

    await saveBtn.click();

    const status = findOne(container, byClass("amla-panel__status"));
    assert.equal(status.textContent, "Enter at least one field before saving.");
    assert.ok(status.className.includes("amla-panel__status--error"));
    assert.deepEqual(calls.post, []);
    assert.equal(saveBtn.disabled, false);
  });

  test("whitespace-only fields count as blank", async () => {
    const { container, calls, saveBtn } = await openNewForm();
    findAll(container, (el) => el.tagName === "INPUT").forEach((input) => {
      input.value = "   ";
    });

    await saveBtn.click();

    assert.equal(findOne(container, byClass("amla-panel__status")).textContent, "Enter at least one field before saving.");
    assert.deepEqual(calls.post, []);
  });

  test("text stored under a kind that is not on screen lets an edit save", async () => {
    const { container, calls, saveBtn } = await openEditForm({ id: 3, mla_book_title: "Book", mla_website_title: "Site" });
    findAll(container, (el) => el.tagName === "INPUT").forEach((input) => {
      input.value = "";
    });

    await saveBtn.click();

    assert.equal(calls.put.length, 1);
    assert.equal(calls.put[0].body.mla_book_title, null);
    assert.equal("mla_website_title" in calls.put[0].body, false);
  });

  test("an edit that leaves no text anywhere is refused", async () => {
    const { container, calls, saveBtn } = await openEditForm({ id: 3, mla_book_title: "Book" });
    findAll(container, (el) => el.tagName === "INPUT").forEach((input) => {
      input.value = "";
    });

    await saveBtn.click();

    assert.equal(findOne(container, byClass("amla-panel__status")).textContent, "Enter at least one field before saving.");
    assert.deepEqual(calls.put, []);
  });

  test("one filled field posts the trimmed value and attaches the new source", async () => {
    const { container, panel, calls, saveBtn } = await openNewForm();
    const [authorInput] = findAll(container, (el) => el.tagName === "INPUT");
    authorInput.value = "  Smith  ";

    await saveBtn.click();

    assert.equal(calls.post.length, 1);
    assert.equal(calls.post[0].url, "/sources");
    assert.equal(calls.post[0].body.mla_website_author, "Smith");
    assert.deepEqual(panel.getSelectedIds(), [7]);
  });
});

describe("Delete source", () => {
  async function chooseAndDelete(refusal) {
    const { AdminMlaSources, calls } = loadPanel([{ id: 4, mla_book_title: "Book" }], refusal);
    const container = new FakeElement("div");
    AdminMlaSources.mount(container, { initialSourceIds: [] });
    await flush();
    const select = findOne(container, byClass("amla-panel__attach-select"));
    select.value = "4";
    await findOne(container, byText("Delete source")).click();
    return { calls, select, status: findOne(container, (el) => el.className.startsWith("amla-panel__status")) };
  }

  test("removes the chosen source from the list", async () => {
    const { calls, select } = await chooseAndDelete(null);
    assert.deepEqual(calls.del, ["/sources/4"]);
    assert.equal(select.children.length, 1);
  });

  test("shows the refusal of a cited source and keeps it", async () => {
    const { select, status } = await chooseAndDelete("This source is still cited.");
    assert.equal(status.textContent, "This source is still cited.");
    assert.equal(select.children.length, 1 + 1);
  });
});
