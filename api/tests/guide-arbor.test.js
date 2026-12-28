// Guide test for setup/ARCHITECTURE/arbor.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide. Each exception has a one-line
// reason, and a stale exception fails the test.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/arbor.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Replace comments with spaces, so line and column positions stay the same. */
function blankComments(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/\/\/[^\n]*/g, blank);
}

// ── Row 1: the editor alone routes links through edge.waypoints ─────────────

describe(`${GUIDE} row 1: the editor passes edge.waypoints, the public page draws lanes`, () => {
  const EDITOR = "admin/assets/js/admin-arbor/arbor-edges.js";
  const PUBLIC = "frontend/assets/js/arbor/arbor-render.js";

  test(`${EDITOR} passes edge.waypoints to computeEdgePath`, () => {
    const code = blankComments(read(EDITOR));
    assert.match(
      code,
      /computeEdgePath\([^)]*\bedge\.waypoints\b/,
      `${GUIDE} row 1: ${EDITOR} does not pass edge.waypoints to computeEdgePath(). A re-routed link would lose its route in the editor.`,
    );
  });

  test(`${PUBLIC} does not call computeEdgePath`, () => {
    const code = blankComments(read(PUBLIC));
    assert.doesNotMatch(
      code,
      /computeEdgePath/,
      `${GUIDE} row 1: ${PUBLIC} calls computeEdgePath(). The public page draws its links from the lane layout, and saved waypoints belong to the editor's picture.`,
    );
  });
});

// ── Row 2: one list of relationship types ────────────────────────────────────

describe(`${GUIDE} row 2: relationship types match the schema`, () => {
  const DATA = "frontend/assets/js/arbor/arbor-data.js";
  const quoted = (list) => [...list.matchAll(/["'](\w+)["']/g)].map((m) => m[1]).sort();

  test(`${DATA} and database/schema.sql list the same values`, () => {
    const inCode = read(DATA).match(/RELATIONSHIP_TYPES = \[([^\]]*)\]/);
    const inSchema = read("database/schema.sql").match(/relationship_type IN \(([^)]*)\)/);
    assert.ok(inCode && inSchema, `${GUIDE} row 2: a list of relationship types was not found.`);
    assert.deepEqual(
      quoted(inCode[1]),
      quoted(inSchema[1]),
      `${GUIDE} row 2: ${DATA} and database/schema.sql differ. A link type would be refused or drawn as default.`,
    );
  });
});

// ── Row 3: the first-paint snapshot has the live fields ──────────────────────

describe(`${GUIDE} row 3: the arbor-data block has the live fields`, () => {
  const SCRIPT = "api/scripts/embed-initial-data.js";
  // Known break. The list only shrinks: a field that the script now selects fails here.
  const KNOWN_MISSING = [];

  test(`${SCRIPT} selects each field, apart from the known gaps`, () => {
    const block = blankComments(read(SCRIPT)).match(/scriptId: "arbor-data"[\s\S]*?return \{ nodes, edges \}/);
    assert.ok(block, `${GUIDE} row 3: the arbor-data block was not found in ${SCRIPT}.`);
    const selected = [...block[0].matchAll(/SELECT([\s\S]*?)FROM/g)].map((m) => m[1]).join(" ");
    const missing = KNOWN_MISSING.filter((field) => !new RegExp(`\\b${field}\\b`).test(selected));
    assert.deepEqual(
      missing,
      KNOWN_MISSING,
      `${GUIDE} row 3: ${SCRIPT} now selects a listed field. Remove it from KNOWN_MISSING.`,
    );
  });
});

// ── Row 4: a size that CSS and JS both hold ──────────────────────────────────

describe(`${GUIDE} row 4: the canvas height token equals its JS constant`, () => {
  const TOKENS = "frontend/assets/css/base/variables.css";
  const RENDER = "frontend/assets/js/arbor/arbor-render.js";

  test(`--arbor-canvas-min-height equals CONTAINER_MIN_HEIGHT in ${RENDER}`, () => {
    const css = blankComments(read(TOKENS)).match(/--arbor-canvas-min-height:\s*(\d+)px;/);
    assert.ok(css, `${GUIDE} row 4: ${TOKENS} has no pixel value for --arbor-canvas-min-height.`);
    const js = blankComments(read(RENDER)).match(/const CONTAINER_MIN_HEIGHT\s*=\s*(\d+)/);
    assert.ok(js, `${GUIDE} row 4: ${RENDER} has no numeric const CONTAINER_MIN_HEIGHT.`);
    assert.equal(
      Number(css[1]),
      Number(js[1]),
      `${GUIDE} row 4: the token is ${css[1]}px but CONTAINER_MIN_HEIGHT in ${RENDER} is ${js[1]}.`,
    );
  });
});

// ── Row 5: the canvas grid is the same on both pages ─────────────────────────

describe(`${GUIDE} row 5: the arbor grid tokens are equal on both pages`, () => {
  const FILES = [
    "frontend/assets/css/base/variables.css",
    "admin/assets/css/admin-diagrams/arbor-tokens.css",
  ];

  for (const token of ["--arbor-grid-size", "--arbor-grid-dot-radius"]) {
    test(`${token} is the same in both token files`, () => {
      const [publicValue, adminValue] = FILES.map((rel) => {
        const m = blankComments(read(rel)).match(new RegExp(`${token}:\\s*([^;]+);`));
        assert.ok(m, `${GUIDE} row 5: ${rel} does not define ${token}.`);
        return m[1].trim();
      });
      assert.equal(adminValue, publicValue, `${GUIDE} row 5: ${token} differs between ${FILES.join(" and ")}.`);
    });
  }
});

// ── Row 6: one card height under the saved positions ─────────────────────────

describe(`${GUIDE} row 6: NODE_HEIGHT equals the card min-height`, () => {
  const GEOMETRY = "frontend/assets/js/arbor/arbor-geometry.js";
  const CSS = "frontend/assets/css/pages/arbor/arbor-nodes.css";

  test(`${GEOMETRY} and ${CSS} agree`, () => {
    const js = blankComments(read(GEOMETRY)).match(/NODE_HEIGHT = (\d+)/);
    const css = blankComments(read(CSS)).match(/\.arbor-node \{[^}]*?min-height:\s*(\d+)px/);
    assert.ok(js && css, `${GUIDE} row 6: a card height was not found.`);
    assert.equal(css[1], js[1], `${GUIDE} row 6: ${CSS} and ${GEOMETRY} differ.`);
  });
});

// ── Row 9: the public page places cards from the links alone ─────────────────

describe(`${GUIDE} row 9: the public layout never reads saved positions`, () => {
  const FILES = [
    "frontend/assets/js/arbor/arbor-render.js",
    "frontend/assets/js/arbor/arbor-lanes.js",
  ];

  for (const rel of FILES) {
    test(`${rel} reads no saved x or y of a node`, () => {
      const code = blankComments(read(rel));
      assert.doesNotMatch(
        code,
        /\bnode\.(x|y)\b/,
        `${GUIDE} row 9: ${rel} reads a node's saved x or y. The public page places cards from the links alone.`,
      );
    });
  }
});
