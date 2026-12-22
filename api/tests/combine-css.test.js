const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { run } = require("../scripts/combine-css");

function makeSite(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "combine-css-"));
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, "frontend", name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return root;
}

const read = (root, name) => fs.readFileSync(path.join(root, "frontend", name), "utf8");

test("joins a run of links in order and keeps the media link apart", (t) => {
  const root = makeSite({
    "assets/css/base/a.css": '/* note */ a { src: url("../../fonts/x.woff2"); }',
    "assets/css/b.css": "b { color: red; }",
    "assets/css/print.css": "p {}",
    "page.html": [
      '<link rel="stylesheet" href="/assets/css/base/a.css" />',
      "<!-- note -->",
      '<link\n  rel="stylesheet"\n  href="/assets/css/b.css"\n/>',
      '<link rel="stylesheet" href="/assets/css/print.css" media="print" />',
    ].join("\n"),
  });
  t.after(() => fs.rmSync(root, { recursive: true }));

  assert.equal(run(root).changed, 1);
  const html = read(root, "page.html");
  const links = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(links.length, 2);
  assert.match(links[0], /^\/assets\/css\/bundle\/[0-9a-f]{12}\.css$/);
  assert.equal(links[1], "/assets/css/print.css");

  const css = read(root, links[0]);
  assert.ok(css.indexOf("a {") < css.indexOf("b {"));
  assert.ok(css.includes('url("/assets/fonts/x.woff2")'));
  assert.ok(!css.includes("note"));
  assert.equal(run(root).changed, 0);
});

test("a missing stylesheet throws and leaves the page as it was", (t) => {
  const page =
    '<link rel="stylesheet" href="/assets/css/a.css" /><link rel="stylesheet" href="/assets/css/gone.css" />';
  const root = makeSite({ "assets/css/a.css": "a {}", "page.html": page });
  t.after(() => fs.rmSync(root, { recursive: true }));

  assert.throws(() => run(root), /ENOENT/);
  assert.equal(read(root, "page.html"), page);
});
