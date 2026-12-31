// Guide test for setup/ARCHITECTURE/diagram-pictures.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createSchemaDb } = require("./helpers/db");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/diagram-pictures.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

// ── Row 3: each diagram picture page offers the full-screen view ────────────

describe(`${GUIDE} row 3: each diagram picture page offers the full-screen view`, () => {
  const root = "frontend/evidence";
  const pages = fs
    .readdirSync(path.join(REPO, root))
    .filter((name) => name.endsWith(".html"))
    .map((name) => ({ name, html: read(`${root}/${name}`) }))
    .filter(({ html }) => html.includes('id="diagram-picture-viewport"'));
  const needed = ['id="diagram-fullscreen-toggle"', "pages/diagram-picture-fullscreen.css"];
  const lacking = (html) => needed.filter((needle) => !html.includes(needle));

  test("the scan finds the diagram picture pages", () => {
    assert.ok(pages.length > 0, `${GUIDE} row 3: found no diagram picture page under ${root}/.`);
  });

  test("each page has the button and the stylesheet", () => {
    for (const { name, html } of pages) {
      assert.deepEqual(lacking(html), [], `${GUIDE} row 3: ${root}/${name}:1 lacks a full-screen part.`);
    }
  });

  test("a page without them is found", () => {
    assert.deepEqual(lacking("<footer></footer>"), needed);
  });

  test("Escape is heard in the capture phase, before the sidebar", () => {
    const rel = "frontend/assets/js/diagram-picture/diagram-picture-fullscreen.js";
    assert.match(
      read(rel),
      /addEventListener\("keydown", onKeyDown, true\)/,
      `${GUIDE} row 3: ${rel} must listen for Escape in the capture phase.`,
    );
  });
});

// ── Rows 2, 4 and 6: the drawing, its key and its database rows agree ───────

describe(`${GUIDE} rows 2, 4 and 6: drawing, key and database agree`, () => {
  const html = (slug) => read(`frontend/evidence/${slug}.html`);
  const values = (text, attr) => [...text.matchAll(new RegExp(`${attr}="([^"]+)"`, "g"))].map((m) => m[1]);
  const drawing = (slug) => html(slug).match(/<svg class="diagram-picture-image[\s\S]*?\n<\/svg>/)?.[0] ?? "";
  const keyItems = (slug) => values(html(slug).split('class="diagram-picture-key')[1] ?? "", "data-key");
  const unkeyed = (drawn, listed) => drawn.filter((key) => listed.filter((item) => item === key).length !== 1);
  const db = createSchemaDb();
  const diagrams = db.prepare("SELECT slug, diagram_class FROM diagrams").all();
  const data = diagrams.filter(({ diagram_class }) => diagram_class === "data").map(({ slug }) => slug);
  // schema.sql has no records, so each slug a migration names gets an invented
  // one, and the migrations then make their links.
  const migrations = fs
    .readdirSync(path.join(REPO, "database/migrations"))
    .map((name) => read(`database/migrations/${name}`))
    .filter((sql) => sql.includes("INSERT OR IGNORE INTO diagram_records"));
  const addRecord = db.prepare("INSERT OR IGNORE INTO evidence (title, slug, published_draft) VALUES (?, ?, 1)");
  for (const sql of migrations) {
    for (const [, slug] of sql.matchAll(/'([a-z0-9-]+)'\),?$/gm)) addRecord.run(`Invented ${slug}`, slug);
  }
  for (const sql of migrations) db.exec(sql);
  const linked = db.prepare("SELECT d.slug, r.element_key FROM diagram_records r JOIN diagrams d ON d.id = r.diagram_id").all();

  test("row 2: each labelled element has one key item", () => {
    for (const slug of data) {
      const drawn = values(drawing(slug), "data-key");
      assert.ok(drawn.length > 0, `${GUIDE} row 2: found no data-key in the ${slug} drawing.`);
      assert.deepEqual(unkeyed(drawn, keyItems(slug)), [], `${GUIDE} row 2: frontend/evidence/${slug}.html:1`);
    }
    assert.deepEqual(unkeyed(["a"], []), ["a"]);
  });

  test("row 4: each linked element is in the drawing", () => {
    for (const slug of data) {
      const drawn = new Set(values(drawing(slug), "data-record"));
      const keys = linked.filter((link) => link.slug === slug).map((link) => link.element_key);
      assert.ok(keys.length > 0, `${GUIDE} row 4: found no link for ${slug} in database/migrations/.`);
      assert.deepEqual(keys.filter((key) => !drawn.has(key)), [], `${GUIDE} row 4: frontend/evidence/${slug}.html:1`);
    }
  });

  test("row 6: each page has the class that the database gives it", () => {
    assert.ok(diagrams.length > 0, `${GUIDE} row 6: database/schema.sql seeds no diagram.`);
    for (const { slug, diagram_class } of diagrams) {
      assert.deepEqual(values(html(slug), "data-diagram-class"), [diagram_class], `${GUIDE} row 6: frontend/evidence/${slug}.html:1`);
    }
  });
});

// ── Row 5: only diagram-data.css colours the drawing ────────────────────────

describe(`${GUIDE} row 5: one stylesheet colours the drawing`, () => {
  const dir = "frontend/assets/css/pages";
  const colours = (css) => /\.diagram-data\b/.test(css);

  test("no other page stylesheet names the drawing", () => {
    const found = fs.readdirSync(path.join(REPO, dir)).filter((name) => name.endsWith(".css")).filter((name) => colours(read(`${dir}/${name}`)));
    assert.deepEqual(found, ["diagram-data.css"], `${GUIDE} row 5: ${dir}/`);
    assert.ok(colours(".diagram-data { fill: red; }"));
  });

  test("the drawings hold no literal colour", () => {
    for (const slug of ["dating-diagram", "birth-diagram", "death-diagram"]) {
      const svg = read(`frontend/evidence/${slug}.html`).match(/<svg class="diagram-picture-image[\s\S]*?\n<\/svg>/)[0];
      assert.doesNotMatch(svg, /(fill|stroke)="#/, `${GUIDE} row 5: frontend/evidence/${slug}.html:1`);
    }
  });
});

// ── Row 7: each view offered has its picture and its label points ───────────

describe(`${GUIDE} row 7: each view has its picture and labels`, () => {
  const page = read("frontend/evidence/jerusalem-diagram.html");
  const offered = (part) => [...page.matchAll(new RegExp(`data-view-${part}="([a-z]+)"`, "g"))].map((m) => m[1]);
  const views = offered("direction").flatMap((direction) => offered("state").map((state) => `${direction}-${state}`));
  const labels = read("frontend/assets/js/diagram-picture/jerusalem-labels.js");
  const items = (page.match(/<li data-note=/g) ?? []).length;
  const broken = (view) => {
    const points = labels.match(new RegExp(`"${view}": (\\[\\[.*\\]\\]),`))?.[1];
    const picture = path.join(REPO, "frontend/assets/images/diagrams/jerusalem", `${view}.svg`);
    return !fs.existsSync(picture) || !points || JSON.parse(points).length !== items;
  };

  test("the scan finds the views and the key", () => {
    assert.ok(views.length > 0 && items > 0, `${GUIDE} row 7: frontend/evidence/jerusalem-diagram.html:1`);
  });

  test("each view is complete", () => {
    assert.deepEqual(views.filter(broken), [], `${GUIDE} row 7: frontend/assets/js/diagram-picture/jerusalem-labels.js:1`);
    assert.ok(broken("nowhere-enclosed"));
  });
});
