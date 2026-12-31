# Resource records

Holds the curated reading lists and the reference numbers of sources and objects, so that the admin maintains each entry in one place.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Resource and identifier fields in a `req` body, such as `list_key`, `item_type`, `in_holding_pen`, and `external_url` | `route` | Signed-in admin |
| The `list_key`, `page` and `limit` query values | `route` | Visitor and AI agents |
| The `page` query value of `GET /id-index` | `route` | AI agents |
| The `id` query value of `GET /id-index/lookup` | `route` | AI agents, through MCP server |
| The `has`, `published`, `page` and `limit` query values of `GET /identifiers/admin` | `route` | Signed-in admin |
| The `type`, `location`, `from_year`, `to_year` and `min_citations` query values of `GET /manuscripts` | `route` | Visitor and AI agents |
| The add, paste, publish-all, move, drag, delete and save controls of the resource and identifier pages | `user action` | Admin |
| The id, title, slug and publish state of an evidence record, with its list keys | `export` | Evidence records |
| Manuscript common and technical names, date, location, description, type, CSNTM ID, Dead Sea Scrolls ID, Gregory-Aland number and ordered webpage links in a `req` body | `route` | Signed-in admin |
| The list checkboxes of the evidence pages | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/resources.js`, `api/routes/identifiers.js`, `api/routes/manuscripts.js`, `api/routes/id-index.js` | `export` | API wiring |
| `GET /resources` | `route` | Public data access |
| `GET /resources` Places fields `primary_verse`, `pleiades_number`, `map_keys` and `record_url` | `export` | About and resources pages |
| `GET /resources` record fields `primary_verse`, `secondary_verse` and `gospel_category` | `export` | About and resources pages |
| `GET /resources` record list fields `numbers`, `date_from`, `author` and `location` | `export` | About and resources pages |
| `GET /resources` record fields `code`, `author`, `isbn`, `location` and `date_from` | `export` | About and resources pages |
| `GET /resources` Sources fields: the MLA columns and `author` | `export` | About and resources pages |
| `GET /manuscripts` | `route` | Public data access, AI agents |
| `GET /id-index` | `route` | API wiring, AI agents |
| `GET /id-index/lookup` | `route` | MCP server, AI agents |
| `GET /manuscripts/admin`, `POST /manuscripts`, `PUT /manuscripts/:id`, `DELETE /manuscripts/:id` | `route` | Resource records |
| `api/scripts/check-manuscripts.js` | `service` | Deploy and server |
| `normalizeTechnicalName` | `export` | Resource records, Database |
| `identifiersModel`, `resourceModel` | `export` | Publishing |
| `GET /identifiers/admin` | `route` | Archaeological sites, Document records |
| `VALID_LIST_KEYS`, `getListKeysForEvidence`, `setEvidenceLists` | `export` | Evidence records, Collections |
| `PEOPLE_GROUPS` | `export` | Evidence records |
| `resource-lists-field` | `element` | Evidence records |
| `LIST_LABELS` | `export` | Evidence records |
| `resources` | `table` | Content index, Search, Save records |
| `identifiers` | `table` | Content index, Database access, Debate and historiography records, Document records, Save records |
| `identifier_links` | `table` | Database access |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `getPublishedByRecord`, `identifierNumbers` | `export` | Document records |
| `evidence` | `table` | Evidence records |
| `archaeological_sites` | `table` | Archaeological sites |
| `pictures` | `table` | Pictures |
| `witnesses`, `apologetics`, `world_events` | `table` | Document records |
| `place_pins` | `table` | Maps |
| `GET /map-labels/admin` | `route` | Map labels |
| `mlaSourceModel` | `export` | Sources |
| `RECORD_TYPES`, `IDENTIFIER_KINDS` | `export` | Document records |
| `CONTENT_PAGES` | `export` | Configuration |
| `https://pleiades.stoa.org` | `service` | Outside (an identifier registry) |
| `https://viaf.org` | `service` | Outside (an identifier registry) |
| `https://orcid.org` | `service` | Outside (an identifier registry) |
| `https://www.wikidata.org` | `service` | Outside (an identifier registry) |
| `https://www.trismegistos.org` | `service` | Outside (an identifier registry) |
| `https://search.worldcat.org` | `service` | Outside (an identifier registry) |
| `https://doi.org` | `service` | Outside (an identifier registry) |
| `https://edh.ub.uni-heidelberg.de` | `service` | Outside (an identifier registry) |
| `https://inscriptions.packhum.org` | `service` | Outside (an identifier registry) |
| `http://www.edr-edr.it` | `service` | Outside (an identifier registry) |
| `https://www.edb.uniba.it` | `service` | Outside (an identifier registry) |
| `https://papyri.info` | `service` | Outside (an identifier registry) |
| `https://rpc.ashmus.ox.ac.uk` | `service` | Outside (an identifier registry) |
| `https://pinakes.irht.cnrs.fr` | `service` | Outside (an identifier registry) |
| `https://ntvmr.uni-muenster.de` | `service` | Outside (the INTF manuscript catalogue) |
| `numberSql` | `export` | Database access |
| `map_labels` | `table` | Map labels |
| `context_essays` | `table` | Essay records |
| `responses`, `challenges`, `historiography` | `table` | Debate and historiography records |
| `blog_posts` | `table` | News and blog records |
| `witness_identifiers`, `apologetic_identifiers`, `world_event_identifiers`, `site_identifiers` | `table` | Database |
| `map_label_identifiers` | `table` | Map labels |
| `evidence_identifiers`, `challenge_identifiers`, `response_identifiers`, `context_essay_identifiers`, `blog_post_identifiers`, `historiography_identifiers` | `table` | Database |
| `validateDocument`, `findBrokenAtomics` | `export` | Essay records |
| `pickWritable`, `runUpdate`, `paginate`, `pagedOrBoundedList`, `cachedStatement`, `MAX_PAGE_LIMIT` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange`, `isAllowedUrl`, `registerFuzzyMatch` | `export` | Server core |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |
| `AdminRanking` | `global` | Admin ranking |
| `getManuscripts` | `export` | Public data access |
| `html`, `raw`, `safeJoin`, `safeHref`, `showToast`, `escapeHTML` | `export` | Public DOM helpers |
| `linkVerseReferences`, `registryHref` | `export` | Public text helpers |
| `print:prepare` | `global` | Site chrome scripts |
| `createPagedList`, `PAGE_SIZE` | `export` | Site chrome scripts |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-resource-records.test.js` covers rows 1 to 3, 5 to 8, 10 to 12, 14 and 15 by text scan, and rows 19 and 20. `api/tests/id-index-route.test.js` covers the published-only rule of row 19. The behaviour of a linked row and the Places list is tested in `api/tests/resource.model.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each admin copy of the list keys follows the `list_key` CHECK: `admin/resources/index.html`, `admin-resources-topic.js` (keys and labels) and `admin-resources-pen.js` (labels) hold every key; `admin/assets/js/admin-resource-lists-field.js` (labels) holds the same keys minus `manuscripts`, `places`, `sites`, `sources`, `internal-witnesses`, `external-witnesses`, `apologetics` and `world-events`, because those lists are derived and an evidence record cannot be added to them | Database | A list cannot be chosen, shows a raw key, or a save is refused |
| 2 | `IDENTIFIER_COLUMNS` in `api/models/relations/junctions.js` equals `ALL_COLUMNS` in `api/models/identifiers.model.js` | Database access | A public record lacks an identifier field that the admin page shows |
| 3 | A row with an `evidence_id` takes its title, URL and publish state from that record, by the `resources_evidence_sync` trigger, and holds one place in each list. `api/routes/publish.js` refuses to publish or unpublish it. `database/schema.sql` and its migration state the same trigger and index. A later migration that rebuilds `evidence` creates the trigger again | Database, Evidence records | A list shows an old title or a dead link, or shows an unpublished record |
| 4 | A bare `GET /identifiers` returns at most `MAX_PAGE_LIMIT` rows, newest first. A caller that needs more sends `page` and `limit` | Database access, `frontend/llms.txt` | An outside reader takes the first 100 numbers as the whole list |
| 5 | Each `data-id` of a resource row is a number, also before the first save | Admin ranking | A drag puts unsaved rows in the wrong order |
| 6 | The Manuscripts list is derived from published manuscript identifiers, chronological with undated manuscripts last, and never reads manual `resources` rows. A manuscript is defined by the one predicate in `api/models/manuscripts.model.js`: `manuscript_number IS NOT NULL OR manuscript_title IS NOT NULL`. Common name is `manuscript_title`, technical name is `manuscript_number`, and location is where the manuscript is held now | Public data access, Database | The page shows a hand-ranked list again, or two definitions of a manuscript disagree |
| 7 | A published manuscript mention badge (`frontend/assets/js/utils/rich-text.js`) and evidence panel item (`frontend/assets/js/evidence-detail.js`) link same-tab to the manuscript entry anchor on the Manuscripts page (built by `manuscriptEntryHref` in `frontend/assets/js/utils/rich-text.js`) with the common-or-technical name as label; a draft manuscript renders unlinked. The generic `title` does not override a manuscript label | Public text helpers, Evidence and challenge pages | A mention goes to an external webpage, or a renamed manuscript keeps its old badge |
| 8 | Manual manuscripts list rows cannot be created or newly published: `api/models/resource.model.js`, `api/routes/resources.js` and `api/routes/publish.js` each refuse them, and the public resources read refuses that list key. The legacy `manuscripts` key stays in `VALID_LIST_KEYS` and the schema CHECK | Publishing, Database | The manual list quietly returns beside the derived list |
| 9 | The Places list is every published evidence record whose `gospel_category` is `places`. No `resources` row can add one, and `api/routes/resources.js` refuses it. The Places page shows these records only; map labels have their own page, and each page links to the other | Evidence records, About and resources pages | A place shows twice, or a record is missing |
| 10 | A resource row linked to an evidence record reads `primary_verse`, `secondary_verse` and `gospel_category` from that record at request time. The `resources` table stores none of them | Evidence records | A list shows no verse, or a copied verse goes stale |
| 11 | The manuscript types are `codex`, `dead-sea-scroll`, `papyrus`, `commentary` and `scroll`, or none. The CHECK on `identifiers.manuscript_type`, `MANUSCRIPT_TYPES` in `api/models/manuscripts.model.js`, the Type options in `admin/manuscripts/index.html` and `TYPE_CLASSES` in `frontend/assets/js/manuscripts.js` hold the same values, and `pages/resources.css` colours the class of each. The type options of the sentence filter in `frontend/resources/manuscripts.html` hold them too | Database, About and resources pages | A save is refused, or a name shows no colour |
| 12 | The sentence filter of `frontend/resources/manuscripts.html` sends only the query values that `api/routes/manuscripts.js` reads. "Cited" counts each published record that cites the manuscript through a junction table or names it in its `_plain` text, by the whole-name rule of `frontend/assets/js/utils/rich-text.js`, never a draft | Public data access, Database | A search returns the whole list, or a draft raises a count |
| 13 | The Internal Witnesses and External Witnesses lists are the published witnesses of each type, oldest first and undated last, each with its identifier and its picture. No `resources` row can add one | Document records, About and resources pages | A list is empty, or a draft witness is shown |
| 14 | A list of stored rows is shown in Bible order of each record's `primary_verse`, under each subheading. A row with no verse or an unknown book comes last in its group, in stored order. `api/lib/verse-order.js` knows each book spelling in `BOOK_FORMS`. The admin list pages show the stored order, which decides only the subheading of a row outside the People list and the order of rows with no verse | Public text helpers, About and resources pages | A record drops to the end of its list |
| 15 | The People headings come from `people_group` on each record, never from stored subheading rows. A person with no group comes first, under no heading. `api/lib/people-groups.js`, the `people_group` CHECK and `GROUP_LABELS` in `admin-resource-lists-field.js` hold the same keys in the same order | Evidence records, Database | A save is refused, or a person shows under no heading |
| 16 | A manuscript mention is each identifier node or [id:N] token in the body columns of `BODY_SOURCES` and `SHARED_JUNCTION_SOURCES` (the challenge summary, which shares the junction of the challenge body). The admin count, the Never mentioned filter, the delete refusal and `api/scripts/check-manuscripts.js` all count with `MENTION_COUNT` in `api/models/manuscripts.model.js`. `api/scripts/check-manuscripts.js` reads a citation of either form as unresolved or unlinked, and `--check` fails on it | Admin editor parts | A cited manuscript shows as never mentioned and can be deleted |
| 17 | The Sources list is every `mla_sources` row that a published record cites, each once, in order of author, or of title with no author. No `resources` row can add one, and a source cited only by drafts is left out | Sources, About and resources pages | A source is missing from the list, or a draft's source is public |
| 18 | The Apologetics and World Events lists are the published records of each type, oldest first and undated last, each with its identifier and its picture. No `resources` row can add one. `api/lib/record-types.js` names both types | Document records, About and resources pages | A list is empty, or a draft record is shown |
| 19 | `GET /id-index` is a plain HTML page for AI agents, not for readers: it carries `noindex`, no page links to it and the sitemap leaves it out, while both copies of llms.txt name it. It lists published IDs and published records only. Its registry addresses equal those of `registryHref` | Public text helpers, Public routing | A draft leaks, readers land on a bare table, agents cannot find it, or an ID links to a different page than on the site |
| 20 | A manuscript holds one record ID for each image library: `csntm_id` and `dss_id`. The shapes in `LIBRARY_ID_SHAPES` of `api/routes/manuscripts.js` equal those of `csntm_id` and `dss_id` in `registryHref`, which builds the addresses. The Manuscripts page shows typed webpages first, then the ID links. A manuscript with an ID or a Gregory-Aland number is not under "No webpage" | Public text helpers | A saved ID shows no link, or an entry opens the wrong page |
| 21 | A Gregory-Aland number belongs to one manuscript only. `canonicalGaNumber` in `api/routes/manuscripts.js` gives it one spelling before the unique index of `manuscript_ga_number` compares it. It is apart from the technical name, so article text never links it. The Manuscripts page and the ID index link it to the INTF Virtual Manuscript Room | Database, Public text helpers | Two manuscripts share a number, or every bare number in an article becomes a link |
| 22 | Each number column in `IDENTIFIER_KINDS` has a field in `FIELD_GROUPS` of `admin-identifiers.js` and a row in the types table of `admin/identifiers/index.html`. The lists offer it too: `admin-record-kinds.js`, `api/models/relations/linked-number.js`, the label order in `rich-text.js` and `admin-editor-utils.js` | Document records, Public text helpers, Admin editor parts | A number can be saved but not typed, listed or shown |
| 23 | `GET /id-index/lookup` sends the fields that the `outputSchema` of `mcp-server/tools/lookupId.js` names, from the same published entries as `GET /id-index` | MCP server | An MCP client rejects the result |
