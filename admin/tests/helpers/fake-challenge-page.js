// The fake page that the three challenge page tests run their module against
// (TEST-8). It holds only what those modules use.

const path = require("path");
const { pathToFileURL } = require("url");

function element(tag = "div") {
  const listeners = {};
  return {
    tag,
    children: [],
    style: {},
    value: "",
    textContent: "",
    innerHTML: "",
    disabled: false,
    classList: { add() {}, remove() {} },
    setAttribute() {},
    focus() {},
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    removeChild() {},
    remove() {},
    replaceChildren(...children) { this.children = children; },
    addEventListener(type, handler) {
      listeners[type] = handler;
    },
    fire(type) {
      return listeners[type]?.({ preventDefault() {} });
    },
  };
}

/** @returns {Array} the element and all that it holds */
function tree(node) {
  return [node, ...node.children.flatMap(tree)];
}

let loads = 0;

/**
 * Set the globals of a challenge page, import a page module and run it.
 * @param {string} moduleName file name in admin/debate/
 * @param {{kind?: string, api?: object, search?: string}} [options]
 * @returns {Promise<{byId: function, all: function, calls: Array}>}
 */
async function runPage(moduleName, { kind = "popular", api = {}, search = "?id=7" } = {}) {
  const ids = new Map();
  const roots = [];
  const calls = [];
  let start;
  const byId = (id) => {
    const made = roots.flatMap(tree).find((node) => node.id === id);
    if (made) return made;
    if (!ids.has(id)) ids.set(id, Object.assign(element(), { id }));
    const node = ids.get(id);
    if (!roots.includes(node)) roots.push(node);
    return node;
  };
  const panel = { mount: () => ({ getValue: () => ({}), getSelectedIds: () => [] }) };
  const record = (method) => async (url, body) => {
    calls.push({ method, url, body });
    if (api[method] instanceof Error) throw api[method];
    return api[method];
  };

  Object.assign(globalThis, {
    document: {
      body: { dataset: { challengeType: kind } },
      getElementById: byId,
      createElement: element,
      querySelector: () => byId("sidebar"),
      addEventListener(type, handler) {
        if (type === "DOMContentLoaded") start = handler;
      },
    },
    window: { location: { search, href: "" } },
    Admin: {
      api: { get: record("get"), put: record("put"), post: record("post"), del: record("del") },
      statusBadge: () => element("span"),
      publishItem: async (type, id) => { calls.push({ method: "publish", url: `${type}/${id}` }); },
      unpublishItem: async (type, id) => { calls.push({ method: "unpublish", url: `${type}/${id}` }); },
    },
    AdminAuth: { requireSession: async () => true },
    AdminLayout: { injectSidebar() {}, pinEditorActions() {} },
    AdminImagePicker: panel,
    AdminMlaSources: panel,
    AdminFigureCaptions: panel,
    AdminInsertImage: { wire() {}, wireRichText() {} },
    AdminShortcodeHelp: { mountFormattingReference() {} },
    AdminEditorUtils: {
      wireAutoSlug() {},
      mountFigureCaptionsPanel() {},
      mountRichTextEditor(element, opts = {}) {
        let value = opts.value ?? { version: 1, blocks: [] };
        const handle = {
          getValue: () => value,
          setValue(next) { value = next; },
        };
        element.richTextEditor = handle;
        return handle;
      },
    },
  });

  const url = pathToFileURL(path.resolve(__dirname, "..", "..", "debate", moduleName));
  loads += 1;
  await import(`${url}?load=${loads}`);
  await start();
  return { byId, all: () => roots.flatMap(tree), calls };
}

module.exports = { runPage };
