#!/usr/bin/env node
// Holds the values of the repository's settings on GitHub, and compares GitHub
// with them. The rules that they serve are rows 17 and 28 to 34 of
// setup/ARCHITECTURE/deployment.md.
//
// Run by hand only: node api/scripts/check-github-settings.js
// It needs the network and the owner's `gh` sign-in. The settings need admin
// access to read, so a CI run would need a stored token with that access.
//
// To change a setting, change it on GitHub and here in the same session, then
// run this file. A new secret is added only with the workflow that reads it. An
// agent never enters a password on a settings page.

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const WORKFLOWS_DIR = path.resolve(__dirname, "..", "..", ".github", "workflows");
const REPO = "repos/{owner}/{repo}";

// What GitHub shows on a settings page but not through its API.
const BY_HAND = [
  "Grouped security updates (Advanced Security)",
  "Installed GitHub Apps with access to this repository (your account, Applications)",
];

function differences(expected) {
  return Object.entries(expected)
    .filter(([, [actual, wanted]]) => JSON.stringify(actual) !== JSON.stringify(wanted))
    .map(([name, [actual, wanted]]) => `${name} is ${JSON.stringify(actual)}, not ${JSON.stringify(wanted)}`);
}

const CHECKS = [
  {
    setting: "Ruleset `Protect main`",
    run(read) {
      const summary = read(`${REPO}/rulesets`).find((r) => r.name === "Protect main");
      if (!summary) return ["there is no ruleset named Protect main"];
      const ruleset = read(`${REPO}/rulesets/${summary.id}`);
      // Every rule on main, from any ruleset: one more rule anywhere stops the
      // `Push main` step of promote-claude-branch.yml.
      const rules = read(`${REPO}/rules/branches/main`).map((r) => r.type);
      return differences({
        enforcement: [ruleset.enforcement, "active"],
        "included branches": [ruleset.conditions.ref_name.include, ["~DEFAULT_BRANCH"]],
        "excluded branches": [ruleset.conditions.ref_name.exclude, []],
        "bypass list": [ruleset.bypass_actors, []],
        "rules on main": [rules.sort(), ["deletion", "non_fast_forward"]],
      });
    },
  },
  {
    setting: "Actions permissions",
    run(read) {
      const permissions = read(`${REPO}/actions/permissions`);
      if (permissions.allowed_actions !== "selected") {
        return [`allowed actions is "${permissions.allowed_actions}", not "selected"`];
      }
      const selected = read(`${REPO}/actions/permissions/selected-actions`);
      return differences({
        "actions enabled": [permissions.enabled, true],
        "SHA pinning required": [permissions.sha_pinning_required, false],
        "GitHub's actions allowed": [selected.github_owned_allowed, true],
        "Marketplace creators allowed": [selected.verified_allowed, false],
        "extra allowed list": [selected.patterns_allowed, []],
      });
    },
  },
  {
    setting: "Workflow token",
    run(read) {
      const token = read(`${REPO}/actions/permissions/workflow`);
      return differences({
        "default permission": [token.default_workflow_permissions, "read"],
        "may approve pull requests": [token.can_approve_pull_request_reviews, false],
      });
    },
  },
  {
    setting: "Fork pull request workflows",
    run(read) {
      const fork = read(`${REPO}/actions/permissions/fork-pr-contributor-approval`);
      return differences({ "approval policy": [fork.approval_policy, "first_time_contributors"] });
    },
  },
  {
    setting: "Dependabot alerts, security updates, grouped updates",
    run(read) {
      // Answers with no body when alerts are on and with 404 when they are off,
      // so a failed read is the "off" case.
      read(`${REPO}/vulnerability-alerts`);
      const fixes = read(`${REPO}/automated-security-fixes`);
      return differences({
        "security updates enabled": [fixes.enabled, true],
        "security updates paused": [fixes.paused, false],
      });
    },
  },
  {
    setting: "Secret scanning, push protection",
    run(read) {
      const analysis = read(REPO).security_and_analysis;
      return differences({
        "secret scanning": [analysis?.secret_scanning?.status, "enabled"],
        "push protection": [analysis?.secret_scanning_push_protection?.status, "enabled"],
      });
    },
  },
  {
    setting: "Private vulnerability reporting",
    run(read) {
      const reporting = read(`${REPO}/private-vulnerability-reporting`);
      return differences({ enabled: [reporting.enabled, true] });
    },
  },
  {
    setting: "CodeQL",
    run(read) {
      const codeql = read(`${REPO}/code-scanning/default-setup`);
      return differences({
        state: [codeql.state, "configured"],
        "query suite": [codeql.query_suite, "default"],
      });
    },
  },
  {
    setting: "Environments",
    run(read) {
      const names = read(`${REPO}/environments`).environments.map((e) => e.name);
      return differences({ environments: [names, ["github-pages"]] });
    },
  },
  {
    setting: "Webhooks, deploy keys",
    run(read) {
      return differences({
        webhooks: [read(`${REPO}/hooks`).length, 0],
        "deploy keys": [read(`${REPO}/keys`).length, 0],
      });
    },
  },
  {
    // Row 30 of the deployment guide.
    setting: null,
    name: "Every Actions secret is read by a workflow",
    run(read, workflowText) {
      const stored = [
        ...read(`${REPO}/actions/secrets?per_page=100`).secrets,
        ...read(`${REPO}/environments/github-pages/secrets?per_page=100`).secrets,
      ];
      return stored
        .filter(({ name }) => !new RegExp(`secrets\\.${name}\\b`).test(workflowText))
        .map(({ name }) => `${name} is stored, but no workflow reads it`);
    },
  },
];

/**
 * Runs every check. A setting that cannot be read is a failure, never a pass.
 *
 * @param {(endpoint: string) => any} read Returns the parsed reply of one GET; throws when it fails.
 * @param {string} workflowText The text of every workflow file.
 * @returns {{name: string, problems: string[]}[]} One result for each check.
 */
function checkSettings(read, workflowText) {
  return CHECKS.map((check) => {
    const name = check.setting ?? check.name;
    try {
      return { name, problems: check.run(read, workflowText) };
    } catch (error) {
      return { name, problems: [`could not be read or is off: ${error.message}`] };
    }
  });
}

function ghRead(endpoint) {
  const output = execFileSync("gh", ["api", endpoint], {
    encoding: "utf8",
    timeout: 20000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return output.trim() ? JSON.parse(output) : null;
}

function readWorkflows() {
  return fs
    .readdirSync(WORKFLOWS_DIR)
    .map((file) => fs.readFileSync(path.join(WORKFLOWS_DIR, file), "utf8"))
    .join("\n");
}

function main() {
  const results = checkSettings(ghRead, readWorkflows());
  for (const { name, problems } of results) {
    console.log(`${problems.length ? "FAIL" : "PASS"}  ${name}`);
    for (const problem of problems) console.log(`      ${problem}`);
  }
  console.log("\nCheck by hand:");
  for (const item of BY_HAND) console.log(`  - ${item}`);

  const failed = results.filter((r) => r.problems.length).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed.`);
  if (failed) process.exit(1);
}

if (require.main === module) main();

module.exports = { checkSettings, SETTINGS: CHECKS.map((c) => c.setting).filter(Boolean) };
