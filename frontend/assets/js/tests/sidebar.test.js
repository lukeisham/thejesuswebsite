// Smoke test of assets/js/sidebar.js against a fake DOM.

import test from "node:test";
import assert from "node:assert/strict";

const element = (tag) => ({
  tag,
  children: [],
  className: "",
  textContent: "",
  attributes: {},
  classes: [],
  classList: {
    add(name) { this.owner.classes.push(name); },
    remove(name) { this.owner.classes = this.owner.classes.filter((c) => c !== name); },
  },
  setAttribute(name, value) { this.attributes[name] = value; },
  getAttribute(name) { return this.attributes[name] ?? null; },
  appendChild(node) { this.children.push(node); return node; },
  querySelector(selector) {
    return this.children.find((child) => child.className.split(" ").includes(selector.slice(1))) ?? null;
  },
});

const create = (tag) => {
  const node = element(tag);
  node.classList.owner = node;
  return node;
};

const nav = create("ul");
let hasNav = true;

globalThis.window = { location: { pathname: "/admin/", origin: "http://localhost" } };
// The module's own page start waits for an event that never fires here.
globalThis.document = {
  createElement: create,
  addEventListener() {},
  querySelector: () => (hasNav ? nav : null),
  querySelectorAll: () => nav.children.flatMap((item) => item.children),
};
const { initSidebar } = await import("../sidebar.js");

test("two calls add one Admin item, last in the menu, with its link marked", () => {
  nav.appendChild(create("li"));
  initSidebar();
  initSidebar();

  assert.equal(nav.children.length, 2);
  const item = nav.children.at(-1);
  assert.equal(item.className, "nav-item nav-item--admin");
  const [link] = item.children;
  assert.equal(link.getAttribute("href"), "/admin/");
  assert.equal(link.textContent, "Admin");
  assert.ok(link.classes.includes("nav-item--active"));
});

test("a call after the address changes moves the mark", () => {
  const essays = create("a");
  essays.setAttribute("href", "/contextual-essays/");
  const item = create("li");
  item.appendChild(essays);
  nav.appendChild(item);
  window.location.pathname = "/contextual-essays/";
  initSidebar();

  const marked = nav.children.flatMap((li) => li.children).filter((a) => a.classes.includes("nav-item--active"));
  assert.deepEqual(marked, [essays]);
});

test("a page with data-nav marks that link, not the one of its parent path", () => {
  nav.children.length = 0;
  const links = ["/evidence/", "/evidence/search.html"].map((href) => {
    const link = create("a");
    link.setAttribute("href", href);
    const item = create("li");
    item.appendChild(link);
    nav.appendChild(item);
    return link;
  });
  const marked = () => links.filter((a) => a.classes.includes("nav-item--active"));
  window.location.pathname = "/evidence/list.html";

  initSidebar();
  assert.deepEqual(marked(), [links[0]]);

  document.body = { dataset: { nav: "/evidence/search.html" } };
  initSidebar();
  assert.deepEqual(marked(), [links[1]]);
  delete document.body;
});

test("a page with no sidebar gets no item and no error", () => {
  hasNav = false;
  nav.children.length = 0;
  initSidebar();
  assert.equal(nav.children.length, 0);
});
