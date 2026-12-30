const { test } = require("node:test");
const assert = require("node:assert/strict");

const made = [];
const node = () => {
  const el = {
    children: [], handlers: {}, disabled: false, value: "",
    append(child) { this.children.push(child); },
    addEventListener(type, fn) { this.handlers[type] = fn; },
  };
  made.push(el);
  return el;
};
const byId = new Map();
const toasts = [];
const editor = { isEmpty: () => false, getValue: () => ({ version: 1, blocks: [] }), setValue() {} };
global.document = { createElement: node, getElementById: (id) => byId.get(id) };
global.window = {
  addEventListener() {},
  showToast: (message, type) => toasts.push([type, message]),
  AdminFormBuilder: {
    addRichTextField: () => ({ richTextEditor: editor }),
    addTextarea: (box, { id, value }) => byId.set(id, Object.assign(node(), { value: value ?? "" })),
  },
  Admin: { api: { get: async () => [], put: async () => { throw new Error("Server says no"); } } },
};

const { mount, textPayload } = require("../assets/js/admin-witness-texts.js");

test("a text needs words, a source and a formatting statement", () => {
  assert.ok(textPayload({ isEmpty: () => true }, "a", "b").error);
  assert.ok(textPayload(editor, " ", "b").error);
  assert.ok(textPayload(editor, "a", "").error);
  assert.deepEqual(textPayload(editor, " a ", "b").data, { body: '{"version":1,"blocks":[]}', source_note: "a", format_note: "b" });
});

test("both texts load, and a failed save is reported", async () => {
  await mount(node(), 3);
  assert.match(byId.get("witness-text-passage-format").value, /^I added/);
  byId.get("witness-text-full-source").value = "A book";
  const save = made.filter((el) => el.textContent === "Save text")[1];
  await save.handlers.click();
  assert.deepEqual(toasts.at(-1), ["error", "Full work was not saved: Server says no"]);
  assert.equal(save.disabled, false);
});
