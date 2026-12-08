#!/usr/bin/env node
/**
 * Runs the four drift checks of the module guides (TEST-10) and records the guides a person accepts.
 *
 *   node setup/scripts/guide-drift.js            report only
 *   node setup/scripts/guide-drift.js --accept   also record each CHANGED guide that fails no check
 *
 * Anchors and Footprint live in api/tests/guide-modules.test.js, whose test names start with the
 * guide path. Attribution of a failure to a guide depends on that.
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { run } = require("node:test");

const REPO = path.resolve(__dirname, "..", "..");
const MODULES_FILE = "setup/ARCHITECTURE/modules.json";
const LEDGER_FILE = "setup/ARCHITECTURE/guide-ledger.json";
const MODULE_TEST = "api/tests/guide-modules.test.js";
const SKIPPED_DIRS = new Set(["node_modules", "tests", ".venv", ".venv-classifier", "__pycache__", ".pytest_cache"]);

const at = (rel) => path.join(REPO, rel);

function filesUnder(rel) {
  if (!rel.endsWith("/")) return [rel];
  return fs.readdirSync(at(rel), { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : filesUnder(`${rel}${entry.name}/`);
    return entry.name === ".DS_Store" || entry.name.endsWith(".test.js") ? [] : [`${rel}${entry.name}`];
  });
}

/**
 * Hashes the guide, its modules.json entry and the names of its files. File contents stay out:
 * a code edit that breaks a recorded fact is for Anchors and Footprint to catch.
 * @param {string} guideText
 * @param {object} entry
 * @param {string[]} files
 * @returns {string}
 */
function fingerprint(guideText, entry, files) {
  const input = JSON.stringify([guideText, entry, [...files].sort()]);
  return crypto.createHash("sha256").update(input).digest("hex");
}

/**
 * The CHANGED guides that may enter the ledger. A failure that belongs to no guide blocks all.
 * @param {string[]} changed Guide paths.
 * @param {{name: string, file: string}[]} failures
 * @returns {string[]}
 */
function acceptable(changed, failures) {
  const ownTest = (guide) => `guide-${path.basename(guide, ".md")}.test.js`;
  const blocks = (failure, guide) => failure.name.startsWith(`${guide} `) || path.basename(failure.file) === ownTest(guide);
  const unattributed = failures.some((failure) =>
    path.basename(failure.file) === path.basename(MODULE_TEST) && !failure.name.startsWith("setup/ARCHITECTURE/"));
  return unattributed ? [] : changed.filter((guide) => !failures.some((failure) => blocks(failure, guide)));
}

async function failuresOf(files) {
  const failures = [];
  for await (const event of run({ files: files.map(at) })) {
    // A suite fails whenever one of its tests fails, so only the tests are reported.
    if (event.type === "test:fail" && event.data.details?.type !== "suite") {
      failures.push({ name: event.data.name, file: event.data.file ?? "" });
    }
  }
  return failures;
}

async function main() {
  const modules = JSON.parse(fs.readFileSync(at(MODULES_FILE), "utf8")).modules.filter((m) => m.guide);
  const ledger = fs.existsSync(at(LEDGER_FILE)) ? JSON.parse(fs.readFileSync(at(LEDGER_FILE), "utf8")) : {};
  const hashes = Object.fromEntries(modules.map((m) => [
    m.guide,
    fingerprint(fs.readFileSync(at(m.guide), "utf8"), m, m.files.flatMap(filesUnder)),
  ]));
  const changed = Object.keys(hashes).filter((guide) => ledger[guide] !== hashes[guide]);
  const rowTests = modules
    .map((m) => `api/tests/guide-${path.basename(m.guide, ".md")}.test.js`)
    .filter((file) => fs.existsSync(at(file)));
  const failures = await failuresOf([MODULE_TEST, ...rowTests]);

  for (const failure of failures) console.log(`FAIL     ${failure.name} (${path.basename(failure.file)})`);
  let waiting = changed;
  if (process.argv.includes("--accept")) {
    const accepted = acceptable(changed, failures);
    // Only the current guides are written, so a removed module leaves the ledger.
    const next = Object.fromEntries(Object.keys(hashes).sort()
      .map((guide) => [guide, accepted.includes(guide) ? hashes[guide] : ledger[guide]])
      .filter(([, hash]) => hash));
    fs.writeFileSync(at(LEDGER_FILE), `${JSON.stringify(next, null, 2)}\n`);
    waiting = changed.filter((guide) => !accepted.includes(guide));
    console.log(`Accepted ${accepted.length} guide(s).`);
  }
  for (const guide of waiting) console.log(`CHANGED  ${guide}`);
  console.log(`${modules.length} module guides: ${waiting.length} CHANGED, ${failures.length} FAIL. Stale eval: SKIP (a module has no eval).`);
  process.exitCode = failures.length ? 1 : 0;
}

module.exports = { fingerprint, acceptable };

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
