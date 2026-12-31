// Guide test for setup/ARCHITECTURE/maps.md.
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
const GUIDE = "setup/ARCHITECTURE/maps.md";

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

/** Replace comments with spaces, so line and column positions stay the same. */
function blankComments(text) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/\/\/[^\n]*/g, blank);
}

// ── Row 1: true positions in public, fanned pins in the editor ──────────────

describe(`${GUIDE} row 1: public pins are exact, editor pins are fanned`, () => {
  test("the public renderer does not fan pins", () => {
    const rel = "frontend/assets/js/maps/maps-render.js";
    const code = blankComments(read(rel));
    assert.match(code, /left:\$\{position\.x\}%;top:\$\{position\.y\}%/, `${GUIDE} row 1: ${rel} does not draw a marker at its true x and y.`);
    assert.doesNotMatch(code, /cluster-map-pins|computePinOffsets/, `${GUIDE} row 1: ${rel} fans pins. A public pin must stay on its true position.`);
  });

  test("public pins cancel the map zoom", () => {
    const rel = "frontend/assets/css/pages/maps/maps-canvas.css";
    assert.match(
      blankComments(read(rel)),
      /\.map-pin \{\s*transform: translate\(-50%, -50%\) scale\(var\(--map-pin-unzoom, 1\)\);/,
      `${GUIDE} row 1: ${rel} does not hold .map-pin at one screen size, so close pins never come apart.`,
    );
  });

  test("the admin editor calls computePinOffsets through the bridge global, without a zoom argument", () => {
    const rel = "admin/assets/js/admin-maps/maps-pins.js";
    const code = blankComments(read(rel));
    assert.match(
      code,
      /window\.AdminMapsClusterPins\.computePinOffsets\(\s*\w+\s*\)/,
      `${GUIDE} row 1: ${rel} does not call window.AdminMapsClusterPins.computePinOffsets(points) with one argument. The editor has no zoom, so the default spacing must apply.`,
    );
  });
});

// ── Row 2: each live SVG carries the MAP_VIEWBOXES viewBox ──────────────────

describe(`${GUIDE} row 2: each map SVG has the viewBox MAP_VIEWBOXES gives`, () => {
  const { MAP_VIEWBOXES } = require("../lib/map-geo");
  const mapsDir = "frontend/assets/images/maps";

  test("the scan finds five map SVGs", () => {
    const svgFiles = fs.readdirSync(path.join(REPO, mapsDir)).filter((name) => name.endsWith(".svg"));
    assert.equal(
      svgFiles.length,
      5,
      `${GUIDE} row 2: found ${svgFiles.length} SVGs in ${mapsDir}/, not five. The scan must find every live map, or a map escapes the viewBox check.`,
    );
    assert.deepEqual(
      svgFiles.map((name) => name.replace(/\.svg$/, "")).sort(),
      Object.keys(MAP_VIEWBOXES).sort(),
      `${GUIDE} row 2: ${mapsDir}/ and MAP_VIEWBOXES in api/lib/map-geo.js list different maps.`,
    );
  });

  for (const [key, { width, height }] of Object.entries(MAP_VIEWBOXES)) {
    test(`${key}.svg has viewBox="0 0 ${width} ${height}"`, () => {
      const rel = `${mapsDir}/${key}.svg`;
      const lines = read(rel).split("\n");
      const line = lines.findIndex((text) => text.includes("viewBox=")) + 1;
      assert.ok(
        lines[line - 1]?.includes(`viewBox="0 0 ${width} ${height}"`),
        `${GUIDE} row 2: ${rel}:${line} does not carry viewBox="0 0 ${width} ${height}" from MAP_VIEWBOXES in api/lib/map-geo.js. The map image is distorted or pins drift.`,
      );
    });
  }

  test("the pre-commit hook reads MAP_VIEWBOXES", () => {
    const rel = ".githooks/pre-commit";
    const lines = read(rel).split("\n");
    const line = lines.findIndex((text) => text.includes("MAP_VIEWBOXES")) + 1;
    assert.ok(
      line > 0 && read(rel).includes("api/lib/map-geo"),
      `${GUIDE} row 2: ${rel} does not read MAP_VIEWBOXES from api/lib/map-geo.js, so a staged SVG is checked against no shared value.`,
    );
  });
});

// ── Row 3: the first-paint snapshot carries each pin field ───────────────────

// Fields that the renderer reads and the snapshot leaves out. A fixed field
// must be removed from this list, and a new gap fails (TEST-10).
const SNAPSHOT_KNOWN_GAPS = [];

describe(`${GUIDE} row 3: the map-data block has each pin field that the renderer reads`, () => {
  const renderer = "frontend/assets/js/maps/maps-render.js";
  const embed = "api/scripts/embed-initial-data.js";
  const model = "api/models/map.model.js";

  test("only the known gaps are missing from the pin fields", () => {
    const readFields = [...new Set(
      [...blankComments(read(renderer)).matchAll(/\bpin\.(\w+)/g)].map((m) => m[1]),
    )];
    assert.ok(readFields.length > 0, `${GUIDE} row 3: found no pin field in ${renderer}.`);
    // The snapshot is the public map read, so the fields are those of toMapPin().
    assert.match(blankComments(read(embed)), /return getMapByKey\(mapKey\)/, `${GUIDE} row 3: ${embed} must build the block with getMapByKey.`);
    const shape = blankComments(read(model)).match(/function toMapPin\([\s\S]*?return \{([\s\S]*?)\n  \};/);
    assert.ok(shape, `${GUIDE} row 3: ${model} has no toMapPin.`);
    const selected = shape[1].split(",").map((entry) => entry.trim().split(":")[0]);
    const missing = readFields.filter((field) => !selected.includes(field)).sort();
    assert.deepEqual(
      missing,
      SNAPSHOT_KNOWN_GAPS,
      `${GUIDE} row 3: ${embed} queryMapForKey and ${renderer} disagree. Add the field to toMapPin, or remove a fixed field from SNAPSHOT_KNOWN_GAPS.`,
    );
  });

  test("getMapSites gives each site field that the renderer reads", () => {
    const fields = [...new Set([...blankComments(read(renderer)).matchAll(/\bsite\.(\w+)/g)].map((m) => m[1]))];
    const body = blankComments(read(model)).match(/function getMapSites\([\s\S]*?\n}/)?.[0] ?? "";
    assert.ok(fields.length > 0 && body, `${GUIDE} row 3: found no site field or no getMapSites.`);
    for (const field of fields) {
      // x and y come from the latLngToPercent spread.
      const given = ["x", "y"].includes(field) ? /\.\.\.latLngToPercent/ : new RegExp(`\\b${field}:`);
      assert.match(body, given, `${GUIDE} row 3: ${model} getMapSites gives no ${field}.`);
    }
  });
});

const crypto = require("crypto");

// Row 4: a map SVG changes at a stable URL, so the stored
// maps.image_path must carry a new ?v= after every change, or returning
// browsers keep the old artwork. A migration holds each ?v= (the latest one
// wins). MAP_STAMPS records the SVG that each ?v= was shipped with. When an SVG
// changes, this test fails until the table matches again, and the table
// matches only after a migration bumps ?v=. It cannot see an update of the hash
// alone: update the version in the same edit.
const MAP_STAMPS = {
  galilee: { sha: "6e14332ae5aa6b8f", v: 10 },
  jerusalem: { sha: "7148c13824233a1c", v: 14 },
  judea: { sha: "4adac589aa279119", v: 11 },
  levant: { sha: "5b632f8cf3b47b06", v: 12 },
  "roman-empire": { sha: "16fb9bd9f10d167e", v: 9 },
};
const MAPS_DIR = "frontend/assets/images/maps";
const MIGRATIONS_DIR = "database/migrations";

/** The ?v= that the latest migration sets for each map key. */
function latestMapVersions() {
  const versions = {};
  for (const file of fs.readdirSync(path.join(REPO, MIGRATIONS_DIR)).filter((name) => name.endsWith(".sql")).sort()) {
    for (const match of read(`${MIGRATIONS_DIR}/${file}`).matchAll(/image_path\s*=\s*'\/assets\/images\/maps\/([\w-]+)\.svg\?v=(\d+)'/g)) {
      versions[match[1]] = Number(match[2]);
    }
  }
  return versions;
}

describe(`${GUIDE} row 4: a changed map SVG has a new ?v= in a migration`, () => {
  const svgFiles = fs.readdirSync(path.join(REPO, MAPS_DIR)).filter((name) => name.endsWith(".svg"));
  const latest = latestMapVersions();

  test("every map SVG has an entry in MAP_STAMPS, and every entry has a file", () => {
    const keys = svgFiles.map((name) => name.replace(/\.svg$/, "")).sort();
    assert.deepEqual(keys, Object.keys(MAP_STAMPS).sort(), `${MAPS_DIR}/ and MAP_STAMPS list different maps. Add or remove the entry, and add a migration that sets maps.image_path with a ?v=. Rule: ${GUIDE}, row 4.`);
  });

  for (const [key, { sha, v }] of Object.entries(MAP_STAMPS)) {
    test(`${key}: the SVG is the one that shipped as ?v=${v}, and the latest migration sets ?v=${v}`, () => {
      const actual = crypto.createHash("sha256").update(fs.readFileSync(path.join(REPO, MAPS_DIR, `${key}.svg`))).digest("hex").slice(0, 16);
      assert.equal(
        actual,
        sha,
        `${MAPS_DIR}/${key}.svg changed (${actual}, recorded ${sha}). Returning browsers keep the old file until its URL changes. Add a migration that sets maps.image_path to '/assets/images/maps/${key}.svg?v=${v + 1}' where map_key = '${key}', then set { sha: "${actual}", v: ${v + 1} } in MAP_STAMPS. Rule: ${GUIDE}, row 4.`
      );
      assert.equal(latest[key], v, `The latest migration under ${MIGRATIONS_DIR}/ sets ${key} to ?v=${latest[key]}, and MAP_STAMPS records ?v=${v}. Make them agree. Rule: ${GUIDE}, row 4.`);
    });
  }
});

// ── Row 8: the furniture block is the one the build writes ────────────────────

describe(`${GUIDE} row 8: each map SVG ends with the furniture block that build-map-furniture.js writes`, () => {
  const { START, END, layoutFurniture, currentFurniture } = require("../scripts/map-furniture/build-map-furniture");
  const { MAP_FURNITURE } = require("../scripts/map-furniture/map-furniture-config");
  const { scaleBars, printSize } = require("../scripts/map-furniture/furniture-scale");
  const { MAP_BBOXES, MAP_VIEWBOXES } = require("../lib/map-geo");

  test("MAP_FURNITURE and MAP_VIEWBOXES list the same maps", () => {
    assert.deepEqual(
      Object.keys(MAP_FURNITURE).sort(),
      Object.keys(MAP_VIEWBOXES).sort(),
      `${GUIDE} row 8: MAP_FURNITURE in api/scripts/map-furniture/map-furniture-config.js and MAP_VIEWBOXES in api/lib/map-geo.js list different maps, so a map has no key or a key has no map.`,
    );
  });

  for (const key of Object.keys(MAP_VIEWBOXES)) {
    test(`${key}.svg holds the current furniture block, last before </svg>`, () => {
      const rel = `frontend/assets/images/maps/${key}.svg`;
      const svg = read(rel);
      assert.equal(svg.split(START).length, 2, `${GUIDE} row 8: ${rel} must hold the furniture start marker exactly once.`);
      assert.match(svg, new RegExp(`${END}\\n</svg>\\n?$`), `${GUIDE} row 8: ${rel} must end with the furniture end marker and then </svg>, so the block draws over the art.`);
      assert.equal(
        currentFurniture(svg),
        layoutFurniture(key).block,
        `${GUIDE} row 8: the furniture block in ${rel} is not what build-map-furniture.js writes now. Run \`npm run maps:furniture\` in api/ instead of editing the block, then bump ?v= (row 4).`,
      );
    });
  }

  for (const [key, config] of Object.entries(MAP_FURNITURE).filter(([, c]) => c.print)) {
    test(`${key}.svg is sized in mm to print at 1:${config.print.ratio}`, () => {
      const rel = `frontend/assets/images/maps/${key}.svg`;
      const open = read(rel).match(/<svg\b[^>]*>/)[0];
      const { width, height } = printSize(key, config.print);
      assert.match(open, new RegExp(`\\swidth="${width.toFixed(1)}mm"`), `${GUIDE} row 8: ${rel} must be ${width.toFixed(1)}mm wide to print at its key's ratio. Run \`npm run maps:furniture\` in api/.`);
      assert.match(open, new RegExp(`\\sheight="${height.toFixed(1)}mm"`), `${GUIDE} row 8: ${rel} must be ${height.toFixed(1)}mm high to print at its key's ratio. Run \`npm run maps:furniture\` in api/.`);
    });
  }

  // Worked out here on a sphere, apart from furniture-scale.js, so a slip in
  // its WGS84 maths shows as a gap larger than the 1% the two models differ by.
  for (const [key, bbox] of Object.entries(MAP_BBOXES)) {
    test(`${key}: the scale bars match the map's bounds`, () => {
      const { width, height } = MAP_VIEWBOXES[key];
      const midLat = ((bbox.lat_min + bbox.lat_max) / 2) * (Math.PI / 180);
      const northSouth = height / ((bbox.lat_max - bbox.lat_min) * 111.2);
      const eastWest = width / ((bbox.lon_max - bbox.lon_min) * 111.32 * Math.cos(midLat));
      const scale = scaleBars(key, 150);
      const km = scale.unit === "m" ? scale.distance / 1000 : scale.distance;
      const expected = scale.bars.length === 1 ? [(northSouth + eastWest) / 2] : [northSouth, eastWest];
      scale.bars.forEach((bar, index) => {
        const gap = Math.abs(bar.width / (km * expected[index]) - 1);
        assert.ok(gap < 0.01, `${GUIDE} row 8: the ${bar.direction || "single"} bar of ${key} is ${(gap * 100).toFixed(1)}% off the bounds in MAP_BBOXES. Check furniture-scale.js.`);
      });
      if (scale.bars.length === 1) {
        assert.ok(Math.abs(eastWest / northSouth - 1) < 0.035, `${GUIDE} row 8: ${key} shows one scale bar, but its scale differs north–south and east–west.`);
      }
    });
  }
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR, imgTags, sourceFiles } = require("./helpers/images");

  // The id that marks the one map background on each map page.
  const MAP_IMAGE = /\sid="map-image"/;

  // ── Row 5: the map background ────────────────────────────────────────────────

  describe(`setup/ARCHITECTURE/maps.md row 5: the map background`, () => {
    const mapPages = sourceFiles.filter(
      (file) => file.startsWith("frontend/evidence/maps/") && file.endsWith(".html") && read(file).includes('id="map-viewport"')
    );

    test("finds the map pages", () => {
      assert.ok(mapPages.length > 0, "No map page with id=\"map-viewport\" found under frontend/evidence/maps/.");
    });

    for (const page of mapPages) {
      test(`${page} has one map-image with an empty src`, () => {
        const images = imgTags(page).filter(({ tag }) => MAP_IMAGE.test(tag));
        assert.equal(
          images.length,
          1,
          `${page} has ${images.length} <img id="map-image"> tags. It needs exactly one. Rule: setup/ARCHITECTURE/maps.md, row 5.`
        );
        assert.ok(
          /class="map-image"/.test(images[0].tag) && /\ssrc=""/.test(images[0].tag),
          `${page}:${images[0].line} map image needs class="map-image" and src="" for renderRegion() to fill. Rule: setup/ARCHITECTURE/maps.md, row 5.`
        );
      });
    }

    test("maps-render.js sets the map image src and alt", () => {
      const text = read(`${JS_DIR}/maps/maps-render.js`);
      assert.ok(
        /mapImageEl\.src\s*=/.test(text) && /mapImageEl\.alt\s*=/.test(text),
        `${JS_DIR}/maps/maps-render.js does not set mapImageEl.src and mapImageEl.alt. The map page shows an empty box. Rule: setup/ARCHITECTURE/maps.md, row 5.`
      );
    });

    test(".map-image stays width: 100% and height: auto", () => {
      const css = read("frontend/assets/css/pages/maps/maps-canvas.css");
      const block = css.match(/\.map-image\s*\{([^}]*)\}/);
      assert.ok(block, "frontend/assets/css/pages/maps/maps-canvas.css has no .map-image rule.");
      assert.ok(
        /width:\s*100%/.test(block[1]) && /height:\s*auto/.test(block[1]),
        `.map-image in maps-canvas.css is not width: 100%; height: auto. A fixed size distorts the other maps. Rule: setup/ARCHITECTURE/maps.md, row 5.`
      );
    });
  });
}

// ── Row 6: one fixed tooltip per map page, outside the viewport ─────────────

describe(`${GUIDE} row 6: the map tooltip is fixed and outside #map-viewport`, () => {
  const MAPS_PAGES_DIR = "frontend/evidence/maps";

  /** Every .html page below the maps folder, as repo-relative paths. */
  function mapPagesUnder(relDir) {
    const out = [];
    for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
      const rel = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) out.push(...mapPagesUnder(rel));
      else if (entry.name.endsWith(".html")) out.push(rel);
    }
    return out;
  }

  // A map page is a page with a viewport; the overview index has none.
  const mapPages = mapPagesUnder(MAPS_PAGES_DIR).filter((page) =>
    read(page).includes('id="map-viewport"'),
  );

  test("finds all 11 map pages", () => {
    assert.equal(
      mapPages.length,
      11,
      `${GUIDE} row 6: found ${mapPages.length} map pages under ${MAPS_PAGES_DIR}/, not 11. The scan must find every map page, or a page escapes the checks below.`,
    );
  });

  /** The character span of the element whose opening tag holds `id`, by div depth. */
  function elementSpan(html, id) {
    const idAt = html.indexOf(`id="${id}"`);
    if (idAt === -1) return null;
    const start = html.lastIndexOf("<div", idAt);
    let depth = 0;
    for (const tag of html.slice(start).matchAll(/<\/?div\b[^>]*>/g)) {
      depth += tag[0].startsWith("</") ? -1 : 1;
      if (depth === 0) return { start, end: start + tag.index + tag[0].length };
    }
    return { start, end: html.length };
  }

  for (const page of mapPages) {
    test(`${page} has one #map-tooltip, in <main> and outside #map-viewport`, () => {
      const html = read(page);
      const tooltips = [...html.matchAll(/id="map-tooltip"/g)];
      assert.equal(
        tooltips.length,
        1,
        `${GUIDE} row 6: ${page} has ${tooltips.length} id="map-tooltip" elements. It needs exactly one.`,
      );
      const tooltipAt = tooltips[0].index;
      const viewport = elementSpan(html, "map-viewport");
      assert.ok(
        viewport && (tooltipAt < viewport.start || tooltipAt >= viewport.end),
        `${GUIDE} row 6: ${page} puts #map-tooltip inside #map-viewport. A transform on the viewport would change what position: fixed means, and the tooltip would show away from its pin.`,
      );
      const mainStart = html.indexOf("<main");
      const mainEnd = html.indexOf("</main>");
      assert.ok(
        mainStart !== -1 && tooltipAt > mainStart && tooltipAt < mainEnd,
        `${GUIDE} row 6: ${page} does not put #map-tooltip inside <main>.`,
      );
    });
  }

  test(".map-tooltip is position: fixed in maps-canvas.css", () => {
    const rel = "frontend/assets/css/pages/maps/maps-canvas.css";
    const block = read(rel).match(/\.map-tooltip\s*\{([^}]*)\}/);
    assert.ok(block, `${GUIDE} row 6: ${rel} has no .map-tooltip rule.`);
    assert.ok(
      /position:\s*fixed/.test(block[1]),
      `${GUIDE} row 6: .map-tooltip in ${rel} is not position: fixed, so left and top are not window coordinates and the tooltip shows away from its pin.`,
    );
  });

  test("showTooltip positions from the window, never from mapContainer", () => {
    const rel = "frontend/assets/js/maps/maps-interactions.js";
    const code = blankComments(read(rel));
    const start = code.indexOf("function showTooltip");
    const end = code.indexOf("function hideTooltip");
    assert.ok(
      start !== -1 && end > start,
      `${GUIDE} row 6: ${rel} has no showTooltip before hideTooltip.`,
    );
    const body = code.slice(start, end);
    const line = code.slice(0, start).split("\n").length;
    assert.ok(
      !body.includes("mapContainer"),
      `${GUIDE} row 6: showTooltip in ${rel}:${line} measures from mapContainer. The tooltip is position: fixed, so its left and top must be window coordinates from maps-tooltip-position.js.`,
    );
    assert.ok(
      body.includes("eventPoint(") && body.includes("placeTooltip("),
      `${GUIDE} row 6: showTooltip in ${rel}:${line} does not place the tooltip with eventPoint and placeTooltip from maps-tooltip-position.js.`,
    );
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/maps.md";
  const FILES_PIC = {"meta": "admin/assets/js/admin-maps/maps-metadata.js", "guide": "setup/ARCHITECTURE/maps.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.meta.includes("AdminImagePicker.mount") && t.meta.includes("saveImagePath") &&
    t.guide.includes("saves `image_path` at once"));
  describe(`${GUIDE_PIC} row 7: base image through the Pictures picker, saved at once`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 7: base image through the Pictures picker, saved at once.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 7: base image through the Pictures picker, saved at once.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["meta", "saveImagePath", "queueImagePath"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 7: base image through the Pictures picker, saved at once.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 7: base image through the Pictures picker, saved at once.`);
      }
    });
  });
}

describe(`${GUIDE} row 11: the pin panel offers each map`, () => {
  const { MAP_VIEWBOXES } = require("../lib/map-geo");
  const page = "admin/diagrams/maps.html";
  const offered = (html) => [...html.matchAll(/name="pin-map" value="([\w-]+)"/g)].map((m) => m[1]).sort();
  const keys = Object.keys(MAP_VIEWBOXES).sort();

  test("the checkboxes are the MAP_VIEWBOXES keys", () => {
    assert.deepEqual(offered(read(page)), keys, `${GUIDE} row 11: ${page} and MAP_VIEWBOXES differ.`);
  });

  test("a missing checkbox is found", () => {
    assert.notDeepEqual(offered(read(page).replace('value="judea"', 'value="other"')), keys);
  });
});

describe(`${GUIDE} row 14: the unpinned list offers each pinnable category`, () => {
  const { PINNABLE_CATEGORIES } = require("../models/map.model");
  const page = "admin/diagrams/maps.html";
  const offered = (html) => {
    const select = html.match(/<select id="holding-pen-category"[\s\S]*?<\/select>/)?.[0] ?? "";
    return [...select.matchAll(/value="([\w-]+)"/g)].map((m) => m[1]).sort();
  };
  const wanted = [...PINNABLE_CATEGORIES].sort();

  test("the choices are PINNABLE_CATEGORIES", () => {
    assert.deepEqual(offered(read(page)), wanted, `${GUIDE} row 14: ${page} and PINNABLE_CATEGORIES in api/models/map.model.js differ.`);
  });

  test("a missing choice is found", () => {
    assert.notDeepEqual(offered(read(page).replace('value="people"', 'value="other"')), wanted);
  });
});

describe(`${GUIDE} row 12: the editor reads fresh pin counts`, () => {
  const dir = "admin/assets/js/admin-maps";
  const code = (name) => blankComments(read(`${dir}/${name}`));
  const fresh = (text) => /Admin\.api\.get\("\/maps\?at=" \+ Date\.now\(\)\)/.test(text) && !/get\("\/maps"\)/.test(text);

  test("maps-regions.js reads GET /maps past every cache", () => {
    assert.ok(fresh(code("maps-regions.js")), `${GUIDE} row 12: ${dir}/maps-regions.js:1 reads a cached GET /maps.`);
  });

  test("a save and a removal read the counts again", () => {
    for (const [name, calls] of [["maps-pins.js", 2], ["maps-staged-changes.js", 1]]) {
      const found = code(name).match(/refreshPinCounts(\?\.)?\(\)/g)?.length ?? 0;
      assert.equal(found, calls, `${GUIDE} row 12: ${dir}/${name}:1 calls refreshPinCounts ${found} times, not ${calls}.`);
    }
  });

  test("a cached read is found", () => {
    assert.ok(!fresh(code("maps-regions.js").replace('"/maps?at=" + Date.now()', '"/maps"')));
  });
});

describe(`${GUIDE} row 13: a map prints whole, on one sheet, with its pins`, () => {
  const sheet = "frontend/assets/css/pages/maps/maps-responsive.css";
  const script = "frontend/assets/js/maps/maps-interactions.js";
  const pinSheet = "frontend/assets/css/pages/maps-pins.css";
  const needed = [
    [sheet, /max-height:\s*var\(--print-map-max-height\)/],
    [sheet, /\.map-viewport,\s*\.map-world\s*\{[^}]*width:\s*fit-content/],
    [pinSheet, /@media print\s*\{\s*\.map-pin,\s*\.map-pin\[class\]\s*\{[^}]*display:\s*block;\s*background:\s*var\(--color-black\)/],
    [sheet, /\.map-pin-label\s*\{[^}]*display:\s*block/],
    [script, /addEventListener\("beforeprint"/],
    [script, /addEventListener\("afterprint"/],
  ];

  test("the print rules and the zoom reset are in place", () => {
    for (const [rel, pattern] of needed) {
      assert.match(blankComments(read(rel)), pattern, `${GUIDE} row 13: ${rel}:1 lacks ${pattern}.`);
    }
  });

  test("a missing height limit is found", () => {
    const [rel, pattern] = needed[0];
    assert.doesNotMatch(read(rel).replace("var(--print-map-max-height)", "none"), pattern);
  });
});

describe(`${GUIDE} row 15: a pin name shows on hover, not on the map`, () => {
  const rules = [
    ["frontend/assets/css/pages/maps/maps-canvas.css", /\.map-pin-label\s*\{\s*display:\s*none/, true],
    ["frontend/assets/js/maps/maps-interactions.js", /"\.map-pin",\s*"pointerover"/, true],
    ["frontend/assets/js/maps/maps-interactions.js", /"\.map-pin",\s*"pointerout"/, true],
    ["frontend/assets/js/maps/maps-interactions.js", /"mouse(enter|leave)"/, false],
    ["frontend/assets/js/maps/maps-render.js", /\btitle:\s*pin\./, false],
  ];

  test("the label is hidden and the tooltip is wired to events that bubble", () => {
    for (const [rel, pattern, wanted] of rules) {
      assert.equal(pattern.test(blankComments(read(rel))), wanted, `${GUIDE} row 15: ${rel}:1 ${wanted ? "lacks" : "has"} ${pattern}.`);
    }
  });

  test("a mouseenter listener is found", () => {
    assert.match('delegate(pinsLayer, ".map-pin", "mouseenter", show)', rules[3][1]);
  });
});

// ── Row 13: both print buttons, and the pin print style, on every map page ───
describe(`${GUIDE} row 13: each map page offers both print sizes`, () => {
  const root = path.join(__dirname, "..", "..", "frontend", "evidence", "maps");
  const pages = fs
    .readdirSync(root, { recursive: true })
    .filter((name) => name.endsWith(".html"))
    .map((name) => ({ name, html: fs.readFileSync(path.join(root, name), "utf8") }))
    .filter(({ html }) => html.includes('id="map-viewport"'));

  test("the scan finds the map pages", () => {
    assert.ok(pages.length > 0, `${GUIDE} row 13: found no map page under frontend/evidence/maps/.`);
  });

  for (const { name, html } of pages) {
    test(`${name} has both buttons and the pin styles`, () => {
      for (const needle of ['data-action="print"', 'data-action="print-giant"', "pages/maps-pins.css"]) {
        assert.ok(html.includes(needle), `${GUIDE} row 13: frontend/evidence/maps/${name} lacks ${needle}.`);
      }
    });
  }
});

// ── Row 16: the full-screen button and stylesheet, on every map page ─────────

describe(`${GUIDE} row 16: each map page offers the full-screen view`, () => {
  const root = "frontend/evidence/maps";
  const pages = fs
    .readdirSync(path.join(REPO, root), { recursive: true })
    .filter((name) => name.endsWith(".html"))
    .map((name) => ({ name, html: read(`${root}/${name}`) }))
    .filter(({ html }) => html.includes('id="map-viewport"'));
  const needed = ['id="map-fullscreen-toggle"', "pages/maps/maps-fullscreen.css"];
  const lacking = (html) => needed.filter((needle) => !html.includes(needle));

  test("the scan finds the map pages", () => {
    assert.ok(pages.length > 0, `${GUIDE} row 16: found no map page under ${root}/.`);
  });

  test("each page has the button and the stylesheet", () => {
    for (const { name, html } of pages) {
      assert.deepEqual(lacking(html), [], `${GUIDE} row 16: ${root}/${name}:1 lacks a full-screen part.`);
    }
  });

  test("a page without them is found", () => {
    assert.deepEqual(lacking("<footer></footer>"), needed);
  });
});

// ── Row 17: each key credits briefly, and the About page gives the full credit ─
describe(`${GUIDE} row 17: each key's sources point to full credits on the About page`, () => {
  const { MAP_FURNITURE } = require("../scripts/map-furniture/map-furniture-config");
  const CREDIT_LINE = "Credits: About page.";
  // A source named in a key, and the words that name it in the About page section.
  const SOURCES = [
    ["Shepherd", "Shepherd"],
    ["Kent", "Kent"],
    ["Bartholomew", "Bartholomew"],
    ["Loeb", "Loeb"],
    ["Encyclopaedia Biblica", "Encyclopaedia Biblica"],
    ["Ordnance Survey", "Ordnance\\s+Survey"],
    ["Britannica", "Britannica"],
    ["OpenBible.info", "OpenBible\\.info"],
    ["Pleiades", "Pleiades"],
    ["OpenStreetMap", "OpenStreetMap"],
    ["Natural Earth", "Natural Earth"],
    ["AWMC", "Ancient World Mapping Center"],
    ["SRTM", "SRTM"],
    ["Copernicus WorldDEM-30", "Copernicus\\s+WorldDEM-30"],
    ["Cliopatria", "Cliopatria"],
  ];
  const about = read("frontend/about.html");
  const section = (about.match(/<section[^>]*id="map-sources"[^>]*>([\s\S]*?)<\/section>/) || [])[1] || "";

  test("frontend/about.html has a map-sources section", () => {
    assert.ok(section, `${GUIDE} row 17: frontend/about.html has no <section id="map-sources">.`);
  });

  for (const [key, config] of Object.entries(MAP_FURNITURE)) {
    const lines = config.key.sources;
    test(`${key}: the key's sources end with "${CREDIT_LINE}"`, () => {
      assert.ok(lines.join(" ").endsWith(CREDIT_LINE), `${GUIDE} row 17: the sources of ${key} in map-furniture-config.js must end with "${CREDIT_LINE}".`);
    });
    for (const [name, pattern] of SOURCES.filter(([n]) => lines.join(" ").includes(n))) {
      test(`${key}: ${name} has its full credit on the About page`, () => {
        assert.match(section, new RegExp(pattern), `${GUIDE} row 17: the ${key} key names ${name}, but the map-sources section of frontend/about.html does not.`);
      });
    }
  }
});

// ── Row 18: the evidence pin toggle, on every map page ───────────────────────

describe(`${GUIDE} row 18: each map page can hide its evidence pins`, () => {
  const root = "frontend/evidence/maps";
  const pages = fs
    .readdirSync(path.join(REPO, root), { recursive: true })
    .filter((name) => name.endsWith(".html"))
    .map((name) => ({ name, html: read(`${root}/${name}`) }))
    .filter(({ html }) => html.includes('id="map-viewport"'));

  test("the scan finds the map pages", () => {
    assert.ok(pages.length > 0, `${GUIDE} row 18: found no map page under ${root}/.`);
  });

  test("each page has both buttons", () => {
    for (const { name, html } of pages) {
      for (const id of ["map-evidence-toggle", "map-sites-toggle"]) {
        assert.ok(html.includes(`id="${id}"`), `${GUIDE} row 18: ${root}/${name}:1 lacks #${id}.`);
      }
    }
  });

  test("the script and the stylesheet share the classes", () => {
    const script = read("frontend/assets/js/maps/maps-interactions.js");
    const styles = read("frontend/assets/css/pages/maps-pins.css");
    for (const name of ["map-pins-off", "map-sites-off"]) {
      assert.ok(script.includes(`"${name}"`), `${GUIDE} row 18: the script does not set ${name}.`);
      assert.ok(styles.includes(`.${name} .map-pin`), `${GUIDE} row 18: maps-pins.css does not hide anything for ${name}.`);
    }
  });
});

describe(`${GUIDE} row 15: the card has its category style`, () => {
  const root = "frontend/evidence/maps";
  test("each map page links badges.css", () => {
    const pages = fs.readdirSync(path.join(REPO, root), { recursive: true })
      .filter((name) => name.endsWith(".html") && read(`${root}/${name}`).includes('id="map-viewport"'));
    assert.ok(pages.length > 0, `${GUIDE} row 15: found no map page under ${root}/.`);
    for (const name of pages) {
      assert.ok(read(`${root}/${name}`).includes("/components/badges.css"), `${GUIDE} row 15: ${root}/${name}:1 lacks badges.css.`);
    }
  });
});

describe(`${GUIDE} row 20: the site marker and its button draw one amphora`, () => {
  const root = "frontend/evidence/maps";
  test("the path is the same in the script and on each page", () => {
    const icon = read("frontend/assets/js/maps/maps-render.js").match(/const SITE_ICON = `.*?<path d="([^"]+)"/)?.[1];
    assert.ok(icon, `${GUIDE} row 20: maps-render.js has no SITE_ICON path.`);
    const pages = fs.readdirSync(path.join(REPO, root), { recursive: true })
      .filter((name) => name.endsWith(".html") && read(`${root}/${name}`).includes('id="map-viewport"'));
    assert.ok(pages.length > 0, `${GUIDE} row 20: found no map page under ${root}/.`);
    for (const name of pages) {
      assert.ok(read(`${root}/${name}`).includes(icon), `${GUIDE} row 20: ${root}/${name}:1 draws another icon.`);
    }
  });
});

// ── Row 19: late content has its space held ─────────────────────────────────

describe(`${GUIDE} row 19: a map region page does not move as it loads`, () => {
  const css = (rel) => blankComments(read(`frontend/assets/css/${rel}`));

  test("maps.css holds the breadcrumb line and the hidden toolbar", () => {
    const styles = css("pages/maps.css");
    assert.match(styles, /\.breadcrumbs\s*\{\s*min-height:/, `${GUIDE} row 19: maps.css holds no breadcrumb line.`);
    assert.match(styles, /\.diagram-controls\[hidden\]\s*\{[^}]*visibility:\s*hidden/, `${GUIDE} row 19: maps.css gives the hidden toolbar no width.`);
  });

  test("footer.css holds the width of the year", () => {
    assert.match(css("layout/footer.css"), /\[id="footer-year"\]\s*\{[^}]*min-width:/, `${GUIDE} row 19: footer.css holds no width for the year.`);
  });

  test("renderRegion() hides the pins until the picture loads", () => {
    const code = blankComments(read("frontend/assets/js/maps/maps-render.js"));
    assert.match(code, /pinsLayer\.style\.visibility\s*=\s*mapImageEl\.complete/, `${GUIDE} row 19: maps-render.js shows pins before the picture has a height.`);
    assert.match(code, /addEventListener\("load",\s*showPins\)/, `${GUIDE} row 19: nothing shows the pins again.`);
  });
});
