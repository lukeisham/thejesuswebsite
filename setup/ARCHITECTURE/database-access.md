# Database access

Shared query helpers for the models: whitelisted writes, unique slugs, paging, and the child and link rows of a record. Each model that stores a record uses these rules, so the write and read paths behave the same.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Rows of `mla_sources`, joined to the sources of a record | `table` | Sources |
| Rows of `identifiers`, joined to the identifiers of a record | `table` | Resource records |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `paginate`, `cachedStatement` | `export` | Analytics, Arbor, Archaeological sites, Collections, Debate and historiography records, Essay records, Evidence records, Maps, News and blog records, Pictures, Resource records, Sign-in, Site settings, Sources, Wikipedia list, Map labels, Document records, MMDD, Publishing, Diagram pictures |
| `validateSlug` | `export` | Archaeological sites, Document records |
| `pagedOrBoundedList` | `export` | Archaeological sites, Collections, Debate and historiography records, Essay records, News and blog records, Resource records, Evidence records, Wikipedia list, Document records, Footnote notes |
| `MAX_PAGE_LIMIT` | `export` | Resource records |
| `getChildren`, `replaceChildren` | `export` | Debate and historiography records, Essay records, Evidence records, News and blog records |
| `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Archaeological sites, Debate and historiography records, Essay records, Evidence records, News and blog records, Document records |
| `numberSql`, `readNumber`, `saveNumber` | `export` | Archaeological sites, Debate and historiography records, Essay records, Map labels, Resource records, Document records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `ERRORS` | `export` | Server core |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-modules.test.js` covers the names in sections 2 and 3, and `api/tests/guide-database-access.test.js` covers rows 3 to 5 by text scan. Rows 1 and 2 are rules of meaning, so they stay prose.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | A write sets only the columns that the model names. `pickWritable` keeps those keys, and `replaceChildren` and `replaceLinks` check their table and column names against a whitelist | Every model that writes | A request field that the model did not name reaches the database |
| 2 | `replaceChildren` and `replaceLinks` run inside the caller's transaction, so a save that fails part way leaves the old rows in place | Models that save a record and its child or link rows | A failed save deletes the old rows and inserts none of the new ones |
| 3 | A save of an existing record sends `null` for an optional text, number, date or choice field that the admin emptied, because `pickWritable` skips `undefined`. For an emptied linked-ID field it sends `[]`, because a model keeps a link set whose key is absent. A create may omit the field | Collections, Debate and historiography records, Essay records, Evidence records, News and blog records, Resource records, Sources | The save reports success and the old value stays |
| 4 | Pictures is a user of the shared model helpers: the picture model writes through `pickWritable`, pages the grid through `paginate` and caches its statements through `cachedStatement`, like every other model | Pictures | The registry write or grid paging drifts from the shared rules |
| 5 | The public list read of each model returns through `pagedOrBoundedList`, so a call without `page` or `limit` returns at most `MAX_PAGE_LIMIT` rows as a flat array | Every model with a public list, `frontend/llms.txt` | One request dumps a whole table, and it grows with every record |
| 6 | A record's own DOI, ISBN and Pleiades number have no column on the record. Each is in an `identifiers` row, linked through the record's `_identifiers` table, and a model reads and writes it only through `readNumber` and `saveNumber`, after it rewrites that link set. The model keeps the field name in its responses | Models of records that show one of these numbers, `database/schema.sql` | A save drops the number, or a page shows an empty field |
