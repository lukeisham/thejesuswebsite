// Guards the Cascade row of setup/STYLE_GUIDE/diagrams.md (TEST-10). It reads the
// marker groups that diagram-picture/diagram-select.js also uses (data-marks).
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
