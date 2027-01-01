// Guards the cascade and cursor rules of setup/STYLE_GUIDE/diagrams.md (TEST-10).
// It reads the marker groups that diagram-picture/diagram-select.js also uses
// (data-marks).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const GUIDE = "setup/STYLE_GUIDE/diagrams.md";
const DIR = path.resolve(__dirname, "../../frontend/evidence");
const ROW = 52;
const CASCADING = ["dating-diagram.html", "death-diagram.html"];

const markersIn = (html) =>
    [...html.matchAll(/<g data-marks="([^"]+)">(.*?)<\/g><\/g>/gs)].flatMap(([, name, body]) => {
        const circle = body.match(/<circle[^>]*cx="([\d.]+)" cy="([\d.]+)"/);
        return circle ? [{ name, x: Number(circle[1]), y: Number(circle[2]) }] : [];
    });

const breaksIn = (markers) =>
    markers.slice(1).filter((marker, i) => {
        const last = markers[i];
        return marker.x <= last.x || (marker.y > last.y && marker.y !== last.y + ROW);
    }).map((marker) => marker.name);

test("the cascade check fails on a skipped row and on a date out of order", () => {
    const first = { name: "a", x: 10, y: 190 };
    assert.deepEqual(breaksIn([first, { name: "b", x: 20, y: 190 + 2 * ROW }]), ["b"]);
    assert.deepEqual(breaksIn([first, { name: "c", x: 5, y: 190 + ROW }]), ["c"]);
});

test("Biblical markers cascade rightward, one row at a time", () => {
    for (const file of CASCADING) {
        const markers = markersIn(fs.readFileSync(path.join(DIR, file), "utf8"));
        assert.ok(markers.length > 0, `no markers in ${file}, so the scan is broken`);
        assert.deepEqual(breaksIn(markers), [], `Cascade (${GUIDE}): frontend/evidence/${file}`);
    }
});

test("each part has the cursor for what a pointer does", () => {
    const css = fs.readFileSync(path.resolve(DIR, "../assets/css/pages/diagram-data.css"), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "");
    const cursorOf = (selector) => {
        const rule = [...css.matchAll(/([^{};]+)\{\s*cursor: ([a-z-]+);/g)]
            .find(([, selectors]) => selectors.split(",").map((one) => one.trim()).includes(selector));
        return rule?.[2];
    };
    for (const [selector, cursor] of [
        [".diagram-data [data-marks]", "pointer"],
        [".diagram-data [data-marks] .d-key", "pointer"],
        [".diagram-data .d-key", "help"],
        [".diagram-data [data-marks] .d-unlinked", "help"],
    ]) {
        assert.equal(cursorOf(selector), cursor, `Cursor (${GUIDE} §16.5): diagram-data.css ${selector}`);
    }
});

test("the Birth diagram links each source to a witness and each Biblical marker to a record", () => {
    const html = fs.readFileSync(path.join(DIR, "birth-diagram.html"), "utf8");
    const seed = fs.readFileSync(path.resolve(DIR, "../../database/schema.sql"), "utf8");
    const rule = `Links (${GUIDE} §16.5): frontend/evidence/birth-diagram.html`;

    const sources = [...html.matchAll(/data-record="(source-[a-z]+)"/g)].map((m) => m[1]);
    assert.ok(sources.length > 0, "no sources, so the scan is broken");
    for (const key of sources) assert.ok(seed.includes(`('${key}', `), `${rule} ${key}`);

    const markers = [...html.matchAll(/<g data-marks="([a-z-]+)">\s*<line[^>]*\/>\s*<g class="([^"]*)"/g)];
    assert.ok(markers.length > 0, "no markers, so the scan is broken");
    for (const [, name, classes] of markers) {
        const key = name === "herod-dies" ? "death-of-herod" : name;
        assert.ok(classes.includes("d-unlinked") || html.includes(`data-record="${key}"`), `${rule} marker ${name}`);
    }
});

test("the Life diagram links each marker to a record and each evidence item to a witness", () => {
    const html = fs.readFileSync(path.join(DIR, "dating-diagram.html"), "utf8");
    const seed = fs.readFileSync(path.resolve(DIR, "../../database/schema.sql"), "utf8");
    const rule = `Links (${GUIDE} §16.5): frontend/evidence/dating-diagram.html`;

    const markers = [...html.matchAll(/<g class="(d-key[^"]*)"([^>]*?) data-key="b-([a-z0-9]+)"/g)];
    assert.ok(markers.length > 0, "no markers, so the scan is broken");
    for (const [, classes, attributes, name] of markers) {
        if (classes.includes("d-unlinked")) continue;
        const key = attributes.match(/data-link="([^"]+)"/)?.[1];
        assert.ok(key && html.includes(`data-record="${key}"`) && seed.includes(`'${key}'`), `${rule} marker ${name}`);
    }

    const evidence = [...html.matchAll(/data-key="(x-[a-z-]+)" data-marks/g)].map((m) => m[1]);
    assert.ok(evidence.length > 0, "no evidence, so the scan is broken");
    for (const key of evidence) {
        const source = key.replace(/^x-/, "source-");
        assert.ok(html.includes(`data-record="${source}"`) && seed.includes(`('${source}', `), `${rule} ${key}`);
    }
});
