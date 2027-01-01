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
    .filter((sql) => /INSERT OR IGNORE INTO diagram_(records|witnesses)|UPDATE diagrams SET slug/.test(sql));
  const addRecord = db.prepare("INSERT OR IGNORE INTO evidence (title, slug, published_draft) VALUES (?, ?, 1)");
  const addWitness = db.prepare("INSERT OR IGNORE INTO witnesses (witness_type, witness_code, title, slug) VALUES ('external', ?, ?, ?)");
  for (const sql of migrations) {
    for (const [, slug] of sql.matchAll(/'([a-z0-9-]+)'\),?$/gm)) addWitness.run(`EW-${slug}`, `Invented ${slug}`, slug);
  }
  for (const sql of migrations) {
    for (const [, slug] of sql.matchAll(/'([a-z0-9-]+)'\),?$/gm)) addRecord.run(`Invented ${slug}`, slug);
  }
  // The link migrations run as they did on the live database: under the old
  // slug, until migration 192 renames it.
  db.prepare("UPDATE diagrams SET slug = 'dating-diagram' WHERE slug = 'life-diagram'").run();
  for (const sql of migrations) db.exec(sql);
  const linked = ["diagram_records", "diagram_witnesses"].flatMap((table) =>
    db.prepare(`SELECT d.slug, r.element_key FROM ${table} r JOIN diagrams d ON d.id = r.diagram_id`).all());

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
    for (const slug of ["life-diagram", "birth-diagram", "death-diagram"]) {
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

// ── Rows 9 and 10: the saved parts ──────────────────────────────────────────

describe(`${GUIDE} row 9: shapes and highlight bands`, () => {
  const names = (text) => [...text.matchAll(/[a-z]+/g)].map((m) => m[0]).sort();

  test("the schema and the route name the same shapes", () => {
    const schema = read("database/schema.sql").match(/shape\s+TEXT NOT NULL CHECK \(shape IN \(([^)]*)\)/)?.[1] ?? "";
    const route = read("api/routes/diagrams.js").match(/const GEOMETRY = \{([^;]*)\};/)?.[1] ?? "";
    const routeShapes = [...route.matchAll(/([a-z]+): \[/g)].map((m) => m[1]).sort();
    assert.ok(routeShapes.length > 0, `${GUIDE} row 9: api/routes/diagrams.js:1 names no shape.`);
    assert.deepEqual(routeShapes, names(schema), `${GUIDE} row 9: database/schema.sql:1`);
  });

  test("each highlight band has its own data-band", () => {
    const unnamed = (html) => [...html.matchAll(/<g data-layer="explain"[^>]*>((?:<rect[^>]*\/>)+)<\/g>/g)]
      .flatMap((m) => m[1].match(/<rect[^>]*>/g))
      .filter((rect) => !rect.includes('data-band="'));
    for (const slug of ["life-diagram", "birth-diagram", "death-diagram"]) {
      const html = read(`frontend/evidence/${slug}.html`);
      const bands = [...html.matchAll(/data-band="([^"]+)"/g)].map((m) => m[1]);
      assert.ok(bands.length > 0, `${GUIDE} row 9: frontend/evidence/${slug}.html:1 has no band.`);
      assert.equal(new Set(bands).size, bands.length, `${GUIDE} row 9: frontend/evidence/${slug}.html:1 repeats a band key.`);
      assert.deepEqual(unnamed(html), [], `${GUIDE} row 9: frontend/evidence/${slug}.html:1`);
    }
    assert.equal(unnamed('<g data-layer="explain"><rect x="1"/></g>').length, 1);
  });
});

describe(`${GUIDE} row 10: the gated diagram routes`, () => {
  const open = (source) => [...source.matchAll(/router\.(get|put|post|patch|delete)\('([^']+)', (\w+)/g)]
    .filter(([, method, route, first]) => (method !== "get" || route.startsWith("/admin")) && first !== "requireAuth")
    .map(([, method, route]) => `${method} ${route}`);

  test("each admin read and each write mounts requireAuth", () => {
    assert.deepEqual(open(read("api/routes/diagrams.js")), [], `${GUIDE} row 10: api/routes/diagrams.js:1`);
    assert.deepEqual(open("router.put('/x', handle())"), ["put /x"]);
  });
});

// ── Row 13: every line of a data diagram can be reworded ────────────────────

describe(`${GUIDE} row 13: each line has its own data-text`, () => {
  // Walks the tags, so that words are judged by the element that holds them.
  const faults = (markup) => {
    const found = [];
    const open = [];
    const seen = new Set();
    const source = markup.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));
    for (const match of source.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>([^<]*)/g)) {
      const [, closing, name, attributes, selfClosing, words] = match;
      const line = source.slice(0, match.index).split("\n").length;
      if (closing) open.pop();
      else {
        const key = attributes.match(/\sdata-text="([^"]*)"/)?.[1];
        if (open.at(-1)?.key !== undefined) found.push({ line, fault: `<${name}> is nested in ${open.at(-1).key}` });
        if (key !== undefined) {
          if (seen.has(key)) found.push({ line, fault: `${key} is repeated` });
          seen.add(key);
        }
        const inKey = attributes.includes('class="diagram-picture-key') || Boolean(open.at(-1)?.inKey);
        if (!selfClosing) open.push({ name, key, inKey });
      }
      const holder = open.at(-1);
      const judged = holder?.name === "text" || holder?.name === "tspan" || holder?.inKey;
      if (words.trim() && judged && holder.key === undefined) {
        found.push({ line, fault: `"${words.trim()}" has no data-text` });
      }
    }
    return { found, keys: seen.size };
  };
  const PROSE = ["heading", "footnote"];

  test("each data diagram page keys its words", () => {
    for (const slug of ["life-diagram", "birth-diagram", "death-diagram"]) {
      const rel = `frontend/evidence/${slug}.html`;
      const main = read(rel).match(/<main[\s\S]*<\/main>/)?.[0].replace(/<(meta|input|br|img)\b[^>]*>/g, "") ?? "";
      const before = read(rel).split("<main")[0].split("\n").length - 1;
      const { found, keys } = faults(main);
      assert.ok(keys > PROSE.length, `${GUIDE} row 13: ${rel}:1 has no keyed line.`);
      assert.deepEqual(found.map(({ line, fault }) => `${rel}:${line + before} ${fault}`), [], `${GUIDE} row 13`);
      for (const key of PROSE) assert.ok(main.includes(`data-text="${key}"`), `${GUIDE} row 13: ${rel}:1 lacks ${key}.`);
    }
  });

  test("bare words, a repeated key and a nested element are found", () => {
    assert.equal(faults("<text>Bare</text>").found.length, 1);
    assert.equal(faults('<section class="diagram-picture-key"><li>Bare</li></section>').found.length, 1);
    assert.equal(faults('<text data-text="a">A</text><text data-text="a">B</text>').found.length, 1);
    assert.equal(faults('<text data-text="a">A<tspan data-text="b">B</tspan></text>').found.length, 1);
    assert.equal(faults('<text><tspan data-text="a">A</tspan> <tspan data-text="b">B</tspan></text>').found.length, 0);
  });
});

// ── Row 19: the drawing's own steps ─────────────────────────────────────────

describe(`${GUIDE} row 19: the drawing's own steps`, () => {
  const faults = (markup) => {
    const keys = new Set([...markup.matchAll(/data-key="([^"]+)"/g)].map((m) => m[1]));
    return [...markup.matchAll(/<g [^>]*data-step="(\d+)"[^>]*>/g)].flatMap(([tag, number], index) => {
      const lights = tag.match(/data-lights="([^"]*)"/)?.[1].split(" ") ?? [];
      return [
        ...(Number(number) === index + 1 ? [] : [`step ${number} is out of order`]),
        ...(tag.includes('display="none"') ? [] : [`step ${number} is drawn at rest`]),
        ...lights.filter((key) => !keys.has(key)).map((key) => `step ${number} lights no ${key}`),
      ];
    });
  };

  test("each step is numbered, hidden and lights parts that exist", () => {
    for (const slug of ["life-diagram", "birth-diagram", "death-diagram"]) {
      const rel = `frontend/evidence/${slug}.html`;
      assert.deepEqual(faults(read(rel)), [], `${GUIDE} row 19: ${rel}:1`);
    }
    assert.equal(faults('<g data-step="2" data-lights="nowhere">').length, 3);
  });
});

// ── Row 20: each impact has its reason ──────────────────────────────────────

describe(`${GUIDE} row 20: each impact has its ranges and its reason`, () => {
  const faults = (markup) => {
    const lines = new Set([...markup.matchAll(/data-text="([^"]+)"/g)].map((m) => m[1]));
    return [...markup.matchAll(/data-impact="([^"]*)" data-impact-note="([^"]*)"/g)].flatMap(([, ranges, note]) => [
      ...(/^[\d.]+ [\d.]+(;[\d.]+ [\d.]+)*$/.test(ranges) ? [] : [`${note} has the ranges "${ranges}"`]),
      ...(lines.has(note) ? [] : [`${note} names no line`]),
    ]);
  };

  test("each part with an impact can light it and say why", () => {
    for (const slug of ["life-diagram", "birth-diagram", "death-diagram"]) {
      const rel = `frontend/evidence/${slug}.html`;
      const page = read(rel);
      assert.ok(page.includes("data-impact=") && page.includes("data-impact-area="), `${GUIDE} row 20: ${rel}:1 has no impact.`);
      assert.deepEqual(faults(page), [], `${GUIDE} row 20: ${rel}:1`);
    }
    assert.equal(faults('<g data-impact="x" data-impact-note="nowhere">').length, 2);
  });
});

// ── Rows 15 to 17: the dashboard agrees with the page and the route ─────────

describe(`${GUIDE} rows 15 to 17: the dashboard agrees with the page and the route`, () => {
  const admin = (name) => read(`admin/assets/js/admin-diagrams/${name}.js`);
  const attributes = (text) => [...new Set(text.match(/data-[a-z]+/g) ?? [])].sort();

  test("row 15: the preview selects parts by the attributes the page finds them by", () => {
    const page = read("frontend/assets/js/diagram-picture/diagram-parts.js").match(/const partElement = .*$/m)?.[0] ?? "";
    const preview = admin("diagram-dashboard-preview").match(/const PART_SELECTOR = .*$/m)?.[0] ?? "";
    assert.ok(attributes(page).length > 0, `${GUIDE} row 15: diagram-parts.js:1 names no attribute.`);
    assert.deepEqual(attributes(preview), attributes(page), `${GUIDE} row 15: admin/assets/js/admin-diagrams/diagram-dashboard-preview.js:1`);
    assert.match(admin("diagram-dashboard-preview"), /\[data-text\]/, `${GUIDE} row 15: diagram-dashboard-preview.js:1`);
  });

  test("row 16: the panel and the route allow the same lengths", () => {
    const route = read("api/routes/diagrams.js");
    const panel = admin("diagram-dashboard-panel");
    const number = (text, pattern) => Number(text.match(pattern)?.[1]);
    const limits = [
      number(route, /label_title: (\d+)/),
      number(route, /label_text: (\d+)/),
      number(route, /const TEXT_LIMIT = (\d+)/),
    ];
    assert.ok(limits.every((limit) => limit > 0), `${GUIDE} row 16: api/routes/diagrams.js:1 names no limit.`);
    const title = number(panel, /const TITLE_LIMIT = (\d+)/);
    const text = number(panel, /const TEXT_LIMIT = (\d+)/);
    assert.deepEqual([title, text, text], limits, `${GUIDE} row 16: admin/assets/js/admin-diagrams/diagram-dashboard-panel.js:1`);
  });

  test("row 17: each name the preview relies on is set by the public page", () => {
    const preview = admin("diagram-dashboard-preview");
    const script = read("frontend/assets/js/diagram-picture/diagram-parts.js");
    for (const name of ["data-diagram-ready", "diagram-picture-key", "diagram-picture-footnote"]) {
      assert.ok(preview.includes(name), `${GUIDE} row 17: diagram-dashboard-preview.js:1 no longer uses ${name}.`);
      for (const slug of ["life-diagram", "birth-diagram", "death-diagram"]) {
        const page = read(`frontend/evidence/${slug}.html`);
        assert.ok(page.includes(name) || script.includes(name), `${GUIDE} row 17: frontend/evidence/${slug}.html:1 lacks ${name}.`);
      }
    }
  });
});

// ── Row 21: the drawn life span is the one that the Biblical data allows ─────

// A span is a birth year (a BC year is negative), and the years of the first
// and last Passovers of the ministry. Each range in the rules is a choice: it
// decides which span wins, so it changes only when the dating does.
const SPANS = [
  { born: -7, first: 28, died: 30 },
  { born: -6, first: 28, died: 30 },
  { born: -5, first: 28, died: 30 },
  { born: -4, first: 28, died: 30 },
  { born: -2, first: 28, died: 30 },
  { born: -6, first: 30, died: 33 },
];
const ageAtStart = (span) => span.first - span.born - 2;
const BIBLICAL = [
  ["born before Herod died (Matthew 2:19)", (s) => s.born <= -4],
  ["two or under while Herod lived (Matthew 2:16)", (s) => s.born >= -6],
  ["about thirty at the start, read as 27 to 33 (Luke 3:23)", (s) => ageAtStart(s) >= 27 && ageAtStart(s) <= 33],
  ["the ministry begins in the 15th year, AD 27/28 (Luke 3:1)", (s) => s.first === 28],
  ["the first Passover is 46 years into the building (John 2:20)", (s) => s.first === 28],
  ["the third Passover is the last (John 2, 6, 11)", (s) => s.died - s.first === 2],
  ["Passover falls on a Friday (John 19:14)", (s) => s.died === 30 || s.died === 33],
  ["the death is under Pilate and Caiaphas", (s) => s.died >= 26 && s.died <= 36],
  ["the death comes before Paul's conversion (Galatians 1 and 2)", (s) => s.died <= 34],
];
const EXTERNAL = [
  ["Josephus: eclipse before Herod died", (s) => s.born <= -4],
  ["Antipas coin: reign from 4 BC", (s) => s.born <= -4],
  ["Res Gestae: born after the census of 8 BC", (s) => s.born >= -8],
  ["Tertullian: born under Saturninus, to 6 BC", (s) => s.born <= -6 && s.born >= -9],
  ["Han shu: broom star of 5 BC, after the birth", (s) => s.born <= -5 && s.born >= -7],
  ["Josephus: temple begun 20/19 BC", (s) => s.first === 28],
  ["Velleius and Tacitus: Tiberius from AD 14", (s) => s.first === 28],
  ["Tacitus: died under Pilate", (s) => s.died >= 26 && s.died <= 36],
  ["sediment: an earthquake in AD 26 to 36", (s) => s.died >= 26 && s.died <= 36],
  ["Gallio: death before about AD 34", (s) => s.died <= 34],
];

describe(`${GUIDE} row 21: the life bar draws the winning span`, () => {
  const support = (span) => EXTERNAL.filter(([, agrees]) => agrees(span)).length;
  const ranked = SPANS.filter((span) => BIBLICAL.every(([, passes]) => passes(span))).sort((a, b) => support(b) - support(a));

  test("one span passes every Biblical test and agrees with the most evidence", () => {
    assert.ok(ranked.length > 1 && support(ranked[0]) > support(ranked[1]), `${GUIDE} row 21: no single span wins.`);
  });

  test("the Life diagram draws it", () => {
    const rel = "frontend/evidence/life-diagram.html";
    const drawn = read(rel).match(/data-born="(-?\d+)" data-died="(\d+)"/);
    assert.ok(drawn, `${GUIDE} row 21: ${rel}:1 has no life bar.`);
    assert.deepEqual([Number(drawn[1]), Number(drawn[2])], [ranked[0].born, ranked[0].died], `${GUIDE} row 21: ${rel}:1`);
  });
});

// ── Row 22: each piece of evidence is joined to a marker that is drawn ───────

describe(`${GUIDE} row 22: evidence names a drawn marker`, () => {
  const named = (html, pattern) => [...html.matchAll(pattern)].flatMap((m) => m[1].split(" "));
  // A marker is the marked group that holds a line down the page.
  const orphans = (html) => {
    const markers = new Set(named(html, /data-marks="([^"]+)">\s*<line class="d-mark-line"/g));
    return named(html, /data-marks="([^"]+)"/g).filter((name) => !markers.has(name));
  };

  test("each data-marks name is a Biblical marker's", () => {
    for (const slug of ["life-diagram", "birth-diagram", "death-diagram"]) {
      const rel = `frontend/evidence/${slug}.html`;
      const page = read(rel);
      assert.ok(page.includes('data-marks="'), `${GUIDE} row 22: ${rel}:1 has no data-marks.`);
      assert.deepEqual(orphans(page), [], `${GUIDE} row 22: ${rel}:1`);
    }
    assert.deepEqual(orphans('<g data-marks="b">'), ["b"]);
  });
});
