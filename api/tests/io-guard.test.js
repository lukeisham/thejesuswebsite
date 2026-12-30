const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { format } = require("node:util");
const { safeReadFile, safeWriteFile } = require("../lib/io-guard");

test("a written file is read back", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "io-guard-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "page.html");
  assert.deepEqual(safeWriteFile(file, "text"), { ok: true });
  assert.deepEqual(safeReadFile(file), { ok: true, data: "text" });
});

test("a failed read logs the whole path, format characters included", (t) => {
  const log = t.mock.method(console, "error", () => {});
  const file = path.join(os.tmpdir(), "io-guard-missing", "100%s.html");
  assert.deepEqual(safeReadFile(file), { ok: false, code: "E-PERSIST-012" });
  const line = format(...log.mock.calls[0].arguments);
  assert.ok(line.startsWith(`Failed to read "${file}": ENOENT`), line);
});
