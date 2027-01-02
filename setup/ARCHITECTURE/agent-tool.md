# Agent tool

Lets the owner hand admin jobs to an agent, so that records and pictures reach the live site without clicking through the admin.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| A command and its arguments | `user action` | The owner's agent |
| `AGENT_KEY`, `AGENT_BASE_URL` | `snapshot` | The environment file |

## 2. Exposes

None.

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `AI_USE_KEYS`, `AI_PART_KEYS`, `listBlocks`, `markBlock`, `markWords` | `export` | AI highlight |
| `loadEnv` | `export` | Configuration |
| `POST /evidence/batch`, `GET /evidence/admin` | `route` | Evidence records |
| `GET /maps/places/:evidenceId`, `PUT /maps/places/:evidenceId` | `route` | Maps |
| `POST /timeline-data/batch` | `route` | Timeline-data records |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-agent-tool.test.js` covers rows 1 and 4.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each call of `api/scripts/agent.js` is one that the key is allowed to make | Server core | A command answers 403 |
| 2 | `text` replaces a body only if it holds paragraphs and level 2 headings of unmarked text | Essay records, Evidence records | Footnotes, pictures or formatting are erased |
| 3 | `set-picture` writes the same picture fields as `admin/evidence/edit-[id].html` | Evidence records, Pictures | A record shows a picture with no size, thumbnail or alt text |
| 4 | `preview` and `td-preview` write nothing: it sends `dry_run` as true over any value in the file, and the route keeps no write of a dry run | Evidence records, Timeline-data records | A preview changes the live site |
