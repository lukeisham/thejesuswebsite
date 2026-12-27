// AdminLayout tests — uses node:test + node:assert.
// Loads the real admin-layout.js source into a sandboxed VM context with a
// minimal fake DOM.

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
    console: {
      warn: function (msg) {
        warnings.push(msg);
      },
      error: function () {},
    },
  };
  vm.runInNewContext(layoutSource, sandbox);
  return { AdminLayout: sandbox.window.AdminLayout, warnings };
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

// ── injectSidebar ─────────────────────────────────────────────────────────

describe("AdminLayout.injectSidebar", () => {
  const SECTIONS = [
    "evidence", "collections", "resources", "pictures", "wikipedia", "essays", "debate",
    "historiography", "blog", "identifiers", "news", "settings",
    "dashboard", "analytics", "performance", "popular-challenges", "academic-challenges",
  ];

  SECTIONS.forEach(function (section) {
    test("marks only the " + section + " nav item active", () => {
      var { AdminLayout } = makeSandbox();
      var parent = makeParent();
      var nav = AdminLayout.injectSidebar(parent, section);

      var navList = nav.children.find(function (c) {
        return c.className === "admin-sidebar__nav";
      });

      var activeLinks = navList.children.filter(function (a) {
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
      const hrefs = list.children.map((a) => a.href);
      assert.equal(hrefs[0], root + "index.html");
      assert.ok(hrefs.includes(root + "debate/popular-challenges/index.html"));
      assert.equal(bottom.children[0].href, root + "auth/login.html");
    });
  }

  test("Pictures sits after Resources and links to the Pictures page", () => {
    var { AdminLayout } = makeSandbox();
    var nav = AdminLayout.injectSidebar(makeParent(), "pictures");
    var navList = nav.children.find(function (c) {
      return c.className === "admin-sidebar__nav";
    });
    var labels = navList.children.map(function (a) {
      return linkText(a).trim().replace(/^\S+\s+/, "");
    });
    var picturesIndex = labels.indexOf("Pictures");
    assert.notEqual(picturesIndex, -1);
    assert.equal(labels[picturesIndex - 1], "Resources");
    assert.equal(navList.children[picturesIndex].href, "/admin/pictures/index.html");
    assert.match(
      navList.children[picturesIndex].className,
      /admin-sidebar__link--active/,
    );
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
