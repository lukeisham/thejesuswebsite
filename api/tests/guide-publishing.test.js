// Guide test for setup/ARCHITECTURE/publishing.md ("Cross-module behaviour", rows 1 to 5, 7 to 12, 14 to 17, 19 and 23).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const { read } = require("./helpers/page-contract");
const { CONTENT_PAGES } = require("../config/content-pages");
const { CONTENT_TYPES } = require("../scripts/generate-sitemap");

const GUIDE = "setup/ARCHITECTURE/publishing.md";
const PUBLISH = "api/routes/publish.js";
const PAGE_SYNC = "api/services/page-sync.js";
const SERVER = "api/server.js";
const GENERATOR = "api/services/page-generator.js";
const API_CLIENT = "frontend/assets/js/api.js";
const TYPES = Object.keys(CONTENT_PAGES);
const PAGES = Object.values(CONTENT_PAGES);
const TEMPLATES = PAGES.map((page) => page.templatePath);
const readTemplate = (file) => fs.readFileSync(file, "utf8");

/** Row 1: the sync writes and removes pages, logs a failure, and is mounted before the content routes. */
function pageStepsHold(syncText, serverText) {
  const mounted = serverText.indexOf('require("./services/page-sync")');
  return (
    [/run\(removePage, before\.slug\)/, /run\(generatePage, after\.slug\)/, /console\.error\(`Page step failed/, /setHeader\(FAILED_HEADER/].every((step) => step.test(syncText)) &&
    mounted !== -1 &&
    mounted < serverText.indexOf('app.use("/evidence"')
  );
}

function preloadWritten(generatorText) {
  return /rel="preload" as="fetch" crossorigin href="\$\{escapeHTML\(`\/api\/\$\{config\.type\}\/\$\{encodeURIComponent\(row\.slug\)\}`\)\}"/.test(generatorText);
}

const fetchesDetail = (clientText, type) => clientText.includes("request(`/" + type + "/${encodeURIComponent(slug)}`)");

/** Row 3: the types whose template lacks the placeholder, or that `MODELS` does not name. */
function unreadyTypes(publishText, templateTexts) {
  const models = publishText.match(/const MODELS = \{([\s\S]*?)\n\};/)?.[1] ?? "";
  return TYPES.filter((type, i) => !templateTexts[i].includes("<!-- SEO -->") || !new RegExp(`^\\s+"?${type}"?:`, "m").test(models));
}

/** Row 5: the social image goes through absoluteAddress(), and evidence reads its picture from `image`. */
function socialImageAbsolute(generatorText, evidenceImageColumn) {
  return /const ogImage = absoluteAddress\(/.test(generatorText) && evidenceImageColumn === "image";
}

const sorted = (list) => [...list].sort();
const samePrefixes = (prefixes, patterns) => JSON.stringify(sorted(prefixes)) === JSON.stringify(sorted(patterns));

describe(`${GUIDE} cross-module behaviour`, () => {
  test(`row 1: ${PAGE_SYNC} writes and removes each page, and ${SERVER} mounts it`, () => {
    assert.ok(pageStepsHold(read(PAGE_SYNC), read(SERVER)), `${PAGE_SYNC} must generate and remove pages, and be mounted before the content routes. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: the page head preloads the read from config.type", () => {
    assert.ok(preloadWritten(read(GENERATOR)), `${GENERATOR} no longer writes the API preload with crossorigin. Rule: ${GUIDE}, row 2.`);
  });

  for (const type of TYPES) {
    test(`row 2: ${API_CLIENT} fetches /${type}/<slug>`, () => {
      assert.ok(fetchesDetail(read(API_CLIENT), type), `${API_CLIENT} has no request for /${type}/<slug>, so the browser fetches the row twice. Rule: ${GUIDE}, row 2.`);
    });
  }

  test("row 3: each content type has a template and a publish model", () => {
    assert.ok(TYPES.length > 0, "CONTENT_PAGES is empty.");
    assert.deepEqual(unreadyTypes(read(PUBLISH), TEMPLATES.map(readTemplate)), [], `A type lacks the SEO placeholder or a MODELS key in ${PUBLISH}. Rule: ${GUIDE}, row 3.`);
  });

  test("row 4: the sitemap uses the address prefixes of the content types", () => {
    assert.ok(samePrefixes(CONTENT_TYPES.map((t) => t.urlPrefix), PAGES.map((p) => p.urlPattern)), `api/scripts/generate-sitemap.js and api/config/content-pages.js differ. Rule: ${GUIDE}, row 4.`);
  });

  test("row 5: the social image is made absolute, and evidence reads it from image", () => {
    assert.ok(socialImageAbsolute(read(GENERATOR), CONTENT_PAGES.evidence.imageColumn), `${GENERATOR} no longer makes the og:image absolute, or evidence has no imageColumn "image". Rule: ${GUIDE}, row 5.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a sync that never removes the page, or is not mounted, is rejected", () => {
    assert.ok(!pageStepsHold(read(PAGE_SYNC).replace("run(removePage, before.slug)", ""), read(SERVER)));
    assert.ok(!pageStepsHold(read(PAGE_SYNC), read(SERVER).replace('require("./services/page-sync")', "")));
  });

  test("row 2: a preload without crossorigin, and a missing fetch, are rejected", () => {
    assert.ok(!preloadWritten(read(GENERATOR).replace('as="fetch" crossorigin', 'as="fetch"')));
    assert.ok(!fetchesDetail(read(API_CLIENT).replace("request(`/essays/", "request(`/essay/"), "essays"));
  });

  test("row 3: a type with no model or no placeholder is reported", () => {
    const templates = TEMPLATES.map(readTemplate);
    assert.deepEqual(unreadyTypes(read(PUBLISH).replace("essays: essayModel,", ""), templates), ["essays"]);
    assert.deepEqual(unreadyTypes(read(PUBLISH), ["", ...templates.slice(1)]), [TYPES[0]]);
  });

  test("row 4: a changed prefix is rejected", () => {
    assert.ok(!samePrefixes(["/a/"], ["/b/"]));
  });

  test("row 5: removing the absolute step, or the evidence column, is rejected", () => {
    assert.ok(!socialImageAbsolute(read(GENERATOR).replace("const ogImage = absoluteAddress(", "const ogImage = ("), "image"));
    assert.ok(!socialImageAbsolute(read(GENERATOR), null));
  });
});

// Each entry: the file that holds a list, and the text that registers a blog post in it.
const BLOG_REGISTRATIONS = [
  { file: "api/routes/publish.js", needle: '"blog-posts": blogPostModel' },
  { file: "api/config/content-pages.js", needle: 'table: "blog_posts"' },
  { file: "api/scripts/generate-sitemap.js", needle: 'table: "blog_posts"' },
  { file: "api/models/search.model.js", needle: 'fts: "blog_posts_fts"' },
  { file: "database/schema.sql", needle: "CREATE TRIGGER blog_posts_fts_au" },
];

describe(`${GUIDE} row 7: a blog post is registered in every list`, () => {
  for (const { file, needle } of BLOG_REGISTRATIONS) {
    test(`${file} registers blog posts`, () => {
      assert.ok(
        read(file).includes(needle),
        `CORE-3, TEST-10: row 7: ${file} no longer contains ${needle}. See ${GUIDE}.`,
      );
    });
  }
});

// ── Images ──────────────────────────────────────────────────────────────────
{
  const { JS_DIR } = require("./helpers/images");

  describe(`setup/ARCHITECTURE/publishing.md row 8: the head preload matches the picture`, () => {
    test("the head preload repeats the srcset descriptor and sizes of the primary picture", () => {
      const { DISPLAY_COPY_WIDTH } = require("../lib/image-display-copy");
      const generator = "api/services/page-generator.js";
      const script = `${JS_DIR}/evidence-detail.js`;
      // The desktop width is computed, so both files hold the same rule.
      for (const needle of [
        "(max-width: 767px) calc(100vw - 32px)",
        "Math.min(720, width, Math.round((480 * width) / height))",
      ]) {
        for (const file of [script, generator]) {
          assert.ok(read(file).includes(needle), `${file} lacks "${needle}". Rule: setup/ARCHITECTURE/publishing.md, row 8.`);
        }
      }
      assert.ok(
        read(generator).includes(` ${DISPLAY_COPY_WIDTH}w, `),
        `${generator} has no "${DISPLAY_COPY_WIDTH}w" descriptor in its preload. Rule: setup/ARCHITECTURE/publishing.md, row 8.`
      );
    });
  });
}

// ── Record state ────────────────────────────────────────────────────────────
{
  const path = require("path");
  const REPO = path.resolve(__dirname, "..", "..");
  const list = (dir) => fs.readdirSync(path.join(REPO, dir), { recursive: true }).map((file) => `${dir}/${file}`);

  const PUBLISHABLE = [
    "evidence", "essays", "responses", "historiography", "blog-posts", "news-articles",
    "wikipedia", "popular-challenges", "academic-challenges", "collections",
    "identifiers", "resources",
  ];

  const refuses = (text) => /router\.put\(["']\/:id["'][\s\S]{0,200}?if \(refuseStateChange\(req, res\)\) return;/.test(text);

  // The only admin lines that may name the key: each one creates a record or
  // holds a local copy of one.
  const ALLOWED = {
    "a create from a new-record page or form": /published_draft: publish \? 1 : 0/,
    "the evidence list's quick create": /published_draft: 0,$/,
    "a new resource row, and its create": /published_draft: (0,|1 \}\)\);|r\.published_draft \}\);)/,
    "the copy that the Arbor editor draws": /published_draft:$/,
  };

  /** Lines of an admin file that send or set the state outside the allowed forms. */
  const stateLines = (text) =>
    text.split("\n").filter((line) => /published_draft\s*:/.test(line) && !/^\s*(\*|\/\/)/.test(line) && !Object.values(ALLOWED).some((form) => form.test(line.trimEnd())));

  describe(`${GUIDE} row 10: only the publish route changes a record's state`, () => {
    test("every PUT of a publishable type refuses the key", () => {
      const open = PUBLISHABLE.filter((type) => !refuses(read(`api/routes/${type}.js`)));
      assert.deepEqual(open, [], `These routes accept a state change. Rule: ${GUIDE}, row 10.`);
    });

    test("no admin save sends the key", () => {
      const files = list("admin").filter((file) => /\.(html|js)$/.test(file) && !file.startsWith("admin/tests/"));
      assert.ok(files.length > 20, "The scan found no admin file.");
      const bad = files.flatMap((file) => stateLines(read(file)).map((line) => `${file}: ${line.trim()}`));
      assert.deepEqual(bad, [], `Rule: ${GUIDE}, row 10.`);
    });

    test("the scan rejects an open route and a save that sends the key", () => {
      assert.ok(!refuses(read("api/routes/essays.js").replace("if (refuseStateChange(req, res)) return;", "")));
      assert.equal(stateLines("  published_draft: data.published_draft ? 1 : 0,").length, 1);
    });
  });
}

// ── Manuscripts ──────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const MS_PUBLISH = "api/routes/publish.js";
const MS_ROUTE = "api/routes/manuscripts.js";
const manualPublishRefused = (publish) =>
  /["']manuscripts["']/.test(publish) && publish.includes("list_key");
const manuscriptStateGuarded = (publish, route) =>
  route.includes("refuseStateChange") &&
  (publish.includes("manuscript_number") || route.includes("manuscript_number"));

describe(`${GUIDE} rows 11 and 12: manuscripts publishing`, () => {
  test("row 11: publishing a manual manuscripts row is refused", () => {
    const publish = readMs(MS_PUBLISH);
    assert.ok(manualPublishRefused(publish), msgMs("row 11", MS_PUBLISH, publish, "manuscripts"));
  });
  test("row 12: state changes only through the publish route, technical name required", () => {
    const publish = readMs(MS_PUBLISH);
    const route = readMs(MS_ROUTE);
    assert.ok(manuscriptStateGuarded(publish, route), msgMs("row 12", MS_ROUTE, route, "refuseStateChange"));
  });
  test("a missing refusal or state guard is rejected", () => {
    assert.ok(!manualPublishRefused(readMs(MS_PUBLISH).replaceAll("manuscripts", "manual-list")));
    assert.ok(!manuscriptStateGuarded(readMs(MS_PUBLISH), readMs(MS_ROUTE).replaceAll("refuseStateChange", "allowStateChange")));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/publishing.md";
  const FILES_PIC = {"config": "api/config/content-pages.js", "guide": "setup/ARCHITECTURE/publishing.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (["image","essay_thumbnail","response_thumbnail","historiography_thumbnail","blog_thumbnail","news_article_thumbnail","challenge_picture"]
      .every((c) => t.config.includes('imageColumn: "' + c + '"')) &&
    (t.config.match(/preloadImageColumn/g) || []).length >= 1 &&
    t.guide.includes("only the evidence primary picture is preloaded"));
  describe(`${GUIDE_PIC} rows 5 and 8: sharing-image columns for every thumbnail-bearing type, preload rule`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, rows 5 and 8: sharing-image columns for every thumbnail-bearing type, preload rule.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, rows 5 and 8: sharing-image columns for every thumbnail-bearing type, preload rule.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["config", "imageColumn: \"essay_thumbnail\"", "imageColumn: null"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, rows 5 and 8: sharing-image columns for every thumbnail-bearing type, preload rule.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, rows 5 and 8: sharing-image columns for every thumbnail-bearing type, preload rule.`);
      }
    });
  });
}

// ── Row 14: pre-rendered record text ─────────────────────────────────────────

// The placeholders each pre-rendered template holds, with their counts. A type
// not listed holds none. Sites have no breadcrumb placeholder, because
// site-detail.js appends the current crumb to the trail in the HTML.
const PRERENDER_TEMPLATES = {
  evidence: { NOTICE: 1, TITLE: 2, BREADCRUMBS: 1, VERSES: 1, PICTURES: 1, BODY: 1 },
  sites: { NOTICE: 1, TITLE: 2, MODERN: 1, CREDIT: 1, BODY: 1 },
};

const countOf = (text, needle) => text.split(needle).length - 1;

/** Row 14: the breaches in one template's text, as messages. */
function prerenderBreaches(type, text) {
  const wanted = PRERENDER_TEMPLATES[type] || {};
  const found = Object.fromEntries(
    [...text.matchAll(/<!-- PRERENDER:([A-Z]+) -->/g)].reduce((counts, [, name]) => {
      counts.set(name, (counts.get(name) || 0) + 1);
      return counts;
    }, new Map()),
  );
  const breaches = [];
  if (JSON.stringify(found, Object.keys(found).sort()) !== JSON.stringify(wanted, Object.keys(wanted).sort())) {
    breaches.push(`${type} holds placeholders ${JSON.stringify(found)}, expected ${JSON.stringify(wanted)}`);
  }
  const markers = Object.keys(wanted).length ? 1 : 0;
  if (countOf(text, "hidden data-prerender-reveal") !== markers) breaches.push(`${type} needs ${markers} "hidden data-prerender-reveal"`);
  if (countOf(text, "data-prerender-hide") !== markers) breaches.push(`${type} needs ${markers} "data-prerender-hide"`);
  const siteMarkers = wanted.MODERN ? 1 : 0;
  for (const marker of ["hidden data-prerender-modern", "hidden data-prerender-credit", "hidden data-prerender-site-picture"]) {
    if (countOf(text, marker) !== siteMarkers) breaches.push(`${type} needs ${siteMarkers} "${marker}"`);
  }
  const pictureMarkers = wanted.PICTURES ? 1 : 0;
  if (countOf(text, "hidden data-prerender-picture") !== pictureMarkers) {
    breaches.push(`${type} needs ${pictureMarkers} "hidden data-prerender-picture"`);
  }
  return breaches;
}

describe(`${GUIDE} row 14: pre-rendered record text`, () => {
  test("each template holds exactly its placeholders and markers", () => {
    const breaches = TYPES.flatMap((type, i) => prerenderBreaches(type, readTemplate(TEMPLATES[i])));
    assert.deepEqual(breaches, [], `Rule: ${GUIDE}, row 14.`);
  });

  test("the generator fills the placeholders after the head", () => {
    const generator = read(GENERATOR);
    assert.match(generator, /renderPrerender\(\s*template\.replace\("<!-- SEO -->"/, `${GENERATOR} must pass the filled head to renderPrerender(). Rule: ${GUIDE}, row 14.`);
    assert.match(generator, /data-prerendered/, `${GENERATOR} must mark a shown article data-prerendered. Rule: ${GUIDE}, row 14.`);
  });

  test("a broken template is reported", () => {
    const evidence = readTemplate(TEMPLATES[TYPES.indexOf("evidence")]);
    assert.notDeepEqual(prerenderBreaches("evidence", evidence.replace("<!-- PRERENDER:BODY -->", "")), []);
    assert.notDeepEqual(prerenderBreaches("evidence", evidence.replace("<!-- PRERENDER:NOTICE -->", "")), []);
    assert.notDeepEqual(prerenderBreaches("evidence", evidence.replace(" data-prerender-hide", "")), []);
    assert.notDeepEqual(prerenderBreaches("evidence", evidence.replace(" data-prerender-picture", "")), []);
    assert.notDeepEqual(prerenderBreaches("essays", "<!-- PRERENDER:TITLE -->"), []);
    const sites = readTemplate(TEMPLATES[TYPES.indexOf("sites")]);
    assert.notDeepEqual(prerenderBreaches("sites", sites.replace(" data-prerender-site-picture", "")), []);
  });
});

// ── Sitemap dates ───────────────────────────────────────────────────────────
{
  const SITEMAP = "api/scripts/generate-sitemap.js";

  /** Row 15: no run date stands in for a page's date, and a missing date writes no <lastmod>. */
  const datesHonest = (text) => !/new Date\(\)\.toISOString\(\)/.test(text) && /if \(url\.lastmod\) \{\s*xml \+= `    <lastmod>/.test(text);

  describe(`${GUIDE} row 15: a sitemap date is when the page last changed`, () => {
    test(`${SITEMAP} never writes the day it runs`, () => {
      assert.ok(datesHonest(read(SITEMAP)), `${SITEMAP} writes a run date or an empty <lastmod>. Rule: ${GUIDE}, row 15.`);
    });

    test("the scan rejects a run date and an unconditional <lastmod>", () => {
      assert.ok(!datesHonest(read(SITEMAP) + "\nconst today = new Date().toISOString();"));
      assert.ok(!datesHonest(read(SITEMAP).replace("if (url.lastmod) {", "{")));
    });
  });
}

// ── Structured data ─────────────────────────────────────────────────────────
{
  const { escapeHTML } = require("../lib/escape-html");
  const SEO = "frontend/assets/js/seo.js";
  const HOME = "frontend/index.html";

  /** The text of a template and of the page scripts it loads, without the shared main.js. */
  const pageText = (templatePath) => {
    const html = readTemplate(templatePath);
    const scripts = [...html.matchAll(/src="\/assets\/js\/([\w-]+\.js)"/g)].map((m) => m[1]).filter((file) => file !== "main.js");
    const sources = scripts.map((file) => read(`frontend/assets/js/${file}`));
    // A page script can take its crumbs from a module beside it.
    const beside = sources.flatMap((source) => [...source.matchAll(/from "\.\/([\w-]+\.js)"/g)].map((m) => m[1]));
    return [html, ...sources, ...beside.map((file) => read(`frontend/assets/js/${file}`))].join("\n");
  };

  /** The crumbs a config names, for every kind of row its trail reads. */
  const crumbsOf = (page) => {
    const trail = page.breadcrumbTrail;
    if (typeof trail !== "function") return trail;
    return ["internal", "external"].flatMap((witnessType) => trail({ witness_type: witnessType }));
  };

  /** Row 16: crumbs that the page's own trail does not draw, as "name (path)". */
  function undrawnCrumbs(crumbs, text) {
    return crumbs
      .filter((crumb) => !crumb || !text.includes(crumb.path) || !(text.includes(crumb.name) || text.includes(escapeHTML(crumb.name))))
      .map((crumb) => (crumb ? `${crumb.name} (${crumb.path})` : "a missing crumb"));
  }

  /** Row 17: the record names the kept publisher, seo.js keeps it, and the homepage names the same @id. */
  function onePublisher(generatorText, seoText, homeText) {
    const id = generatorText.match(/"@id": `\$\{BASE_URL\}(\/about\.html#[\w-]+)`/)?.[1];
    return (
      Boolean(id) &&
      generatorText.includes('jsonLd.publisher = { "@id": PUBLISHER["@id"] };') &&
      generatorText.includes('<script type="application/ld+json" data-seo-keep>') &&
      seoText.includes(':not([data-seo-keep])') &&
      homeText.includes(`"@id": "https://thejesuswebsite.org${id}"`)
    );
  }

  describe(`${GUIDE} rows 16 and 17: structured data`, () => {
    for (const [type, page] of Object.entries(CONTENT_PAGES)) {
      test(`row 16: the ${type} breadcrumb list matches the trail its page draws`, () => {
        const text = pageText(page.templatePath);
        if (page.breadcrumbTrail === null) {
          assert.ok(!text.includes("breadcrumb-item"), `${page.templatePath} draws a trail, but its breadcrumbTrail is null. Rule: ${GUIDE}, row 16.`);
          return;
        }
        assert.deepEqual(undrawnCrumbs(crumbsOf(page), text), [], `api/config/content-pages.js names crumbs that the ${type} page does not draw. Rule: ${GUIDE}, row 16.`);
      });
    }

    test("row 17: records and the homepage name one publisher, and seo.js keeps its block", () => {
      assert.ok(onePublisher(read(GENERATOR), read(SEO), read(HOME)), `${GENERATOR}, ${SEO} and ${HOME} no longer agree on the kept publisher block. Rule: ${GUIDE}, row 17.`);
    });

    test("each scan can fail", () => {
      assert.deepEqual(undrawnCrumbs([{ name: "Debate", path: "/debate/" }], 'href="/debate/">Debates'), []);
      assert.deepEqual(undrawnCrumbs([{ name: "Sites", path: "/resources/sites.html" }], "Sites"), ["Sites (/resources/sites.html)"]);
      assert.deepEqual(undrawnCrumbs([undefined], ""), ["a missing crumb"]);
      const [generatorText, seoText, homeText] = [read(GENERATOR), read(SEO), read(HOME)];
      assert.ok(!onePublisher(generatorText, seoText.replace(":not([data-seo-keep])", ""), homeText));
      assert.ok(!onePublisher(generatorText, seoText, homeText.replace("about.html#luke-isham", "about.html#someone")));
      assert.ok(!onePublisher(generatorText.replace(' data-seo-keep>', '>'), seoText, homeText));
    });
  });
}

describe(`${GUIDE} row 17: the footer names the publisher in hidden text`, () => {
  const { execFileSync } = require("node:child_process");
  const path = require("node:path");
  const root = path.join(__dirname, "../..");
  const name = read(GENERATOR).match(/const PUBLISHER = \{[\s\S]*?\bname: "([^"]+)"/)?.[1];
  const line = new RegExp(`class="footer__left">(?:(?!</p>)[\\s\\S])*?<span class="sr-only">Published by <a href="/about\\.html" tabindex="-1">${name}</a>\\.</span>\\s*</p>`);
  const unnamed = (pages) => pages.filter(([, text]) => text.includes("footer__left") && !line.test(text)).map(([file]) => file);

  const pages = execFileSync("git", ["ls-files", "frontend/*.html"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((file) => [file, fs.readFileSync(path.join(root, file), "utf8")]);

  test("every public footer holds the publisher line", () => {
    assert.ok(name, `No PUBLISHER name found in ${GENERATOR}. Rule: ${GUIDE}, row 17.`);
    assert.ok(pages.some(([, text]) => text.includes("footer__left")), "the scan found no footer");
    assert.deepEqual(unnamed(pages), [], `These footers do not name the publisher. Rule: ${GUIDE}, row 17.`);
  });

  test("a footer with no line, or another name, is reported", () => {
    const good = `<div class="footer__left"><p><span class="sr-only">Published by <a href="/about.html" tabindex="-1">${name}</a>.</span></p></div>`;
    assert.deepEqual(unnamed([["good", good]]), []);
    assert.deepEqual(unnamed([["bare", '<div class="footer__left"><p></p></div>'], ["other", good.replace(name, "Someone")], ["shown", good.replace(' class="sr-only"', "")]]), ["bare", "other", "shown"]);
  });
});

/** Row 19: the server writes missing pages in production, and finishes its requests before it exits. */
function restartHolds(serverText) {
  return (
    /NODE_ENV === "production"\) pageSync\.writeMissingPages\(\)/.test(serverText) &&
    serverText.includes('["SIGINT", "SIGTERM"]') &&
    serverText.includes("server.close(() => process.exit(0))")
  );
}

describe(`${GUIDE} row 19: a restart leaves no published record without a page`, () => {
  test("the server repairs pages at start-up and closes cleanly", () => {
    assert.ok(restartHolds(read(SERVER)), `${SERVER} breaks ${GUIDE}, row 19.`);
  });

  test("a server with no repair, or no handler, is rejected", () => {
    assert.ok(!restartHolds(read(SERVER).replace("pageSync.writeMissingPages()", "")));
    assert.ok(!restartHolds(read(SERVER).replace("server.close(", "server.unref(")));
  });
});

/** Row 22: the content tables with no slug trigger in a SQL file. */
const untriggered = (sql) =>
  [...new Set(PAGES.map((page) => page.table))].filter(
    (table) => !new RegExp(`AFTER UPDATE OF slug ON ${table}\\b[^;]*INSERT OR REPLACE INTO slug_redirects[^;]*VALUES \\('${table}'`).test(sql),
  );

const sendsMissingPages = (nginx) =>
  nginx.includes("try_files $uri $uri.html $uri/index.html @moved;") &&
  /location @moved \{[^}]*rewrite \^\(\.\*\)\$ \/redirects\$1 break;/.test(nginx);

describe(`${GUIDE} row 22: an old address redirects to its record`, () => {
  const schema = read("database/schema.sql");
  const nginx = read("deploy/nginx.conf");

  test("every content table records a changed slug, and nginx asks the API", () => {
    assert.deepEqual(untriggered(schema), [], `database/schema.sql lacks a slug trigger. Rule: ${GUIDE}, row 22.`);
    assert.ok(sendsMissingPages(nginx), `deploy/nginx.conf breaks ${GUIDE}, row 22.`);
    assert.ok(read(SERVER).includes('require("./routes/redirects")'), `${SERVER} breaks ${GUIDE}, row 22.`);
  });

  test("a missing trigger or fallback is reported", () => {
    assert.deepEqual(untriggered(schema.replace("AFTER UPDATE OF slug ON evidence", "AFTER UPDATE ON evidence")), ["evidence"]);
    assert.ok(!sendsMissingPages(nginx.replace("$uri/index.html @moved;", "$uri/index.html =404;")));
  });
});

// ── Row 23: evidence PURL ────────────────────────────────────────────────────
{
  const path = require("path");
  const { PURL_PATH } = require("../lib/evidence-purl");
  const ROUTE = "api/routes/redirects.js";
  const route = read(ROUTE);
  const frontendId = path.resolve(__dirname, "..", "..", "frontend", "id");

  function purlRouteHolds(text) {
    const at = text.indexOf(`router.get("${PURL_PATH}:id"`);
    const catchAll = text.indexOf("router.get(/.*/");
    return at !== -1 && at < catchAll && text.slice(at, catchAll).includes("res.redirect(302, address)");
  }

  describe(`${GUIDE} row 23: an evidence PURL`, () => {
    test("the route matches PURL_PATH, answers 302 and stands before the catch-all", () => {
      assert.ok(purlRouteHolds(route), `${ROUTE} breaks ${GUIDE}, row 23.`);
      assert.ok(!fs.existsSync(frontendId), `frontend/id exists, so nginx serves it before the PURL route. Rule: ${GUIDE}, row 23.`);
    });

    test("another path, another status or a late route is rejected", () => {
      assert.ok(!purlRouteHolds(route.replace(`"${PURL_PATH}:id"`, '"/purl/:id"')));
      assert.ok(!purlRouteHolds(route.replace("res.redirect(302, address)", "res.redirect(301, address)")));
      assert.ok(!purlRouteHolds(`router.get(/.*/, () => {});\n${route}`));
    });
  });
}
