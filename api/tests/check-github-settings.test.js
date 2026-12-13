const { test } = require("node:test");
const assert = require("node:assert/strict");

const { checkSettings } = require("../scripts/check-github-settings");

const REPO = "repos/{owner}/{repo}";

function replies() {
  return {
    [REPO]: {
      security_and_analysis: {
        secret_scanning: { status: "enabled" },
        secret_scanning_push_protection: { status: "enabled" },
      },
    },
    [`${REPO}/rulesets`]: [{ id: 7, name: "Protect main" }],
    [`${REPO}/rulesets/7`]: {
      enforcement: "active",
      conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
      bypass_actors: [],
    },
    [`${REPO}/rules/branches/main`]: [{ type: "non_fast_forward" }, { type: "deletion" }],
    [`${REPO}/actions/permissions`]: { enabled: true, allowed_actions: "selected", sha_pinning_required: false },
    [`${REPO}/actions/permissions/selected-actions`]: {
      github_owned_allowed: true,
      verified_allowed: false,
      patterns_allowed: [],
    },
    [`${REPO}/actions/permissions/workflow`]: {
      default_workflow_permissions: "read",
      can_approve_pull_request_reviews: false,
    },
    [`${REPO}/actions/permissions/fork-pr-contributor-approval`]: { approval_policy: "first_time_contributors" },
    [`${REPO}/vulnerability-alerts`]: null,
    [`${REPO}/automated-security-fixes`]: { enabled: true, paused: false },
    [`${REPO}/private-vulnerability-reporting`]: { enabled: true },
    [`${REPO}/code-scanning/default-setup`]: { state: "configured", query_suite: "default" },
    [`${REPO}/environments`]: { environments: [{ name: "github-pages" }] },
    [`${REPO}/hooks`]: [],
    [`${REPO}/keys`]: [],
    [`${REPO}/actions/secrets?per_page=100`]: { secrets: [{ name: "USED_KEY" }] },
    [`${REPO}/environments/github-pages/secrets?per_page=100`]: { secrets: [] },
  };
}

function reader(data) {
  return (endpoint) => {
    if (!(endpoint in data)) throw new Error("HTTP 404");
    return data[endpoint];
  };
}

function failures(data) {
  return checkSettings(reader(data), "token: ${{ secrets.USED_KEY }}").filter((r) => r.problems.length);
}

test("settings that match the guide all pass", () => {
  assert.deepEqual(failures(replies()), []);
});

test("a changed setting and an unread secret are reported", () => {
  const data = replies();
  data[`${REPO}/actions/permissions/workflow`].default_workflow_permissions = "write";
  data[`${REPO}/actions/secrets?per_page=100`].secrets.push({ name: "OLD_KEY" });

  assert.deepEqual(failures(data), [
    { name: "Workflow token", problems: ['default permission is "write", not "read"'] },
    { name: "Every Actions secret is read by a workflow", problems: ["OLD_KEY is stored, but no workflow reads it"] },
  ]);
});

test("a setting that cannot be read fails", () => {
  const data = replies();
  delete data[`${REPO}/vulnerability-alerts`];

  assert.deepEqual(
    failures(data).map((r) => r.name),
    ["Dependabot alerts, security updates, grouped updates"]
  );
});
