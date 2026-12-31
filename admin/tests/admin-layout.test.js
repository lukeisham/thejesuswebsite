// admin-layout.js is a classic script that puts AdminLayout on window, not a
// module, so the real source runs in a VM context against a fake DOM.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const layoutPath = path.resolve(
  __dirname,
  "..",
  "assets",
  "js",
  "admin-layout.js",
);
const layoutSource = fs.readFileSync(layoutPath, "utf8");

// ── Minimal fake DOM ──────────────────────────────────────────────────────

function makeElement(tag) {
  return {
    tag: tag,
    className: "",
    href: "",
    textContent: "",
    attrs: {},
    children: [],
    setAttribute: function (name, value) {
      this.attrs[name] = value;
    },
    appendChild: function (child) {
      this.children.push(child);
      return child;
    },
    append: function (...added) {
      for (const child of added) {
        const from = child.parentElement;
        if (from) from.children.splice(from.children.indexOf(child), 1);
        child.parentElement = this;
        this.children.push(child);
      }
    },
  };
}

// A shell element holding only the page's <main>.
function makeParent() {
  const main = makeElement("main");
  return {
    main,
    children: [main],
    get firstChild() {
      return this.children[0];
    },
    querySelector: () => main,
    insertBefore(child, before) {
      this.children.splice(this.children.indexOf(before), 0, child);
    },
  };
}

function makeSandbox(root = "/admin/") {
  var warnings = [];
  var fakeDocument = {
    currentScript: { src: "http://localhost" + root + "assets/js/admin-layout.js" },
    createElement: function (tag) {
      return makeElement(tag);
    },
    createTextNode: function (text) {
      return { nodeType: "text", textContent: text };
    },
  };
  var sandbox = {
    window: {},
    URL: URL,
    document: fakeDocument,
    ResizeObserver: class {
      observe() {}
    },
    console: {
      warn: function (msg) {
        warnings.push(msg);
      },
      error: function () {},
    },
  };
  vm.runInNewContext(layoutSource, sandbox);
  return { AdminLayout: sandbox.window.AdminLayout, warnings, sandbox };
}

// Flatten a built <a> element's rendered text (icon span text + trailing
// text node) into a single readable string for assertions.
function linkText(a) {
  return a.children
    .map(function (c) {
      return c.textContent;
    })
    .join("");
}

// The menu links in reading order, out of their folding groups.
function menuLinks(navList) {
  return navList.children.flatMap((c) =>
    c.tag === "details" ? c.children.filter((a) => a.tag === "a") : [c],
  );
}

// ── injectSidebar ─────────────────────────────────────────────────────────

describe("AdminLayout.injectSidebar", () => {
  const SECTIONS = [
    "evidence", "collections", "resources", "pictures", "wikipedia", "essays", "debate",
    "historiography", "blog", "identifiers", "news", "settings",
    "dashboard", "analytics", "performance", "popular-challenges", "academic-challenges",
    "sites", "witnesses", "apologetics", "world-events", "manuscripts", "arbor", "timeline",
    "maps", "mmdd", "pages",
  ];

  SECTIONS.forEach(function (section) {
    test("marks only the " + section + " nav item active", () => {
      var { AdminLayout } = makeSandbox();
      var parent = makeParent();
      var nav = AdminLayout.injectSidebar(parent, section);

      var navList = nav.children.find(function (c) {
        return c.className === "admin-sidebar__nav";
      });

      var activeLinks = menuLinks(navList).filter(function (a) {
        return a.className.indexOf("admin-sidebar__link--active") !== -1;
      });

      assert.equal(activeLinks.length, 1);
      assert.equal(linkText(activeLinks[0]).trim().length > 0, true);
    });
  });

  for (const root of ["/admin/", "/"]) {
    test("links resolve from the admin folder at " + root, () => {
      const { AdminLayout } = makeSandbox(root);
      const nav = AdminLayout.injectSidebar(makeParent(), "evidence");
      const [, list, bottom] = nav.children;
      const hrefs = menuLinks(list).map((a) => a.href);
      assert.equal(hrefs[0], root + "index.html");
      assert.ok(hrefs.includes(root + "debate/popular-challenges/index.html"));
      assert.equal(bottom.children[0].href, root + "auth/login.html");
    });
  }

  test("only the group of the current page is open", () => {
    const { AdminLayout } = makeSandbox();
    const nav = AdminLayout.injectSidebar(makeParent(), "wikipedia");
    const groups = nav.children[1].children.filter((c) => c.tag === "details");
    assert.deepEqual(
      groups.map((g) => [g.children[0].textContent, Boolean(g.open)]),
      [["Evidence", false], ["Debate", true], ["Resources", false], ["News", false], ["Site", false], ["Admin", false]],
    );
  });

  test("the menu follows the public site's order", () => {
    const { AdminLayout } = makeSandbox();
    const nav = AdminLayout.injectSidebar(makeParent(), "dashboard");
    const tops = nav.children[1].children.map((c) =>
      c.tag === "details" ? c.children[0].textContent : linkText(c).trim().replace(/^\S+\s+/, ""),
    );
    assert.deepEqual(tops, [
      "Dashboard", "Evidence", "Essays", "Debate", "Resources", "Collections", "News", "Site", "Admin",
    ]);
  });

  test("warns and returns null when parentEl is missing", () => {
    var { AdminLayout, warnings } = makeSandbox();
    var result = AdminLayout.injectSidebar(null, "evidence");
    assert.equal(result, null);
    assert.equal(warnings.length, 1);
  });
});

// ── injectTopbar ──────────────────────────────────────────────────────────

describe("AdminLayout.injectTopbar", () => {
  test("renders title and back link href/text", () => {
    var { AdminLayout } = makeSandbox();
    var parent = makeParent();
    var header = AdminLayout.injectTopbar(
      parent,
      "Edit Evidence",
      "index.html",
      "Evidence",
    );

    var title = header.children.find((c) => c.className === "admin-topbar__title");
    var actions = header.children.find((c) => c.className === "admin-topbar__actions");
    var backLink = actions.children[0];

    assert.equal(title.textContent, "Edit Evidence");
    assert.equal(backLink.href, "index.html");
    assert.equal(backLink.textContent, "← Back to Evidence");
  });

  test("places the sidebar ahead of a topbar that the page already holds", () => {
    const { AdminLayout } = makeSandbox();
    const parent = makeParent();
    const ownTopbar = makeElement("header");
    parent.children.unshift(ownTopbar);
    const nav = AdminLayout.injectSidebar(parent, "news");
    assert.deepEqual(parent.children, [nav, ownTopbar, parent.main]);
  });

  test("places the sidebar, then the topbar, ahead of <main>", () => {
    const { AdminLayout } = makeSandbox();
    const parent = makeParent();
    const nav = AdminLayout.injectSidebar(parent, "news");
    const header = AdminLayout.injectTopbar(parent, "News Articles");
    assert.deepEqual(parent.children, [nav, header, parent.main]);
  });

  test("renders a link action and a button action, with no back link", () => {
    const { AdminLayout } = makeSandbox();
    const header = AdminLayout.injectTopbar(makeParent(), "Blog Posts", null, null, [
      { label: "+ New Post", href: "new.html", variant: "primary" },
      { label: "Delete All", id: "btn-delete-all", variant: "danger" },
    ]);
    const [link, button] = header.children[1].children;
    assert.deepEqual(
      [link.tag, link.href, link.textContent],
      ["a", "new.html", "+ New Post"],
    );
    assert.deepEqual(
      [button.tag, button.type, button.id, button.className],
      ["button", "button", "btn-delete-all", "admin-btn admin-btn--sm admin-btn--danger"],
    );
  });

  test("warns and returns null when parentEl is missing", () => {
    var { AdminLayout, warnings } = makeSandbox();
    var result = AdminLayout.injectTopbar(null, "Edit Blog Post", "index.html", "Blog");
    assert.equal(result, null);
    assert.equal(warnings.length, 1);
  });
});

// ── pinEditorActions ──────────────────────────────────────────────────────

// Only what pinEditorActions reads: a shell, its top bar and <main>, and an
// action row whose buttons move.
function makeNode(children = []) {
  const node = {
    children: [],
    classes: [],
    classList: { add: (name) => node.classes.push(name) },
    append(...added) {
      for (const child of added) {
        const from = child.parentElement;
        if (from) from.children.splice(from.children.indexOf(child), 1);
        child.parentElement = node;
        node.children.push(child);
      }
    },
    prepend(child) {
      child.parentElement = node;
      node.children.unshift(child);
    },
    remove() {
      node.parentElement.children.splice(node.parentElement.children.indexOf(node), 1);
    },
    querySelectorAll: () => node.children,
  };
  node.append(...children);
  return node;
}

function makeEditor() {
  const [save, publish, error, status] = [makeNode(), makeNode(), makeNode(), makeNode()];
  const row = makeNode([save, publish]);
  const bar = makeNode();
  const main = makeNode([error, row, status]);
  main.querySelector = () => main.children.find((c) => c.className === "admin-form-messages");
  const shell = makeNode([bar, main]);
  shell.querySelector = (selector) => (selector === "main" ? main : bar);
  save.closest = () => shell;
  return { save, publish, error, status, bar, main, shell };
}

describe("AdminLayout.pinEditorActions", () => {
  test("publishes the height of the messages for the sticky bars below them", () => {
    const { AdminLayout, sandbox } = makeSandbox();
    let report;
    let observed;
    sandbox.ResizeObserver = class {
      constructor(callback) { report = callback; }
      observe(target) { observed = target; }
    };
    const e = makeEditor();
    const set = [];
    e.main.style = { setProperty: (name, value) => set.push([name, value]) };
    AdminLayout.pinEditorActions(e.save, [e.error]);
    report([{ borderBoxSize: [{ blockSize: 70 }] }]);
    assert.equal(observed, e.main.children[0]);
    assert.deepEqual(set, [["--admin-form-messages-height", "70px"]]);
  });

  test("moves the buttons to the top bar and the messages above the form", () => {
    const { AdminLayout } = makeSandbox();
    const e = makeEditor();
    AdminLayout.pinEditorActions(e.save, [e.error, e.status]);
    assert.deepEqual(e.shell.classes, ["admin-shell--pinned"]);
    assert.deepEqual(e.bar.children, [e.save, e.publish]);
    assert.deepEqual(e.save.classes, ["admin-btn--sm"]);
    assert.equal(e.main.children.length, 1);
    assert.deepEqual(e.main.children[0].children, [e.error, e.status]);
  });

  test("leaves buttons that are already in the top bar", () => {
    const { AdminLayout } = makeSandbox();
    const e = makeEditor();
    AdminLayout.pinEditorActions(e.save);
    AdminLayout.pinEditorActions(e.save, [e.error]);
    assert.deepEqual(e.bar.children, [e.save, e.publish]);
  });

  test("warns when there is no button", () => {
    const { AdminLayout, warnings } = makeSandbox();
    AdminLayout.pinEditorActions(null);
    assert.equal(warnings.length, 1);
  });
});
