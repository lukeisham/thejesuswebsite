# Timeline-data records

Gives each document, artefact or witness that bears on the dating of Jesus a permanent number and address, so that a theory can be checked against it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Record fields, `year_from`, `year_to`, `fact_key`, `note`, `identifier` and `mla_source_ids` in a `req` body | `route` | Signed-in admin, the owner's agent |
| `changes` and `dry_run` in a `req` body | `route` | Signed-in admin, the owner's agent |
| `witness_type` in a `req` body | `route` | Signed-in admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/timeline-data.js` | `export` | API wiring |
| `GET /timeline-data/:slug` | `route` | Public data access |
| `GET /timeline-data/admin` | `route` | Document records |
| `POST /timeline-data/batch` | `route` | Agent tool |
| `timelineDataModel`, `update` | `export` | Publishing |
| `timeline_data` | `table` | Publishing, Pictures, Content index, Sources, Save records, Footnote notes, Database |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `createRecordModel`, `createRecordRouter`, `witnessModel` | `export` | Document records |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam` | `export` | Server core |
| `timeline_data_counters`, `timeline_data_mla_sources`, `timeline_data_identifiers` | `table` | Database |

## 4. Cross-module behaviour

Guide test: `api/tests/timeline-data-route.test.js` covers rows 1 to 4, and `api/tests/agent-key.test.js` covers row 5.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Only records with `published_draft` 1 are public, and no public read gives `td_code` | Visitors and AI agents | Drafts or internal numbers are read by anyone |
| 2 | A batch saves all its changes or none, and a dry run keeps nothing, not even a `TD` number | Agent tool | A preview changes the live site |
| 3 | The batch answers with `saved` and `created`, and takes at most 100 changes | Publishing, Save records | A page stays old, or a new record has no creator |
| 4 | A record is promoted once. The witness is a draft with its own code, and holds the picture. The record keeps its `TD` number | Document records | One item is recorded as two witnesses |
| 5 | The agent key can make and change records, and can neither delete nor promote one | Server core | A leaked key can remove records |
| 6 | The address `/id/timeline-data/` followed by the record number answers 302 to the page of the published record, and never changes | Publishing | A printed citation opens nothing |
