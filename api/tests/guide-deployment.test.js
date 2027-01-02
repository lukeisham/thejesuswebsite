// Guide test for setup/ARCHITECTURE/deployment.md.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each failure message names
// the rule, the file and line, and the guide.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/deployment.md";
const WORKFLOW = ".github/workflows/deploy.yml";
const DEPLOY_SH = "deploy.sh";
const WEBHOOK = "api/routes/deploy-webhook.js";
const PING_SCRIPT = "api/scripts/indexnow-ping.js";
const { INDEXNOW_KEY, KEY_LOCATION } = require("../scripts/indexnow-ping");

function read(relPath) {
  return fs.readFileSync(path.join(REPO, relPath), "utf8");
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// Both files explain their rules in comments, and those comments name the very
// patterns the tests look for. A comment line is blanked so that it never matches,
// and the line numbers stay the same.
function withoutHashComments(text) {
  return text
    .split("\n")
    .map((line) => (/^\s*#/.test(line) ? "" : line))
    .join("\n");
}

// Names of the workflow steps, in file order. These are the steps
// that the guide's order rule is about.
const STEP_WEBHOOK = "Deploy via webhook";
const STEP_HEALTH = "Check restart and health";
const STEP_PURGE = "Purge Cloudflare cache";
const STEP_HEADERS = "Check live cache headers";
const STEP_PING = "Ping IndexNow";
const STEP_WARM = "Warm Cloudflare cache";

function stepNames(workflowText) {
  return [...workflowText.matchAll(/^\s*-\s*name:\s*(.+?)\s*$/gm)].map((m) => m[1]);
}

// ── Row 3: the webhook leaves the restart to a detached pm2-apply ─────────────

describe(`${GUIDE} row 3: the webhook runs deploy.sh with SKIP_RESTART=1`, () => {
  test(`${WEBHOOK} sets SKIP_RESTART=1 for deploy.sh and starts scripts/pm2-apply.js`, () => {
    const text = read(WEBHOOK);
    assert.match(
      text,
      /SKIP_RESTART=1[^"'`]*\.\/deploy\.sh/,
      `${WEBHOOK} must run ./deploy.sh with SKIP_RESTART=1. A pm2 restart inside deploy.sh kills the process that serves the webhook. Rule: ${GUIDE}, Cross-module behaviour row 3.`
    );
    assert.ok(
      text.includes("scripts/pm2-apply.js"),
      `${WEBHOOK} must start scripts/pm2-apply.js after it replies. Rule: ${GUIDE}, Cross-module behaviour row 3.`
    );
  });

  test(`${DEPLOY_SH} skips its restart step when SKIP_RESTART is 1`, () => {
    const text = withoutHashComments(read(DEPLOY_SH));
    assert.match(
      text,
      /"\$\{SKIP_RESTART:-\}"\s*=\s*"1"/,
      `${DEPLOY_SH} no longer tests SKIP_RESTART. The webhook would restart pm2 inside deploy.sh. Rule: ${GUIDE}, Cross-module behaviour row 3.`
    );
  });
});

// ── Row 4: the stamp comes before the nginx reload, the warm-up comes last ────

describe(`${GUIDE} row 4: deploy order`, () => {
  test(`${DEPLOY_SH} stamps the assets before it reloads nginx`, () => {
    const text = withoutHashComments(read(DEPLOY_SH));
    const stamp = text.indexOf("npm run version-assets");
    const reload = text.indexOf("nginx -s reload");
    assert.ok(stamp >= 0, `${DEPLOY_SH} has no "npm run version-assets" step. Rule: ${GUIDE}, Cross-module behaviour row 4.`);
    assert.ok(reload >= 0, `${DEPLOY_SH} has no "nginx -s reload" step. Rule: ${GUIDE}, Cross-module behaviour row 4.`);
    assert.ok(
      stamp < reload,
      `${DEPLOY_SH}:${lineOf(text, stamp)} stamps the assets after the nginx reload at line ${lineOf(text, reload)}. Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
  });

  test(`${DEPLOY_SH} writes the module preload links after the pages and before the stamp`, () => {
    const text = withoutHashComments(read(DEPLOY_SH));
    const pages = text.indexOf("npm run pages");
    const preload = text.indexOf("npm run preload-modules");
    const stamp = text.indexOf("npm run version-assets");
    assert.ok(preload >= 0, `${DEPLOY_SH} has no "npm run preload-modules" step. Rule: ${GUIDE}, Cross-module behaviour row 4.`);
    assert.ok(
      pages >= 0 && pages < preload,
      `${DEPLOY_SH}:${lineOf(text, preload)} writes the preload links before "npm run pages", so generated pages get none. Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
    assert.ok(
      preload < stamp,
      `${DEPLOY_SH}:${lineOf(text, preload)} writes the preload links after the stamp at line ${lineOf(text, stamp)}, so each link has no version and the browser fetches every module twice. Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
  });

  test(`${DEPLOY_SH} joins the stylesheets after the pages and before the stamp`, () => {
    const text = withoutHashComments(read(DEPLOY_SH));
    const pages = text.indexOf("npm run pages");
    const join = text.indexOf("npm run combine-css");
    const stamp = text.indexOf("npm run version-assets");
    assert.ok(pages >= 0 && join > pages && stamp > join, `${DEPLOY_SH} must run "npm run combine-css" after "npm run pages" and before "npm run version-assets". Rule: ${GUIDE}, Cross-module behaviour row 36.`);
  });

  test(`${WORKFLOW} runs the webhook, the health check, the purge, the header check, the IndexNow ping and the warm-up in that order, and the warm-up is last`, () => {
    const names = stepNames(read(WORKFLOW));
    const at = (name) => names.findIndex((n) => n.includes(name));
    assert.ok(
      at(STEP_WEBHOOK) >= 0 && at(STEP_HEALTH) >= 0 && at(STEP_PURGE) >= 0 && at(STEP_HEADERS) >= 0 && at(STEP_PING) >= 0 && at(STEP_WARM) >= 0,
      `${WORKFLOW} must have the steps "${STEP_WEBHOOK}", "${STEP_HEALTH}", "${STEP_PURGE}", "${STEP_HEADERS}", "${STEP_PING}" and "${STEP_WARM}". Found: ${names.join(" | ")}. If you renamed a step, update this test and ${GUIDE}.`
    );
    assert.ok(
      at(STEP_WEBHOOK) < at(STEP_HEALTH) && at(STEP_HEALTH) < at(STEP_PURGE) && at(STEP_PURGE) < at(STEP_HEADERS) && at(STEP_HEADERS) < at(STEP_PING) && at(STEP_PING) < at(STEP_WARM),
      `${WORKFLOW} must run "${STEP_WEBHOOK}", "${STEP_HEALTH}", "${STEP_PURGE}", "${STEP_HEADERS}", "${STEP_PING}", then "${STEP_WARM}". The header check before the purge would read old edge copies, and a ping before the purge sends crawlers to old pages. Found: ${names.join(" | ")}. Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
    assert.equal(
      at(STEP_WARM),
      names.length - 1,
      `${WORKFLOW}: "${STEP_WARM}" must be the last step. It only reads. Any step after the purge that can change the origin would run after the purge. Rule: ${GUIDE}, Cross-module behaviour row 4.`
    );
  });
});

// ── Row 5: a failed purge turns the job red ───────────────────────────────────

describe(`${GUIDE} row 5: no continue-on-error in the workflow`, () => {
  test(`${WORKFLOW} has no continue-on-error`, () => {
    const text = withoutHashComments(read(WORKFLOW));
    const hit = text.match(/continue-on-error/);
    assert.equal(
      hit,
      null,
      `${WORKFLOW}:${hit ? lineOf(text, hit.index) : 0} sets continue-on-error. A failed purge, restart or health check must turn the job red. Rule: ${GUIDE}, Cross-module behaviour row 5.`
    );
  });
});

// ── Row 37: the IndexNow key file and the ping that never fails the job ───────

describe(`${GUIDE} row 37: the IndexNow ping`, () => {
  test(`frontend/ serves the key that ${PING_SCRIPT} sends, at the key location it names`, () => {
    const keyFile = `frontend/${INDEXNOW_KEY}.txt`;
    assert.ok(fs.existsSync(path.join(REPO, keyFile)), `${keyFile} is missing. IndexNow fetches it to check the key in ${PING_SCRIPT}, and refuses every ping without it. Rule: ${GUIDE}, Cross-module behaviour row 37.`);
    assert.equal(read(keyFile).trim(), INDEXNOW_KEY, `${keyFile} must hold exactly the key in ${PING_SCRIPT}. Rule: ${GUIDE}, Cross-module behaviour row 37.`);
    assert.equal(KEY_LOCATION, `https://thejesuswebsite.org/${INDEXNOW_KEY}.txt`, `${PING_SCRIPT}: KEY_LOCATION must be the key file at the site root. Rule: ${GUIDE}, Cross-module behaviour row 37.`);
  });

  test(`every 32-character key file in frontend/ is the one that ${PING_SCRIPT} sends`, () => {
    const keyFiles = fs.readdirSync(path.join(REPO, "frontend")).filter((name) => /^[0-9a-f]{32}\.txt$/.test(name));
    assert.deepEqual(keyFiles, [`${INDEXNOW_KEY}.txt`], `frontend/ holds key files ${keyFiles.join(", ")}. Keep only the one that ${PING_SCRIPT} sends. Rule: ${GUIDE}, Cross-module behaviour row 37.`);
  });

  test(`the "${STEP_PING}" step turns a failed ping into a warning`, () => {
    const text = withoutHashComments(read(WORKFLOW));
    const start = text.indexOf(`name: ${STEP_PING}`);
    const stepText = text.slice(start, text.indexOf("- name:", start + 1));
    assert.ok(start >= 0, `${WORKFLOW} has no "${STEP_PING}" step. Rule: ${GUIDE}, Cross-module behaviour row 37.`);
    assert.match(stepText, /node scripts\/indexnow-ping\.js/, `${WORKFLOW}:${lineOf(text, start)}: "${STEP_PING}" must run ${PING_SCRIPT}. Rule: ${GUIDE}, Cross-module behaviour row 37.`);
    assert.match(stepText, /\|\| echo "::warning::/, `${WORKFLOW}:${lineOf(text, start)}: "${STEP_PING}" must end in || echo "::warning::...", so a missed ping never fails the deploy. Rule: ${GUIDE}, Cross-module behaviour rows 5 and 37.`);
  });
});

// ── Row 12: the purge lists HTML only, and covers every section ───────────────

// Top-level entries of frontend/ that the purge lists need not name. A new
// folder or page file that is in neither list fails the test below.
const PURGE_FOLDER_EXCEPTIONS = {
  assets: "JS and CSS URLs change every deploy and a replaced image gets a new filename, so nothing there goes stale.",
  tests: "Not served by nginx.",
};
const PURGE_FILE_EXCEPTIONS = {
  "404.html": "An error page. The Cloudflare Cache Rule keeps only status 200 for a day.",
  [`${INDEXNOW_KEY}.txt`]: "The IndexNow key file. Its text never changes, so the edge copy never goes stale (row 37).",
};
const ORIGIN_HOST = "thejesuswebsite.org";

/** The text of the purge step: from its name line to the next step. */
function purgeStepText() {
  const text = withoutHashComments(read(WORKFLOW));
  const start = text.indexOf(`name: ${STEP_PURGE}`);
  const end = text.indexOf("- name:", start + 1);
  return { text: text.slice(start, end === -1 ? undefined : end), start: lineOf(text, start) };
}

describe(`${GUIDE} row 12: the purge lists HTML only`, () => {
  test(`the "${STEP_PURGE}" step never purges everything and never lists /assets/`, () => {
    const { text, start } = purgeStepText();
    assert.ok(text.length > 0, `${WORKFLOW} has no "${STEP_PURGE}" step.`);
    assert.doesNotMatch(
      text,
      /purge_everything/,
      `${WORKFLOW}:${start} purges everything. That empties the JS, CSS and image copies that never go stale. Rule: ${GUIDE}, Cross-module behaviour row 12.`
    );
    assert.doesNotMatch(
      text,
      /\/assets\//,
      `${WORKFLOW}:${start} lists /assets/. Those files never go stale, so a purge only makes the next visitor wait. Rule: ${GUIDE}, Cross-module behaviour row 12.`
    );
    assert.match(text, /"files"/, `${WORKFLOW}:${start} has no purge by "files". Rule: ${GUIDE}, Cross-module behaviour row 12.`);
    assert.match(text, /"prefixes"/, `${WORKFLOW}:${start} has no purge by "prefixes". Rule: ${GUIDE}, Cross-module behaviour row 12.`);
  });

  test("every top-level folder and page file of frontend/ is purged or named as an exception", () => {
    const { text, start } = purgeStepText();
    const entries = fs.readdirSync(path.join(REPO, "frontend"), { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (entry.name in PURGE_FOLDER_EXCEPTIONS) continue;
        assert.ok(
          text.includes(`"${ORIGIN_HOST}/${entry.name}/"`),
          `${WORKFLOW}:${start} does not purge the prefix ${ORIGIN_HOST}/${entry.name}/. Its pages keep their old HTML at the edge for a day after a deploy. Add the prefix, or name the folder in PURGE_FOLDER_EXCEPTIONS with a reason. Rule: ${GUIDE}, Cross-module behaviour row 12.`
        );
      } else if (/\.(html|txt|xml)$/.test(entry.name)) {
        if (entry.name in PURGE_FILE_EXCEPTIONS) continue;
        const url = entry.name === "index.html" ? `https://${ORIGIN_HOST}/` : `https://${ORIGIN_HOST}/${entry.name}`;
        assert.ok(
          text.includes(`"${url}"`),
          `${WORKFLOW}:${start} does not purge ${url}. It keeps its old HTML at the edge for a day after a deploy. Add the URL, or name the file in PURGE_FILE_EXCEPTIONS with a reason. Rule: ${GUIDE}, Cross-module behaviour row 12.`
        );
      }
    }
  });

  test("every purge exception names an entry that still exists", () => {
    for (const name of Object.keys(PURGE_FOLDER_EXCEPTIONS)) {
      assert.ok(fs.existsSync(path.join(REPO, "frontend", name)), `PURGE_FOLDER_EXCEPTIONS names frontend/${name}, which is missing. Remove the exception.`);
    }
    for (const name of Object.keys(PURGE_FILE_EXCEPTIONS)) {
      assert.ok(fs.existsSync(path.join(REPO, "frontend", name)), `PURGE_FILE_EXCEPTIONS names frontend/${name}, which is missing. Remove the exception.`);
    }
  });
});

// ── Row 8: one deploy at a time ───────────────────────────────────────────────

describe(`${GUIDE} row 8: one deploy at a time`, () => {
  test(`${WORKFLOW} has a deploy concurrency group that never cancels a running deploy`, () => {
    const text = withoutHashComments(read(WORKFLOW));
    assert.match(
      text,
      /concurrency:\s*\n\s*group:\s*deploy\s*\n\s*cancel-in-progress:\s*false/,
      `${WORKFLOW} must declare "concurrency" with group "deploy" and cancel-in-progress false. Rule: ${GUIDE}, Cross-module behaviour row 8.`
    );
  });

  test(`${WEBHOOK} answers 409 while a deploy runs`, () => {
    const text = read(WEBHOOK);
    const message = `${WEBHOOK} no longer sends a 409. Two deploys could run together. Rule: ${GUIDE}, Cross-module behaviour row 8.`;
    assert.match(text, /ERRORS\.DEPLOY_IN_PROGRESS/, message);
    assert.equal(require("../lib/error-codes").DEPLOY_IN_PROGRESS.httpStatus, 409, message);
  });
});

// ── Row 10: a claude/** branch is promoted to main and then deployed ──────────

const PROMOTE_WORKFLOW = ".github/workflows/promote-claude-branch.yml";

describe(`${GUIDE} row 10: claude branch promotion`, () => {
  test(`${PROMOTE_WORKFLOW} runs on claude/** pushes and starts deploy.yml by dispatch`, () => {
    const text = withoutHashComments(read(PROMOTE_WORKFLOW));
    assert.match(
      text,
      /branches:\s*\[\s*'claude\/\*\*'\s*\]/,
      `${PROMOTE_WORKFLOW} must trigger on pushes to claude/**. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
    assert.match(
      text,
      /gh workflow run deploy\.yml --ref main/,
      `${PROMOTE_WORKFLOW} must start deploy.yml with "gh workflow run". A push made with the workflow token never triggers deploy.yml. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
  });

  test(`${PROMOTE_WORKFLOW} runs the api tests and the admin/frontend tests before Push main`, () => {
    const text = withoutHashComments(read(PROMOTE_WORKFLOW));
    const api = text.indexOf("name: Run api tests");
    const frontend = text.indexOf("name: Run admin and frontend tests");
    const push = text.indexOf("name: Push main");
    assert.ok(
      api !== -1 && frontend !== -1 && push !== -1,
      `${PROMOTE_WORKFLOW} must have the steps "Run api tests", "Run admin and frontend tests" and "Push main". Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
    assert.ok(
      api < push && frontend < push,
      `${PROMOTE_WORKFLOW} line ${lineOf(text, push)}: "Push main" must come after both test steps, or a red test reaches main. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
    const stepText = text.slice(frontend, push);
    assert.match(
      stepText,
      /if: steps\.merge\.outputs\.changed == 'true'/,
      `${PROMOTE_WORKFLOW} line ${lineOf(text, frontend)}: the admin/frontend step must keep its changed == 'true' condition. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
    assert.match(
      stepText,
      /set -euo pipefail/,
      `${PROMOTE_WORKFLOW} line ${lineOf(text, frontend)}: the admin/frontend step must keep "set -euo pipefail", or a failing node --test behind the pipe is ignored. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
    assert.match(
      stepText,
      /find admin frontend -name '\*\.test\.js'.*\n?.*xargs -0 node --test/,
      `${PROMOTE_WORKFLOW} line ${lineOf(text, frontend)}: the admin/frontend step must run every *.test.js with node --test. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
  });

  test(`scripts/send-to-main.sh pushes to a claude/ branch that the promote workflow listens to`, () => {
    const text = withoutHashComments(read("scripts/send-to-main.sh"));
    assert.match(
      text,
      /claude\/send-/,
      `scripts/send-to-main.sh must push to a claude/ branch. ${PROMOTE_WORKFLOW} only runs for claude/**. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
  });

  test(`${WORKFLOW} keeps its workflow_dispatch trigger`, () => {
    const text = withoutHashComments(read(WORKFLOW));
    assert.match(
      text,
      /workflow_dispatch:/,
      `${WORKFLOW} lost workflow_dispatch. ${PROMOTE_WORKFLOW} can no longer start a deploy. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
  });
});

// ── Row 10: the Python of the merge tests ─────────────────────────────────────

const setsPythonBeforeTests = (workflow) =>
  /python-version: '3\.14'[\s\S]*npm test/.test(workflow);

describe(`${GUIDE} row 10: the merge tests run with Python 3.14`, () => {
  test("row 10: the tests that gate a merge run with Python 3.14", () => {
    const workflow = read(".github/workflows/promote-claude-branch.yml");
    assert.ok(
      setsPythonBeforeTests(workflow),
      `.github/workflows/promote-claude-branch.yml does not set Python 3.14 before the tests. Rule: ${GUIDE}, Cross-module behaviour row 10.`
    );
    assert.ok(!setsPythonBeforeTests(workflow.replace("'3.14'", "'3.12'")), "The scan cannot fail.");
  });
});

// ── Row 11: the sync-to-home skill leads the manual pull ──────────────────────

const SYNC_SKILL = "setup/SKILLS/!SyncToHome/SKILL.md";
const SYNC_SKILL_LINK = ".claude/skills/sync-to-home";

describe(`${GUIDE} row 11: sync-to-home skill`, () => {
  test(`${SYNC_SKILL} names both scripts and the project folder`, () => {
    const text = read(SYNC_SKILL);
    for (const needle of [
      "scripts/send-to-main.sh",
      "scripts/pull-from-github.sh",
      "cd /Users/lukeishammacbookair/Developer/thejesuswebsite",
      "git check-ignore -v",
      "set -o noclobber",
      "setup/ISSUES/issues.md",
      "files ~~ issue ~~ rule ~~ plan",
    ]) {
      assert.ok(
        text.includes(needle),
        `${SYNC_SKILL} must contain "${needle}". Luke copies these steps into Terminal. Rule: ${GUIDE}, Cross-module behaviour row 11.`
      );
    }
  });

  test(`${SYNC_SKILL_LINK} points at the skill folder`, () => {
    assert.ok(
      fs.existsSync(path.join(REPO, SYNC_SKILL_LINK, "SKILL.md")),
      `${SYNC_SKILL_LINK} does not lead to a SKILL.md. The cloud session cannot find the skill. Rule: ${GUIDE}, Cross-module behaviour row 11. If the link is a plain file, check that git config core.symlinks is not false, then check the file out again.`
    );
  });

  test("the scripts that the skill names exist", () => {
    for (const script of ["scripts/send-to-main.sh", "scripts/pull-from-github.sh"]) {
      assert.ok(fs.existsSync(path.join(REPO, script)), `${script} is missing. ${SYNC_SKILL} tells Luke to run it. Rule: ${GUIDE}, Cross-module behaviour row 11.`);
    }
  });
});

// ── Shape: the cross-module table has the template columns (CORE-3) ───────────

describe(`${GUIDE} cross-module table: template columns and row numbers`, () => {
  const guideText = read(GUIDE);
  const section = guideText.split("## 4. Cross-module behaviour")[1] ?? "";
  const rows = section
    .split("\n")
    .filter((line) => /^\|/.test(line))
    .slice(2);

  test("the header is # | Must hold | Other side | Breaks silently if violated", () => {
    const header = section.split("\n").find((line) => /^\|/.test(line));
    assert.ok(
      header && header.trim() === "| # | Must hold | Other side | Breaks silently if violated |",
      `${GUIDE}: the cross-module table header is "${header}". CORE-3 sets the columns to # | Must hold | Other side | Breaks silently if violated. Rule: ${GUIDE}, Cross-module behaviour.`
    );
  });

  test("the rows are numbered 1 to N in order, so the row numbers the tests cite stay valid", () => {
    const numbers = rows.map((row) => Number(row.split("|")[1].trim()));
    const expected = rows.map((_, i) => i + 1);
    assert.deepEqual(numbers, expected, `${GUIDE}: the cross-module rows must be numbered 1 to ${rows.length} in order. Rule: ${GUIDE}, Cross-module behaviour.`);
  });
});

// ── Row 15: Pages publishes the module map, art styles, illustrated Bibles and illustration styles pages, and nothing else ──

const PAGES_WORKFLOW = ".github/workflows/pages.yml";
const MODULE_MAP = "modules.html";
const ART_STYLES = "art-styles.html";
const BIBLES = "illustrated-bibles.html";
const STYLES = "illustration-styles.html";
const STYLES_SCRIPT = "illustration-lint.mjs";
const APP_GUIDE = "setup/ARCHITECTURE/Website_guide.md";

const layerPairs = (text, pattern) =>
  [...text.matchAll(pattern)].map((m) => `${m[1]} ${m[2]}`).sort();

describe(`${GUIDE} row 15: the module map`, () => {
  test(`${PAGES_WORKFLOW} publishes only ${MODULE_MAP}, ${ART_STYLES}, ${BIBLES}, ${STYLES} and ${STYLES_SCRIPT}`, () => {
    const text = withoutHashComments(read(PAGES_WORKFLOW));
    const copies = [...text.matchAll(/^\s*cp\s+(.+?)\s*$/gm)].map((m) => m[1]);
    assert.deepEqual(
      copies,
      [`${MODULE_MAP} _site/index.html`, `${ART_STYLES} _site/${ART_STYLES}`, `${BIBLES} _site/${BIBLES}`, `${STYLES} _site/${STYLES}`, `${STYLES_SCRIPT} _site/${STYLES_SCRIPT}`],
      `${PAGES_WORKFLOW} must copy only ${MODULE_MAP}, ${ART_STYLES}, ${BIBLES}, ${STYLES} and ${STYLES_SCRIPT}. Rule: ${GUIDE}, Cross-module behaviour row 15.`
    );
    assert.match(text, /path:\s*_site\s*$/m, `${PAGES_WORKFLOW} must upload _site, not the repository. Rule: ${GUIDE}, Cross-module behaviour row 15.`);
  });

  test("each published page links back to the repository on GitHub", () => {
    for (const page of [MODULE_MAP, ART_STYLES, BIBLES, STYLES]) {
      assert.match(read(page), /<a href="https:\/\/github\.com\/lukeisham\/thejesuswebsite">/, `${page} must link back to the repository. Rule: ${GUIDE}, Cross-module behaviour row 15.`);
    }
  });

  test(`${BIBLES} has a linked figure with alt text in every period`, () => {
    const sections = [...read(BIBLES).matchAll(/<section id="([^"]+)">([\s\S]*?)<\/section>/g)];
    assert.ok(sections.length > 0, `${BIBLES}: no section found, so this scan cannot work. Rule: ${GUIDE}, Cross-module behaviour row 15.`);
    for (const [, id, body] of sections) {
      assert.match(
        body,
        /<figure>\s*<a href="https?:\/\/[^"]+"><img src="https?:\/\/[^"]+" alt="[^"]+" loading="lazy"><\/a>\s*<figcaption>[\s\S]*?<\/figcaption>\s*<\/figure>/,
        `${BIBLES}#${id}: the period needs a figure whose picture links to its source and has alt text. Rule: ${GUIDE}, Cross-module behaviour row 15.`
      );
    }
  });

  test(`${MODULE_MAP} has the layer numbers and names of ${APP_GUIDE}`, () => {
    const table = read(APP_GUIDE).split("\n## 5. Layers\n")[1]?.split("\n## ")[0] ?? "";
    const inGuide = layerPairs(table, /^\| (\d) \| ([^|]+?) \|/gm);
    const inPage = layerPairs(read(MODULE_MAP), /layer: (\d), name: "([^"]+)"/g);
    assert.ok(inGuide.length > 0, `${APP_GUIDE}: no layer rows found, so this scan cannot work.`);
    assert.deepEqual(inPage, inGuide, `${MODULE_MAP} and ${APP_GUIDE} disagree on the layers. Rule: ${GUIDE}, Cross-module behaviour row 15.`);
  });

});

// ── Row 16: a push to main checks the module map ──────────────────────────────

const CHECK_WORKFLOW = ".github/workflows/check-modules.yml";

describe(`${GUIDE} row 16: the module map check`, () => {
  test(`${CHECK_WORKFLOW} runs both test files on a push to main`, () => {
    const text = withoutHashComments(read(CHECK_WORKFLOW));
    assert.match(text, /push:\s*\n\s*branches:\s*\[main\]/, `${CHECK_WORKFLOW} must run on a push to main. Rule: ${GUIDE}, Cross-module behaviour row 16.`);
    assert.match(
      text,
      /node --test tests\/guide-modules\.test\.js tests\/guide-deployment\.test\.js/,
      `${CHECK_WORKFLOW} must run both test files. Rule: ${GUIDE}, Cross-module behaviour row 16.`
    );
  });
});

// ── Cache lifetimes ──

const NGINX = "deploy/nginx.conf";
const { cacheControlOf, locationBlocks, NGINX_HTML, NGINX_ASSET_CODE, NGINX_ASSET_OTHER, NGINX_ASSET_MAPS } = require("../scripts/check-live-headers");

// Rows 18 to 22: the Cache-Control of each static location in nginx. A year is
// safe only where the URL changes when the file changes: JS and CSS carry a
// deploy stamp, and a replaced image gets a new filename. Cloudflare holds an
// HTML page for longer by a Cache Rule in the dashboard, which no test can see
// (check-live-headers.js can). A browser copy of a page cannot be purged, so a
// longer HTML value here keeps old HTML in browsers after a deploy.
const YEAR_IMMUTABLE = "public, max-age=31536000, immutable";
const LOCATION_RULES = [
  { row: 18, header: NGINX_ASSET_CODE, expect: `exactly "${YEAR_IMMUTABLE}"`, holds: (value) => value === YEAR_IMMUTABLE, why: "Versioned JS and CSS are immutable for a year. Another value makes every visit revalidate, or keeps old code." },
  { row: 19, header: NGINX_ASSET_OTHER, expect: `exactly "${YEAR_IMMUTABLE}"`, holds: (value) => value === YEAR_IMMUTABLE, why: "Images keep stable URLs for a year. A replaced image gets a new filename." },
  { row: 19, header: NGINX_ASSET_MAPS, expect: "must-revalidate and no immutable", holds: (value) => /must-revalidate/.test(value) && !/immutable/.test(value), why: "A map SVG keeps its filename when the generator rewrites it, so a browser must revalidate." },
  { row: 20, header: NGINX_HTML, expect: 'exactly "public, max-age=60"', holds: (value) => value === "public, max-age=60", why: "A browser copy cannot be purged, so a longer value keeps old HTML after a deploy." },
  { row: 21, header: "/admin/", expect: 'exactly "no-cache"', holds: (value) => value === "no-cache", why: "Admin pages always revalidate, so an editor never sees an old admin page." },
  { row: 22, header: "/assets/data/", expect: 'exactly "no-cache"', holds: (value) => value === "no-cache", why: "A deploy rewrites this JSON at the same URL, so a year-long cache would keep old data in browsers." },
];

describe(`${GUIDE} rows 18 to 22: each nginx location keeps its Cache-Control`, () => {
  const text = read(NGINX);

  for (const { row, header, expect, holds, why } of LOCATION_RULES) {
    test(`row ${row}: "location ${header}" sets Cache-Control once, ${expect}`, () => {
      const block = locationBlocks(text).find((candidate) => candidate.header === header);
      assert.ok(block, `${NGINX} has no "location ${header}" block, so its Cache-Control cannot be checked. Rule: ${GUIDE}, row ${row}.`);
      const values = cacheControlOf(text, header);
      assert.equal(values.length, 1, `${NGINX}:${lineOf(text, block.start)} "location ${header}" must set Cache-Control once, and it sets it ${values.length} times. Rule: ${GUIDE}, row ${row}.`);
      assert.ok(holds(values[0]), `${NGINX}:${lineOf(text, block.start)} "location ${header}" sends "${values[0]}", and it must be ${expect}. ${why} Rule: ${GUIDE}, row ${row}.`);
    });
  }

  // `^~` on the /assets/ prefix would make nginx skip the regex locations for
  // JS, CSS and maps, so they would all take the year-long image rule.
  test("rows 18 and 19: the /assets/ prefix location has no ^~ modifier", () => {
    assert.ok(
      !locationBlocks(text).some((block) => /^\^~\s*\/assets\/$/.test(block.header)),
      `${NGINX} has "location ^~ /assets/". That modifier makes nginx skip the regex locations for JS, CSS and maps, so they all take the image rule. Rule: ${GUIDE}, rows 18 and 19.`
    );
  });
});

const { PRELOAD_PAGES } = require("../scripts/preload-modules");
const { CONTENT_PAGES } = require("../config/content-pages");

// Row 23: module preload links are written at deploy by api/scripts/preload-modules.js.
// A block that was committed carries the stamps of an old deploy, so the links
// would name files that the page no longer imports.
const PRELOAD_MARKER = "<!-- modulepreload -->";

/** Every .html file below `relDir`, as repo-relative paths. */
function htmlFilesUnder(relDir) {
  const found = [];
  for (const entry of fs.readdirSync(path.join(REPO, relDir), { withFileTypes: true })) {
    const rel = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") found.push(...htmlFilesUnder(rel));
    } else if (entry.name.endsWith(".html")) {
      found.push(rel);
    }
  }
  return found;
}

describe(`${GUIDE} row 23: no committed file holds the module preload block`, () => {
  test(`no .html file under frontend/ contains ${PRELOAD_MARKER}`, () => {
    for (const file of htmlFilesUnder("frontend")) {
      const text = read(file);
      const at = text.indexOf(PRELOAD_MARKER);
      assert.equal(
        at,
        -1,
        `${file}:${at === -1 ? 0 : lineOf(text, at)} holds a committed ${PRELOAD_MARKER} block. deploy.sh writes it with api/scripts/preload-modules.js, and a committed block carries old version stamps. Remove it. Rule: ${GUIDE}, row 23.`
      );
    }
  });
});

// Row 23: which pages get the module preload. A page type earns an entry in
// PRELOAD_PAGES when its median LCP is at least 150 ms lower with the preload.
// These pages were measured and do not, so no entry may name them. A content
// template that is in this list is exempt from the "every template is named"
// check. Measured as median LCP with against without the preload.
const NOT_PRELOADED = {
  "frontend/index.html": "Home: 2406 against 2405 ms.",
  "frontend/news-and-blog/news/index.html": "List page: 2709 against 2557 ms, so it is slower with the preload.",
  "frontend/evidence/timeline/index.html": "Timeline: 3757 against 3766 ms, and first paint 600 ms later.",
  "frontend/diagrams/thematic.html": "Arbor: 2258 against 2409 ms. The gain is at the noise floor and first paint is 375 ms later.",
  "frontend/evidence/maps/galilee.html": "Maps: 2708 against 2708 ms, and first paint 150 ms later.",
  "frontend/debate/index.html": "Debate: 1806 against 1957 ms. The gain is at the noise floor and the page already passes.",
  "frontend/resources/index.html": "Resources: 2032 against 2032 ms.",
  "frontend/evidence/[slug].html": "Evidence: with the text and picture in the HTML, applied 2110 and 2103 against 1735 and 1712 ms, so it is slower with the preload (D-224).",
};

/** Every .html file below frontend/ as a repo-relative path with forward slashes. */
function frontendPages() {
  return htmlFilesUnder("frontend");
}

const named = (page) => PRELOAD_PAGES.some((rule) => rule.test.test(page));

describe(`${GUIDE} row 23: the pages that get the module preload`, () => {
  test("every content template is named by PRELOAD_PAGES, or is in NOT_PRELOADED", () => {
    for (const { templatePath } of Object.values(CONTENT_PAGES)) {
      const page = path.relative(REPO, templatePath).split(path.sep).join("/");
      if (page in NOT_PRELOADED) continue;
      assert.ok(
        named(page),
        `${page} is a content template that no PRELOAD_PAGES entry names, so its script chain loads one level at a time. Add an entry in api/scripts/preload-modules.js after you measure it, or name it in NOT_PRELOADED with the measured reason. Rule: ${GUIDE}, row 23.`
      );
    }
  });

  test("every PRELOAD_PAGES entry names at least one page under frontend/", () => {
    const pages = frontendPages();
    for (const rule of PRELOAD_PAGES) {
      assert.ok(
        pages.some((page) => rule.test.test(page)),
        `A PRELOAD_PAGES entry (${rule.reason}) matches no page under frontend/, so it is stale. Remove it from api/scripts/preload-modules.js. Rule: ${GUIDE}, row 23.`
      );
    }
  });

  test("no page that was measured and gained nothing is named by PRELOAD_PAGES", () => {
    for (const [page, reason] of Object.entries(NOT_PRELOADED)) {
      assert.ok(fs.existsSync(path.join(REPO, page)), `NOT_PRELOADED names ${page} (${reason}), but the file is missing. Remove the exception.`);
      assert.ok(
        !named(page),
        `${page} is named by PRELOAD_PAGES, but it was measured and does not gain from the preload (${reason}). The links delay its first paint. Rule: ${GUIDE}, row 23.`
      );
    }
  });
});

// ── npm folders ──

// The walk skips folders that hold no npm package of this site: installed
// packages, git data, agent worktrees (whole copies of the repo under
// .claude/), and the Python tooling that deploy.sh never installs.
const SKIPPED_DIRS = new Set(["node_modules", ".git", ".claude", "Wikipedia algorithm"]);

// Folders (relative to the repo root) that hold a package.json.
function findPackageFolders(dir = REPO) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && !SKIPPED_DIRS.has(entry.name)) {
      found.push(...findPackageFolders(full));
    } else if (entry.isFile() && entry.name === "package.json") {
      found.push(path.relative(REPO, dir));
    }
  }
  return found.sort();
}

// Names of the ranges that differ between package.json and the root entry of
// its lock. Both objects are parsed JSON, so the failure path needs no file.
function findLockDrift(packageJson, lockJson) {
  const wanted = packageJson.dependencies ?? {};
  const locked = lockJson.packages?.[""]?.dependencies ?? {};
  const names = new Set([...Object.keys(wanted), ...Object.keys(locked)]);
  return [...names].filter((name) => wanted[name] !== locked[name]);
}

const packageFolders = findPackageFolders();

// ── Row 24: the lock root entry matches package.json ───────────────────────────

describe(`${GUIDE} row 24: package-lock.json matches package.json`, () => {
  test("finds the npm folders to scan", () => {
    assert.ok(packageFolders.length > 0, "No package.json found. The folder walk is broken.");
  });

  test("findLockDrift names a range that differs", () => {
    const drift = findLockDrift(
      { dependencies: { express: "^4.20.0" } },
      { packages: { "": { dependencies: { express: "^4.19.2" } } } }
    );
    assert.deepEqual(drift, ["express"]);
  });

  for (const folder of packageFolders) {
    test(`${folder}/package-lock.json lists the same ranges as ${folder}/package.json`, () => {
      const lockPath = `${folder}/package-lock.json`;
      assert.ok(
        fs.existsSync(path.join(REPO, lockPath)),
        `${lockPath} is missing. Commit the lock next to package.json. Rule: ${GUIDE}, row 24.`
      );
      const drift = findLockDrift(JSON.parse(read(`${folder}/package.json`)), JSON.parse(read(lockPath)));
      assert.deepEqual(
        drift,
        [],
        `${folder}/package.json and ${lockPath} disagree on: ${drift.join(", ")}. ` +
          `Run npm install in ${folder} and commit the lock. Rule: ${GUIDE}, row 24.`
      );
    });
  }
});

// ── Row 25: deploy.sh installs every npm folder ────────────────────────────────

describe(`${GUIDE} row 25: deploy.sh installs every package.json folder`, () => {
  const deploy = read(DEPLOY_SH);

  // deploy.sh names each folder once, as NAME_DIR="$PROJECT_DIR/<folder>".
  const variableOf = (folder) => {
    const match = deploy.match(new RegExp(`^(\\w+_DIR)="\\$PROJECT_DIR/${folder}"`, "m"));
    return match?.[1];
  };

  for (const folder of packageFolders) {
    test(`${DEPLOY_SH} has an install_dependencies call for ${folder}`, () => {
      const variable = variableOf(folder);
      assert.ok(
        variable,
        `${DEPLOY_SH} defines no *_DIR variable for ${folder}. Add one, then an install_dependencies call. Rule: ${GUIDE}, row 25.`
      );
      const call = new RegExp(`^install_dependencies\\s+\\S+\\s+"\\$${variable}"`, "m");
      assert.match(
        deploy,
        call,
        `${DEPLOY_SH} never calls install_dependencies for ${folder} ("$${variable}"). ` +
          `The server then lacks its packages. Rule: ${GUIDE}, row 25.`
      );
    });
  }
});

// ── Workflows ──

const WORKFLOWS = ".github/workflows";

// Row 28: the Actions setting allows GitHub's own actions and this account's.
// "./" is an action kept in this repository.
const ALLOWED_PREFIXES = ["actions/", "github/", "lukeisham/", "./"];

function workflowFiles() {
  return fs
    .readdirSync(path.join(REPO, WORKFLOWS))
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .map((name) => `${WORKFLOWS}/${name}`);
}

// Every `uses:` value in a workflow, with its line number. A commented-out
// line is skipped.
function usesLines(text) {
  const found = [];
  text.split("\n").forEach((line, i) => {
    const match = line.match(/^\s*(?:-\s+)?uses:\s*["']?([^"'\s#]+)/);
    if (match) found.push({ value: match[1], line: i + 1 });
  });
  return found;
}

// The `uses:` values that come from an owner the Actions setting refuses.
function disallowedUses(text) {
  return usesLines(text).filter(({ value }) => !ALLOWED_PREFIXES.some((p) => value.startsWith(p)));
}

// Row 29: a top-level `permissions:` key, at the start of a line.
function hasTopLevelPermissions(text) {
  return /^permissions:/m.test(text);
}

// The checks must be able to fail, or a passing run proves nothing.
describe(`${GUIDE} rows 28 and 29: the checks can fail`, () => {
  test("a third-party action is reported", () => {
    const sample = "steps:\n  - uses: someone/tool@v1\n  - uses: actions/checkout@v4\n";
    assert.deepEqual(disallowedUses(sample), [{ value: "someone/tool@v1", line: 2 }]);
  });

  test("a workflow with only a job-level permissions block is reported", () => {
    assert.equal(hasTopLevelPermissions("jobs:\n  build:\n    permissions:\n      contents: read\n"), false);
    assert.equal(hasTopLevelPermissions("permissions:\n  contents: read\n"), true);
  });
});

describe(`${GUIDE} row 28: workflows use only allowed actions`, () => {
  test("the scan finds at least one uses: line", () => {
    const total = workflowFiles().reduce((n, f) => n + usesLines(read(f)).length, 0);
    assert.ok(total > 0, `No uses: line found in ${WORKFLOWS}. The scan is broken. Rule: ${GUIDE}, row 28.`);
  });

  for (const file of workflowFiles()) {
    test(file, () => {
      for (const { value, line } of disallowedUses(read(file))) {
        assert.fail(
          `${file}:${line} uses ${value}, which the Actions setting refuses. ` +
            `Use an action from ${ALLOWED_PREFIXES.join(", ")}. Rule: ${GUIDE}, row 28.`
        );
      }
    });
  }
});

describe(`${GUIDE} row 29: every workflow declares its token permissions`, () => {
  for (const file of workflowFiles()) {
    test(file, () => {
      assert.ok(
        hasTopLevelPermissions(read(file)),
        `${file}:1 has no top-level permissions: block. Add one that names only what the workflow needs. Rule: ${GUIDE}, row 29.`
      );
    });
  }
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/deployment.md";
  const FILES_PIC = {"nginx": "deploy/nginx.conf", "guide": "setup/ARCHITECTURE/deployment.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.nginx.includes("location = /api/uploads") && t.nginx.includes("client_max_body_size 5m") &&
    t.nginx.includes("location /uploads/") && t.nginx.includes("immutable") &&
    t.guide.includes("client_max_body_size"));
  describe(`${GUIDE_PIC} row 35: upload body-size limit and uploads cache header`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 35: upload body-size limit and uploads cache header.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 35: upload body-size limit and uploads cache header.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["nginx", "client_max_body_size 5m", "client_max_body_size 1m"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 35: upload body-size limit and uploads cache header.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 35: upload body-size limit and uploads cache header.`);
      }
    });
  });
}

// ── Row 38: the MCP listing workflow starts by hand and runs a checked release ──

const PUBLISH_WORKFLOW = ".github/workflows/publish-mcp-listing.yml";

/** Each way the workflow breaks row 38, as a message; empty when it holds. */
const publishWorkflowBreaks = (text) => [
  !/^on:\n  workflow_dispatch: \{\}\n\n/m.test(text) && "on: holds more than workflow_dispatch",
  !text.includes("mcp-publisher login github-oidc") && "the sign-in is not login github-oidc",
  /secrets\./.test(text) && "the workflow reads a secret",
  !/MCP_PUBLISHER_VERSION: v\d+\.\d+\.\d+\n/.test(text) && "MCP_PUBLISHER_VERSION is not a pinned release",
  !/MCP_PUBLISHER_SHA256: [0-9a-f]{64}\n/.test(text) && "MCP_PUBLISHER_SHA256 is not a SHA-256 hash",
  !text.includes("| sha256sum --check") && "the download is not checked against the hash",
].filter(Boolean);

describe(`${GUIDE} row 38: the MCP listing workflow`, () => {
  test(`${PUBLISH_WORKFLOW} starts by hand and runs the pinned, checked release`, () => {
    const breaks = publishWorkflowBreaks(read(PUBLISH_WORKFLOW));
    assert.deepEqual(breaks, [], `${PUBLISH_WORKFLOW}: ${breaks.join("; ")}. Rule: ${GUIDE}, row 38.`);
  });

  test("a workflow that also runs on push is reported", () => {
    const text = read(PUBLISH_WORKFLOW).replace("  workflow_dispatch: {}\n", "  workflow_dispatch: {}\n  push:\n    branches: [main]\n");
    assert.deepEqual(publishWorkflowBreaks(text), ["on: holds more than workflow_dispatch"]);
  });
});

// ── Row 39: a failed migration stops the deploy, and the database is checked ──

/** Each way deploy.sh breaks row 39, as a message; empty when it holds. */
const migrationSafetyBreaks = (text) => {
  const code = withoutHashComments(text);
  return [
    !/^set -euo pipefail$/m.test(code) && "a failed step does not stop the script",
    !/^node "\$API_DIR\/scripts\/apply-migrations\.js" --db "\$DB_FILE"$/m.test(code) && "the runner is missing, or its failure is ignored",
    !/check-schema\.js" --db "\$DB_FILE" \|\|\s*echo/.test(code) && "the database check is missing, or can fail the deploy",
  ].filter(Boolean);
};

describe(`${GUIDE} row 39: safe migrations`, () => {
  test(`${DEPLOY_SH} stops at a failed migration and checks the database`, () => {
    const breaks = migrationSafetyBreaks(read(DEPLOY_SH));
    assert.deepEqual(breaks, [], `${DEPLOY_SH}: ${breaks.join("; ")}. Rule: ${GUIDE}, row 39.`);
  });

  test("a deploy that ignores a failure or lacks the check is reported", () => {
    const text = read(DEPLOY_SH)
      .replace("set -euo pipefail", "set -uo pipefail")
      .replace('apply-migrations.js" --db "$DB_FILE"', 'apply-migrations.js" --db "$DB_FILE" || true')
      .replace('check-schema.js" --db', 'other.js" --db');
    assert.equal(migrationSafetyBreaks(text).length, 3);
  });
});

// ── Row 40: the pages at the retired evidence address are removed ─────────────

/** Each way the two files break row 40, as a message; empty when it holds. */
const retiredEvidenceBreaks = (deploy, nginx) =>
  [
    !/^rm -rf "\$PROJECT_DIR\/frontend\/evidence\/single"$/m.test(withoutHashComments(deploy)) &&
      `${DEPLOY_SH} no longer removes frontend/evidence/single/`,
    !/location \^~ \/evidence\/single\/ \{\s*rewrite [^;]+ permanent;/.test(withoutHashComments(nginx)) &&
      "deploy/nginx.conf no longer redirects /evidence/single/, so the removed pages have no replacement",
  ].filter(Boolean);

describe(`${GUIDE} row 40: retired evidence pages`, () => {
  test(`${DEPLOY_SH} removes only what deploy/nginx.conf redirects`, () => {
    const breaks = retiredEvidenceBreaks(read(DEPLOY_SH), read("deploy/nginx.conf"));
    assert.deepEqual(breaks, [], `${breaks.join("; ")}. Rule: ${GUIDE}, row 40.`);
  });

  test("a missing removal or redirect is reported", () => {
    assert.equal(retiredEvidenceBreaks("", "").length, 2);
  });
});

// ── Row 41: the old blog address redirects to the corrected slug ──────────────

const BLOG_OLD = "/news-and-blog/blog/messanic-prophecies";
const BLOG_NEW = "/news-and-blog/blog/messianic-prophecies";
const BLOG_RENAME_MIGRATION = "database/migrations";

/** Each way the nginx file and the rename migration break row 41, as a message. */
const blogSlugRedirectBreaks = (nginx, migrationSql) => {
  const text = withoutHashComments(nginx);
  const bare = `location = ${BLOG_OLD} \\{\\s*return 301 ${BLOG_NEW};\\s*\\}`;
  const withHtml = `location = ${BLOG_OLD}\\.html \\{\\s*return 301 ${BLOG_NEW};\\s*\\}`;
  return [
    !new RegExp(bare).test(text) && `deploy/nginx.conf does not 301 ${BLOG_OLD}`,
    !new RegExp(withHtml).test(text) && `deploy/nginx.conf does not 301 ${BLOG_OLD}.html`,
    !migrationSql.includes("SET slug = 'messianic-prophecies'") && "the rename migration does not change the slug the redirect names",
  ].filter(Boolean);
};

describe(`${GUIDE} row 41: the old blog address redirects`, () => {
  test("deploy/nginx.conf and the rename migration name the same slug", () => {
    const migrationFile = fs.readdirSync(path.join(REPO, BLOG_RENAME_MIGRATION)).find((name) => name.endsWith("_rename_messianic_prophecies_slug.sql"));
    assert.ok(migrationFile, `no rename migration in ${BLOG_RENAME_MIGRATION}. Rule: ${GUIDE}, row 41.`);
    const breaks = blogSlugRedirectBreaks(read("deploy/nginx.conf"), read(`${BLOG_RENAME_MIGRATION}/${migrationFile}`));
    assert.deepEqual(breaks, [], `${breaks.join("; ")}. Rule: ${GUIDE}, row 41.`);
  });

  test("a missing redirect or rename is reported", () => {
    assert.equal(blogSlugRedirectBreaks("", "").length, 3);
  });
});

// ── Row 42: the old evidence addresses redirect ───────────────────────────────

describe(`${GUIDE} row 42: old evidence addresses redirect`, () => {
  const MODEL = "api/models/evidence.model.js";
  const filterKeys = () => [...read(MODEL).match(/const VALID_FILTERS = \[([\s\S]*?)\]/)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);

  const redirectsHold = (conf, keys) => {
    const text = withoutHashComments(conf);
    const listed = text.match(/\$request_uri ~ "\^\/evidence\/\\\?\(\.\*&\)\?\(([\w|]+)\)="/)?.[1].split("|") ?? [];
    return text.includes("rewrite ^/evidence/site-map(\\.html)?$ https://thejesuswebsite.org/evidence/ permanent;") &&
      text.includes("return 301 /evidence/list.html$is_args$args;") &&
      keys.length > 0 &&
      [...keys, "page"].sort().join() === listed.sort().join();
  };

  test("deploy/nginx.conf holds both redirects, with every filter key", () => {
    assert.ok(redirectsHold(read("deploy/nginx.conf"), filterKeys()),
      `deploy/nginx.conf lacks a redirect or a filter key of ${MODEL}. Rule: ${GUIDE}, row 42.`);
  });

  test("a missing filter key is rejected", () => {
    assert.ok(!redirectsHold(read("deploy/nginx.conf").replace("|map_location", ""), filterKeys()));
  });
});

// ── Row 43: a draft page is closed and unlisted ───────────────────────────────

describe(`${GUIDE} row 43: a draft page is closed and unlisted`, () => {
  const DRAFTS = ["jerusalem"];
  const others = () => fs.readdirSync(path.join(REPO, "frontend/diagrams"))
    .filter((name) => name.endsWith(".html") && !DRAFTS.includes(name.replace(".html", "")))
    .map((name) => `frontend/diagrams/${name}`);
  const closed = (conf, slug) => ["", "\\.html"].every((end) =>
    new RegExp(`location = /diagrams/${slug}${end} \\{[^}]*return 404;`).test(withoutHashComments(conf)));
  const listed = (page, slug) => new RegExp(`class="view-switch__item" href="/diagrams/${slug}\\.html"`).test(page);

  test("nginx answers each draft with a 404", () => {
    for (const slug of DRAFTS) assert.ok(closed(read("deploy/nginx.conf"), slug), `deploy/nginx.conf serves ${slug}. Rule: ${GUIDE}, row 43.`);
    assert.ok(!closed("", DRAFTS[0]));
  });

  test("no published page or sitemap lists a draft", () => {
    for (const slug of DRAFTS) {
      assert.deepEqual(others().filter((rel) => listed(read(rel), slug)), [], `a switch lists ${slug}. Rule: ${GUIDE}, row 43.`);
      for (const rel of ["api/scripts/generate-sitemap.js", "frontend/sitemap.xml"]) {
        assert.ok(!read(rel).includes(`/diagrams/${slug}`), `${rel} lists ${slug}. Rule: ${GUIDE}, row 43.`);
      }
    }
    assert.ok(listed(`<a class="view-switch__item" href="/diagrams/${DRAFTS[0]}.html">`, DRAFTS[0]));
  });
});

// ── Row 44: a moved diagram keeps its old address ───────────────────────────

test(`${GUIDE} row 44: each old diagram address redirects`, () => {
  const conf = withoutHashComments(read("deploy/nginx.conf"));
  const moved = { "dating-diagram": "life", "life-diagram": "life", "birth-diagram": "birth", "death-diagram": "death", arbor: "thematic" };
  for (const [from, to] of Object.entries(moved)) {
    for (const end of ["", "\\.html"]) {
      assert.match(conf, new RegExp(`location = /evidence/${from}${end} \\{\\s*return 301 /diagrams/${to}\\.html;`), `Rule: ${GUIDE}, row 44.`);
    }
    assert.ok(fs.existsSync(path.join(REPO, `frontend/diagrams/${to}.html`)), `Rule: ${GUIDE}, row 44.`);
  }
});
