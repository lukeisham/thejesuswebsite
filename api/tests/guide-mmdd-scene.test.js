// Guide test for setup/ARCHITECTURE/mmdd-scene.md (TEST-10).

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
const jsIn = (dir) => fs.readdirSync(path.join(REPO, dir)).filter((f) => f.endsWith(".js")).map((f) => `${dir}/${f}`);

const GUIDE = "setup/ARCHITECTURE/mmdd-scene.md";
const DIR = "frontend/assets/js/mmdd/scene";
const FILES = jsIn(DIR);

test("row 1: a scene module imports only scene modules", () => {
  assert.ok(FILES.length >= 10, `the scan found too few files in ${DIR}`);
  const breaks = FILES.flatMap((file) =>
    [...read(file).matchAll(/(?:^import\s[^;]*?from\s+|^export\s[^;]*?from\s+|import\()["']([^"']+)["']/gm)]
      .filter((m) => !/^\.\/[\w-]+\.js$/.test(m[1]))
      .map((m) => `${file}: ${m[1]}`),
  );
  assert.deepEqual(breaks, [], `Row 1: see ${GUIDE}.`);
});

test("rows 2 and 3: no innerHTML, and no call that saves", () => {
  const breaks = FILES.filter((file) => /innerHTML|insertAdjacentHTML|fetch\(|placeNode/.test(read(file)));
  assert.deepEqual(breaks, [], `Rows 2 and 3: see ${GUIDE}.`);
});

test("row 4: the guide and the code hold the same diagram limit", () => {
  const limit = read(`${DIR}/mmdd-world.js`).match(/MAX_DIAGRAMS = (\d+)/)?.[1];
  assert.ok(limit && read(GUIDE).includes(`\`MAX_DIAGRAMS\` (${limit})`), `Row 4: see ${GUIDE}.`);
});
