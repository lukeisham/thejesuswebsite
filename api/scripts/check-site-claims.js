// Linter for what the public site says about itself: its description and the
// record counts in its page text (setup/ARCHITECTURE/site-settings.md, rows 6 to 8).
//
//   node api/scripts/check-site-claims.js          the repo files, no network
//   node api/scripts/check-site-claims.js --live   also the live site
//
// The live run is the only one that can compare a count with the database,
// because the local database is not the production one. api/tests/
// guide-site-settings.test.js uses statedCounts, so a new wording of a count
// must be added to COUNT_CLAIMS or both checks lose it.

const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const SITE_ORIGIN = "https://thejesuswebsite.org";
const TIMEOUT_MS = 20000;

const HOME = "frontend/index.html";
const PATCH = "frontend/assets/js/utils/site-meta.js";
const SCHEMA = "database/schema.sql";
const HISTORIOGRAPHY = "frontend/debate/historiography/index.html";

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

const COUNT_CLAIMS = [
  {
    name: "evidence records",
    pattern: /present(?:s|ing) (\d+) historical/g,
    files: [HOME, PATCH, SCHEMA],
    page: "/",
    api: "/api/evidence",
  },
  {
    name: "historiography essays",
    pattern: /\b(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: historiography)? essays, one per period/gi,
    files: [HISTORIOGRAPHY],
    page: "/debate/historiography/",
    api: "/api/historiography",
  },
];

/**
 * Every total that a text states for one claim.
 * @param {string} text - Source or page text.
 * @param {RegExp} [pattern] - A COUNT_CLAIMS pattern. Defaults to the evidence record claim.
 * @returns {number[]} One number for each statement, in file order.
 */
function statedCounts(text, pattern = COUNT_CLAIMS[0].pattern) {
  return [...text.matchAll(pattern)].map(([, value]) => {
    const word = NUMBER_WORDS.indexOf(value.toLowerCase());
    return word === -1 ? Number(value) : word;
  });
}

/**
 * The descriptions in the head of one page.
 * @param {string} html - Page source.
 * @returns {Record<string, string>} The value of each description tag that the page has.
 */
function headDescriptions(html) {
  const found = {};
  // A quoted value can hold ">", so the tag does not end at the first one.
  for (const [tag] of html.matchAll(/<meta\b(?:[^>"]|"[^"]*")*>/g)) {
    const key = tag.match(/(?:name|property)="((?:og:|twitter:)?description)"/)?.[1];
    const value = tag.match(/content="([^"]*)"/)?.[1];
    if (key && value !== undefined) found[key] = value;
  }
  const jsonLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  // A page template holds placeholders, not JSON, until the server fills it.
  if (jsonLd?.trim().startsWith("{")) {
    try {
      const { description } = JSON.parse(jsonLd);
      if (description) found["JSON-LD"] = description;
    } catch (error) {
      found["JSON-LD"] = `not valid JSON: ${error.message}`;
    }
  }
  return found;
}

const listValues = (found) => Object.entries(found).map(([key, value]) => `\n    ${key}: "${value}"`).join("");

function htmlFiles(root, folder = "frontend") {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const relative = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "tests" ? [] : htmlFiles(root, relative);
    return entry.name.endsWith(".html") ? [relative] : [];
  });
}

/**
 * Check the repo files against each other.
 * @param {(file: string) => string} read - Returns the text of a repo-relative file.
 * @param {string[]} pages - Repo-relative paths of the pages to check.
 * @returns {string[]} One message for each disagreement. Empty when the files agree.
 */
function checkRepo(read, pages) {
  const failures = [];
  for (const page of pages) {
    const found = headDescriptions(read(page));
    if (new Set(Object.values(found)).size > 1) {
      failures.push(`${page}: its description tags differ.${listValues(found)}`);
    }
  }

  const defaults = {
    [HOME]: headDescriptions(read(HOME)).description,
    [PATCH]: read(PATCH).match(/const DEFAULT_DESCRIPTION =\s*"([^"]*)"/)?.[1],
    [SCHEMA]: read(SCHEMA).match(/INSERT INTO site_settings[^;]*?VALUES\s*\(\s*1,\s*'[^']*',\s*'([^']*)'/)?.[1],
  };
  if (Object.values(defaults).includes(undefined) || new Set(Object.values(defaults)).size > 1) {
    failures.push(`The default site description differs or is missing.${listValues(defaults)}`);
  }

  for (const claim of COUNT_CLAIMS) {
    const perFile = claim.files.map((file) => [file, statedCounts(read(file), claim.pattern)]);
    const silent = perFile.filter(([, counts]) => counts.length === 0).map(([file]) => file);
    if (silent.length > 0) {
      failures.push(`The count of ${claim.name} is no longer found in ${silent.join(", ")}. Update COUNT_CLAIMS.`);
    }
    if (new Set(perFile.flatMap(([, counts]) => counts)).size > 1) {
      const list = perFile.map(([file, counts]) => `\n    ${file}: ${counts.join(", ")}`).join("");
      failures.push(`The files state different counts of ${claim.name}.${list}`);
    }
  }
  return failures;
}

/**
 * Check the live site against its own database, through the public API.
 * @param {{ site: string, fetchImpl: typeof fetch }} options - `site` has no trailing slash.
 * @returns {Promise<string[]>} One message for each disagreement. Empty when the site agrees.
 */
async function checkLive({ site, fetchImpl }) {
  async function get(route) {
    const response = await fetchImpl(`${site}${route}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`${site}${route} returned status ${response.status}`);
    return response;
  }

  const failures = [];
  for (const claim of COUNT_CLAIMS) {
    const stated = [...new Set(statedCounts(await (await get(claim.page)).text(), claim.pattern))];
    const { total } = await (await get(`${claim.api}?page=1&limit=1`)).json();
    if (stated.length !== 1 || stated[0] !== total) {
      failures.push(`Live ${claim.page} states ${stated.join(" and ") || "no number"} for ${claim.name}, and ${claim.api} publishes ${total}.`);
    }
  }

  // frontend/assets/js/utils/site-meta.js writes the saved description over the
  // one in the HTML, so a difference shows two texts to different readers.
  const inPage = headDescriptions(await (await get("/")).text()).description;
  const saved = (await (await get("/api/site-settings")).json()).description;
  if (inPage !== saved) {
    failures.push(`The live home page and the saved site settings give different descriptions.${listValues({ "HTML": inPage, "Settings": saved })}`);
  }
  return failures;
}

async function main() {
  const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
  const failures = checkRepo(read, htmlFiles(REPO));
  if (process.argv.includes("--live")) {
    failures.push(...(await checkLive({ site: SITE_ORIGIN, fetchImpl: fetch })));
  }
  if (failures.length > 0) {
    console.error(`Site descriptions and record counts disagree:\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log("Site descriptions and record counts agree.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error("check-site-claims failed:", error);
    process.exit(1);
  });
}

module.exports = { statedCounts, headDescriptions, checkRepo, checkLive, htmlFiles };
