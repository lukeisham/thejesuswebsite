// Response edit page (admin/debate/edit-[id].html): what the challenge picker
// holds after the challenge list loads or fails. Runs the real block of the
// page script against a small fake DOM (TEST-8).
// Run with: node --test admin/tests/debate-edit-page.test.js

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.resolve(__dirname, "..", "debate", "edit-[id].html"), "utf8");
// From the lookup of the picker to the next field lookup.
const block = html.match(/var challengeSelect =[\s\S]*?(?=var titleInput)/)?.[0];

const AsyncFunction = (async () => {}).constructor;

/** Fill a picker that starts with the "None" option, as the page builds it. */
async function fillPicker(currentId, getAllChallenges) {
  assert.ok(block, "The challenge picker block was not found in the page.");
  const options = [{ value: "", selected: false }];
  const select = {
    getAttribute: () => currentId,
    appendChild: (option) => options.push(option),
  };
  const document = {
    getElementById: () => select,
    createElement: () => ({ selected: false }),
  };
  const formError = { textContent: "", style: { display: "none" } };
  await new AsyncFunction("document", "Admin", "formError", "console", block)(
    document,
    { getAllChallenges },
    formError,
    { warn() {} },
  );
  // A select with no selected option shows its first one.
  const value = (options.find((o) => o.selected) ?? options[0]).value;
  return { value: String(value), formError };
}

const failing = async () => {
  throw new Error("Request failed (500)");
};

test("a loaded list selects the stored challenge and shows no error", async () => {
  const { value, formError } = await fillPicker("2", async () => [{ id: 1 }, { id: 2 }]);
  assert.equal(value, "2");
  assert.equal(formError.style.display, "none");
});

test("a failed list keeps the stored challenge and shows the error", async () => {
  const { value, formError } = await fillPicker("2", failing);
  assert.equal(value, "2");
  assert.equal(formError.style.display, "block");
  assert.match(formError.textContent, /challenge list.*500/);
});

test("a failed list leaves a response with no challenge on None", async () => {
  const { value } = await fillPicker("", failing);
  assert.equal(value, "");
});
