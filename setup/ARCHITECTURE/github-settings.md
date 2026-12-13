# GitHub settings

The repository's protections live in GitHub's settings, outside the code. This guide keeps them in view, so that a change to a workflow or a habit does not quietly undo one.

**Source of truth:** the repository's Settings pages on GitHub — they win any disagreement with this doc.
**Spans:** `.github/workflows/`, `api/scripts/check-github-settings.js`, `scripts/send-to-main.sh`, `SECURITY.md`, `setup/ARCHITECTURE/deployment.md`, `setup/ARCHITECTURE/dependencies.md` — change one, check the others.

## 1. Invariants

| Must hold | Why | Breaks silently if violated |
| :-- | :-- | :-- |
| A workflow uses only actions from `actions/` or `github/`, or from a `lukeisham` repository | The Actions setting allows nothing else (D-108). CodeQL and the Pages deploy run GitHub's own actions | A third-party action is refused when the run starts, and a workflow that only runs on a schedule fails where nobody looks |
| The default workflow token is read-only, and every workflow declares its own `permissions:` block | A workflow gets only what it names, even if the default changes | A wider default gives every workflow write access to the repository, and nothing fails |
| Every Actions secret is read by a workflow in `.github/workflows/`. A secret that no workflow reads is deleted, and so is the key it opens | A secret nobody reads is still a working credential | A leaked old key still opens the server, and no workflow shows that it exists |
| Secret scanning and push protection stay on | Secrets live in `.env` and Actions secrets only (SR-5), and the repository is public | A pushed key is public before anyone sees it |
| A Dependabot pull request follows `dependencies.md` before it merges, and is never merged unread | A merge into `main` deploys to the live site | An update reaches the server without a test run or a check of the installed version |
| Private vulnerability reporting stays on, and `SECURITY.md` points to it | A reporter needs a private way in | A reporter opens a public issue that describes the hole |
| An installed GitHub App with access to this repository is one that the site or its tooling uses | An app keeps its access whether or not anything calls it | An unused app keeps read or write access, and nothing shows it |

`api/tests/guide-github-settings.test.js` checks the workflow side of rows 1 and 2: every `uses:` in `.github/workflows/` comes from an allowed owner, and every workflow has a top-level `permissions:` block. No test reads GitHub's settings themselves, because they are not in the repository.

`node api/scripts/check-github-settings.js` compares GitHub with section 2 and row 3. It is run by hand, with the owner's `gh` sign-in, and never in CI: a CI run would need a stored admin token. It lists what GitHub's API does not show, to check on the settings page.

## 2. Shape

| Setting | Value | Settings page |
| :-- | :-- | :-- |
| Ruleset `Protect main` | Active on the default branch. Restrict deletions and Block force pushes. Empty bypass list. Why it stops there: `deployment.md` row 17 | Rules → Rulesets |
| Actions permissions | Allow `lukeisham` and select actions. Allow actions created by GitHub. No Marketplace creators, no extra list, SHA pinning not required | Actions → General |
| Workflow token | Read repository contents and packages. Actions may not create or approve pull requests | Actions → General |
| Fork pull request workflows | Approval needed for first-time contributors | Actions → General |
| Dependabot alerts, security updates, grouped updates | On | Advanced Security |
| Secret scanning, push protection | On | Advanced Security |
| Private vulnerability reporting | On | Advanced Security |
| CodeQL | Default setup, default query suite | Advanced Security |
| Environments | `github-pages` only, used by `pages.yml` | Environments |
| Webhooks, deploy keys | None | Webhooks, Deploy keys |

The deploy reaches the server over HTTPS with the webhook secret, not over SSH (`deployment.md`). No workflow needs a server key.

The only installed GitHub App with access to this repository is Claude. The account's Cloudflare Workers and Pages app is limited to another repository. GitHub shows this on the account's Applications page only, so `api/scripts/check-github-settings.js` lists it as a check by hand.

## 3. Extending it

1. **A change to a setting:** make it on GitHub, then edit the table in section 2 and `api/scripts/check-github-settings.js` in the same session, and run the script. A change that a future agent would undo goes in `setup/Decisions_log.md` (CORE-4).
2. **A new workflow:** use GitHub's own actions, declare `permissions:`, and open the file with the comment that SR-16 asks for.
3. **A new secret:** add it only with the workflow that reads it. Remove it with that workflow.
4. **A settings page that asks for a password:** the owner enters it. An agent never does.

## 4. Not documented here

Open alerts, their counts and advisories (the repository is public, D-065), secret values, and the owner's own account settings such as two-factor sign-in.
