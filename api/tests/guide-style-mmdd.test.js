// Guide test for setup/STYLE_GUIDE/mmdd.md (§15). The admin repeats the public
// scene styles (app law 1), so this fails when the two drift apart.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
const jsIn = (dir) => fs.readdirSync(path.join(REPO, dir)).filter((f) => f.endsWith(".js")).map((f) => `${dir}/${f}`);

const GUIDE = "setup/STYLE_GUIDE/mmdd.md";
const PUBLIC_TOKENS = "frontend/assets/css/base/variables.css";
const ADMIN_TOKENS = "admin/assets/css/admin-diagrams/mmdd-tokens.css";
const ADMIN_CSS = "admin/assets/css/admin-diagrams/mmdd-canvas.css";
const SCENE_CSS = ["frontend/assets/css/pages/mmdd/mmdd-scene.css", "frontend/assets/css/pages/mmdd/mmdd-flow.css"];

const css = (file) => read(file).replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = (file) =>
  new Map([...css(file).matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].replace(/\s+/g, " ").trim().toLowerCase()]));
const classes = (file) => new Set([...css(file).matchAll(/\.(mmdd-[\w-]+)/g)].map((m) => m[1]));

test("§15: each admin token equals the public one", () => {
  const publicTokens = tokens(PUBLIC_TOKENS);
  const admin = tokens(ADMIN_TOKENS);
  assert.ok(admin.size > 20, `the scan found too few tokens in ${ADMIN_TOKENS}`);
  for (const [name, value] of admin) {
    assert.equal(value, publicTokens.get(name), `${GUIDE} §15: ${ADMIN_TOKENS} ${name} differs from ${PUBLIC_TOKENS}.`);
  }
});

test("§15: the admin styles every public scene class", () => {
  const admin = classes(ADMIN_CSS);
  const missing = SCENE_CSS.flatMap((file) => [...classes(file)].filter((name) => !admin.has(name)));
  assert.deepEqual(missing, [], `${GUIDE} §15: ${ADMIN_CSS} lacks these classes.`);
});

test("§15.2 and §15.9: the style names and limits equal the upload check", () => {
  const { STYLES, SHAPE_FIELDS, MAX_LAYERS, MAX_SHAPES, MAX_BYTES } = require("../lib/mmdd-artwork");
  const guide = read(GUIDE);
  for (const style of STYLES) {
    assert.ok(guide.includes(`| \`${style}\` |`), `${GUIDE} §15.2: no row for ${style}.`);
    assert.ok(classes(SCENE_CSS[0]).has(`mmdd-shape--${style}`) || style === "line", `${GUIDE} §15.2: ${SCENE_CSS[0]} has no ${style}.`);
  }
  for (const type of Object.keys(SHAPE_FIELDS)) assert.ok(guide.includes(`| \`${type}\` |`), `${GUIDE} §15.9: no row for ${type}.`);
  assert.ok(
    guide.includes(`At most ${MAX_LAYERS} layers, ${MAX_SHAPES} shapes and ${MAX_BYTES / 1024} KB`),
    `${GUIDE} §15.9: the limits differ from api/lib/mmdd-artwork.js.`,
  );
});

test("§15.52: the guide names each reference file, and each named file exists", () => {
  const folder = "setup/STYLE_GUIDE/mmdd-reference";
  const section = read(GUIDE).split("### §15.52")[1].split("\n### ")[0];
  const named = new Set([...section.matchAll(/[\w-]+\.(?:jpg|mjs)/g)].map((m) => m[0]));
  const present = fs.readdirSync(path.join(REPO, folder)).filter((f) => !f.startsWith("."));
  assert.ok(present.length > 0, `the scan found no file in ${folder}`);
  assert.deepEqual([...named].sort(), present.sort(), `${GUIDE} §15.52 and ${folder} name different files.`);
});
