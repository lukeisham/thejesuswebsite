# The Jesus Website

This page introduces an archive of historical information about Jesus, and helps people use it, run it and contribute to it.

[thejesuswebsite.org](https://thejesuswebsite.org)

[Module map](https://lukeisham.github.io/thejesuswebsite/): the code's modules and files, by layer.

---

## 1. For AI assistants (MCP)

This project includes an MCP (Model Context Protocol) server that exposes records, essays, lists, news and blog posts for AI assistants — to search and copy.

**Hosted endpoint:** `https://thejesuswebsite.org/mcp`

See [mcp-server/README.md](mcp-server/README.md) for setup and usage.

---

## 2. Running locally

1. `cd api && npm install`
2. Create `.env` at the repo root with `NODE_ENV=development`. The API refuses to boot without an explicit `NODE_ENV` (`api/config/load-env.js`).
3. Start the API: `cd api && npm run dev` (port 3000, override with `PORT`).
4. Serve a static root with the proxy: `node dev-proxy.js frontend` or `node dev-proxy.js admin` (default root `admin`, default port 4174). It forwards `/api/*` to port 3000 and strips the prefix.
5. First passkey registration needs `SETUP_TOKEN` in `.env` and no enrolled credential (`api/routes/passkey.js`). Agents that test the admin locally use the dev login instead (`api/routes/dev-bypass.js`).

### 2.1 Tests and scripts

| Command | Does |
| :-- | :-- |
| `cd api && npm test` | API and guide tests |
| `cd mcp-server && npm test` | MCP server tests |
| `node --test <path>` | One admin or frontend test file |
| `cd api && npm run sitemap` | Writes `sitemap.xml` |
| `cd api && npm run pages` | Writes all static record pages |

---

## 3. Branches and pull requests

A branch is a separate line of work, so you can make changes without a change to `main`, the shared version. A pull request (PR) asks to add those changes to `main`.

### 3.1 Submit a pull request

1. Create a branch from `main`. If you cannot write to the repository, first make a fork (your own copy on GitHub).
2. Make your changes and commit them (save them in Git).
3. Push the branch (upload it to GitHub).
4. On GitHub, open a pull request from your branch into `main`. Say what you changed and why.

### 3.2 Review and merge

A reviewer reads the changes and chooses a result. To answer comments, push more commits to the same branch. The pull request updates itself.

| Result | Meaning | What happens next |
| :-- | :-- | :-- |
| Comment | Feedback without a decision | The pull request stays open |
| Approve | The reviewer accepts the changes | A person with write access can merge |
| Request changes | The reviewer wants fixes | You push fixes and ask for a new review |
| Close (a button, not a review) | The changes are declined | Nothing goes into `main` |

A merge adds the changes to `main`. If both sides changed the same lines (a conflict), someone must resolve it before the merge. After the merge, you can delete the branch.

### 3.3 Rules in this repository

| Topic | Rule |
| :-- | :-- |
| Merge button | **Rebase and merge** only: it copies each commit onto `main` |
| Review | GitHub does not enforce an approval |
| Tests | A pull request starts no tests, so run them first (section 2.1) |
| Deploy | A merge into `main` updates the live website |
| `claude/**` branches | **No pull request or review.** A push merges into `main` and deploys, if the API, admin and frontend tests pass and there is no conflict |

Do not start a branch name with `claude/` if you want a review.

---

## 4. License

[CC BY-NC 4.0](LICENSE). You can share and adapt this work for non-commercial use, with credit.
