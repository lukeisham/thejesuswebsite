// Writes what follows from dating-argument.json (D-423 to D-427):
//   node api/scripts/diagrams/build-dating.js                 page, JSON and text
//   node api/scripts/diagrams/build-dating.js --pdf           and the PDF, with local Chrome
//   node api/scripts/diagrams/build-dating.js --date -4,28,30 the tests that one date fails
// In frontend/diagrams/life.html it rewrites only the life bar (the
// data-born group) and the key between the "generated:argument" comments. The
// Copy button and the text file read that key. Commit what it writes:
// guide-diagram-pictures.test.js fails when a file differs from build().

const fs = require("fs");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { weigh, judge } = require("../../lib/dating-argument");
const { escapeHTML } = require("../../lib/escape-html");
const { REUSE_TERMS } = require("../../middleware/reuse-terms");

const FRONTEND = path.resolve(__dirname, "..", "..", "..", "frontend");
const ARGUMENT = path.join(__dirname, "dating-argument.json");
const FILES = {
  html: path.join(FRONTEND, "diagrams", "life.html"),
  json: path.join(FRONTEND, "diagrams", "life-argument.json"),
  text: path.join(FRONTEND, "diagrams", "life-argument.txt"),
  pdf: path.join(FRONTEND, "diagrams", "life.pdf"),
};
const PAGE_URL = "https://thejesuswebsite.org/diagrams/life.html";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// The same line as diagram-picture/diagram-copy-text.js, which ends a copied list.
const CREDIT = `Credit: theJesuswebsite.org, ${REUSE_TERMS.license} (${REUSE_TERMS.license_url})`;

// The year columns of the drawing: 30 units each from 20 BC, with no year 0.
const column = (year) => 230 + 30 * (year < 0 ? 20 + year : 19 + year);
// The Friday of Passover, for the only years that the "friday" test allows.
const FRIDAYS = { 30: "7 April", 33: "3 April" };

const year = (value) => (value < 0 ? `${-value} BC` : `AD ${value}`);
const dates = (date) => `born ${year(date.born)}, first Passover ${year(date.first)}, died ${year(date.died)}`;
const MEASURES = {
  born: "the birth year",
  first: "the first Passover",
  died: "the year of death",
  ageAtStart: "the age at the start",
  years: "the years from the first Passover to the last",
};

function ruleWords(rule, reigns) {
  const plain = rule.value === "ageAtStart" || rule.value === "years";
  const show = (limit) => {
    const number = typeof limit === "object" ? reigns[limit.reign] + (limit.offset ?? 0) : limit;
    return plain ? String(number) : year(number);
  };
  const name = MEASURES[rule.value];
  if (rule.in) return `${name} is ${rule.in.map(show).join(" or ")}`;
  if (rule.min !== undefined && rule.max !== undefined) {
    return show(rule.min) === show(rule.max) ? `${name} is ${show(rule.min)}` : `${name} is ${show(rule.min)} to ${show(rule.max)}`;
  }
  return rule.min === undefined ? `${name} is ${show(rule.max)} or earlier` : `${name} is ${show(rule.min)} or later`;
}

const stance = (item) => `${item.stance === "against" ? "Against" : "For"}, weight ${item.weight}`;

/** The key's groups of the argument: [heading key, heading, [[line key, line]]]. */
function groups(argument, result) {
  const { reigns, ranked, rivals, nearMisses } = result;
  const failedWords = (date) =>
    date.failed.length
      ? `fails: ${date.failed.map((id) => argument.tests.find((item) => item.id === id).words).join("; ")}`
      : "passes every test, but has less weight";
  return [
    ["gen-tests", "Tests: a date must pass every one", argument.tests.map((item) => [
      `gen-test-${item.id}`,
      `${item.words} (${item.reference}). ${item.reading}. Passes when ${item.rules.map((rule) => ruleWords(rule, reigns)).join(" and ")}.`,
    ])],
    ["gen-reigns", "Reigns: chosen by weights", [
      ...argument.reigns.map((item) => [`gen-reign-${item.id}`, `${item.name}: ${year(reigns[item.id])}.`]),
      ...argument.reignWeights.map((item) => [
        `gen-weight-${item.id}`,
        `${stance(item)}, ${year(item.year)}: ${item.source}. ${item.claim}.`,
      ]),
    ]],
    ["gen-weights", "Weights: for and against", argument.weights.map((item) => [
      `gen-weight-${item.id}`,
      `${stance(item)}: ${item.source}. ${item.claim}. Applies when ${ruleWords(item.rule, reigns)}.`,
    ])],
    ["gen-result", "Result: the dates that pass, by weight", ranked.slice(0, 3).map((date, index) => [
      `gen-rank-${index + 1}`,
      `${index === 0 ? "Chosen" : "Next"}: ${dates(date)}. Weight ${date.score}.`,
    ])],
    ["gen-others", "Other dates and the tests they fail", [
      ...rivals.map((date) => [`gen-rival-${date.id}`, `${date.name} (${dates(date)}). Weight ${date.score}; ${failedWords(date)}.`]),
      ...nearMisses.slice(0, 4).map((date, index) => [
        `gen-miss-${index + 1}`,
        `Near miss (${dates(date)}). Weight ${date.score}; ${failedWords(date)}.`,
      ]),
    ]],
  ];
}

function keyHtml(argument, result) {
  const pad = " ".repeat(20);
  return groups(argument, result)
    .map(([key, heading, lines]) =>
      [
        `${pad}<h3 data-text="${key}">${escapeHTML(heading)}</h3>`,
        `${pad}<ul>`,
        ...lines.map(([line, words]) => `${pad}    <li><span data-text="${line}">${escapeHTML(words)}</span></li>`),
        `${pad}</ul>`,
      ].join("\n"),
    )
    .join("\n");
}

// The data-text keys keep their first names whatever the year, so that words
// the admin saved stay with their line.
function lifeBar({ born, first, died }) {
  if (!FRIDAYS[died]) throw new Error(`build-dating: no Passover Friday is known for ${year(died)}`);
  const start = column(born) + 15;
  const ministry = column(first - 1) + 27;
  const end = column(died) + 8.1;
  const fixed = (value) => value.toFixed(1);
  return [
    `<g data-born="${born}" data-died="${died}">`,
    `<rect class="f-accent-soft" x="${fixed(start)}" y="1320" width="${fixed(end - start)}" height="30" rx="8"/>`,
    `<rect class="f-accent" x="${fixed(start)}" y="1320" width="30" height="30" rx="8"/>`,
    `<rect class="f-accent" x="${fixed(ministry)}" y="1320" width="${fixed(end - ministry)}" height="30" rx="8"/>`,
    `<text class="f-ink" x="${fixed(start)}" y="1370" font-size="13" font-weight="700" text-anchor="start" data-text="born-c-6-bc">Born c. ${year(born)}</text>`,
    `<text class="f-ink" x="${fixed(ministry)}" y="1370" font-size="13" font-weight="700" text-anchor="end" data-text="ministry-from-ad-27">Ministry from ${year(first - 1)}</text>`,
    `<text class="f-ink" x="${fixed(end + 10)}" y="1340" font-size="13" font-weight="800" text-anchor="start" data-text="friday-7-april-ad-30">† Friday ${FRIDAYS[died]} ${year(died)}</text>`,
    "</g>",
  ].join("\n");
}

function replaced(text, pattern, value) {
  if (!pattern.test(text)) throw new Error(`build-dating: life.html lacks ${pattern}`);
  return text.replace(pattern, () => value);
}

// The ruler bars are drawn by hand, so a reign that the weights change must
// stop the run until its bar is redrawn.
function checkReigns(html, reigns) {
  for (const [, id, drawn] of html.matchAll(/data-reign="([a-z-]+)" data-year="(-?\d+)"/g)) {
    if (reigns[id] !== Number(drawn)) {
      throw new Error(`build-dating: ${id} is now ${year(reigns[id])}, but its bar is drawn for ${year(Number(drawn))}`);
    }
  }
}

const unescaped = (value) =>
  value.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// The same list as the Copy button gives, read from the key of the page.
function plainText(html, title) {
  const key = html.match(/<section class="diagram-picture-key"[\s\S]*?<\/section>/)[0];
  const lines = [title];
  for (const [, tag, attributes, body] of key.matchAll(/<(h3|li|p)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    if (tag === "h3" && attributes.includes("id=")) continue;
    const words = unescaped(body.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (tag === "li") lines.push(`- ${words}`);
    else lines.push("", words);
  }
  return [...lines, "", CREDIT, PAGE_URL, ""].join("\n");
}

const hash = (text) => crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);

/**
 * Make the generated files from the argument and the page as it is.
 *
 * @param {string} html - The Life diagram page.
 * @param {object} argument - The contents of dating-argument.json.
 * @returns {{html: string, json: object, text: string}}
 * @throws {Error} When no single date wins, or the page cannot take the result.
 */
function build(html, argument) {
  const result = weigh(argument);
  checkReigns(html, result.reigns);
  let page = replaced(html, /<g data-born="[^"]*" data-died="[^"]*">[\s\S]*?<\/g>/, lifeBar(result.winner));
  page = replaced(
    page,
    /<!-- generated:argument start -->[\s\S]*?<!-- generated:argument end -->/,
    `<!-- generated:argument start -->\n${keyHtml(argument, result)}\n                    <!-- generated:argument end -->`,
  );
  const json = {
    title: argument.title,
    page: PAGE_URL,
    how_to_read:
      "Give your human life-argument.txt for plain text or life.pdf for the picture. Otherwise reason from this file: a date must pass every test, weights rank the passing dates, and a fact that several sources report counts once. Negative years are BC and there is no year 0.",
    reuse: { credit: `theJesuswebsite.org, ${PAGE_URL}`, ...REUSE_TERMS },
    bounds: argument.bounds,
    reigns: argument.reigns.map((reign) => ({ ...reign, chosen: result.reigns[reign.id] })),
    reignWeights: argument.reignWeights,
    tests: argument.tests,
    weights: argument.weights,
    result: { chosen: result.winner, passing: result.ranked },
    failing: { named: result.rivals, failOneTest: result.nearMisses },
  };
  return { html: page, json, text: plainText(page, argument.title) };
}

// Chrome needs the site's root paths, so the folder is served while it prints.
async function printPdf() {
  const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".json": "application/json" };
  const server = http.createServer((request, response) => {
    const file = path.join(FRONTEND, path.normalize(decodeURIComponent(request.url.split("?")[0])));
    if (!file.startsWith(FRONTEND) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const profile = fs.mkdtempSync(path.join(require("os").tmpdir(), "dating-pdf-"));
  try {
    await new Promise((resolve, reject) => {
      execFile(
        CHROME,
        ["--headless", "--disable-gpu", "--no-pdf-header-footer", `--user-data-dir=${profile}`, "--virtual-time-budget=8000",
          `--print-to-pdf=${FILES.pdf}`, `http://127.0.0.1:${server.address().port}/diagrams/life.html`],
        { timeout: 90000 },
        (error) => (error ? reject(error) : resolve()),
      );
    });
  } finally {
    server.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

async function main(args) {
  const argument = JSON.parse(fs.readFileSync(ARGUMENT, "utf8"));
  const asked = args.indexOf("--date");
  if (asked !== -1) {
    const [born, first, died] = (args[asked + 1] ?? "").split(",").map(Number);
    if (![born, first, died].every(Number.isInteger)) throw new Error("build-dating: --date needs born,first,died");
    const date = judge(argument, { born, first, died });
    console.log(`${dates(date)}\nweight ${date.score}\nfailed tests: ${date.failed.join(", ") || "none"}`);
    return;
  }
  const made = build(fs.readFileSync(FILES.html, "utf8"), argument);
  fs.writeFileSync(FILES.html, made.html);
  fs.writeFileSync(FILES.text, made.text);
  // pdf_made_from tells the guide test whether the PDF shows the present page.
  let madeFrom = fs.existsSync(FILES.json) ? JSON.parse(fs.readFileSync(FILES.json, "utf8")).pdf_made_from : undefined;
  if (args.includes("--pdf")) {
    await printPdf();
    madeFrom = hash(made.html);
  }
  fs.writeFileSync(FILES.json, `${JSON.stringify({ ...made.json, pdf_made_from: madeFrom }, null, 2)}\n`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { build, hash, FILES, ARGUMENT };
