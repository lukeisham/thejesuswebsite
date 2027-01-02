# Server core

Every API route is guarded and fails in the same way, so that a weakness is fixed once for all of them.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `req` | `route` | Express, for each request to a route that `api/server.js` mounts |
| `NODE_ENV` | `snapshot` | Process environment |
| `AGENT_KEY` | `snapshot` | The environment file |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `requireAuth` | `export` | Footnote notes, Analytics, Arbor, Collections, Content index, Debate and historiography records, Essay records, Evidence records, Maps, News and blog records, Publishing, Resource records, Save records, Site settings, Sources, Timeline, Pictures, Uploads and images, Wikipedia list, Map labels, Sign-in, Document records, Archaeological sites, Performance and caching, Diagram pictures, Timeline-data records |
| `createSession`, `getSession`, `destroySession`, `readToken`, `SESSION_COOKIE`, `SESSION_TTL_MS` | `export` | Sign-in |
| `requireOwner`, `OWNER_HANDLE` | `export` | Sign-in |
| `destroySessionsForHandle` | `export` | Sign-in |
| `AGENT_HANDLE` | `export` | Sign-in |
| `getNetworks`, `allowTried`, `clearAllowed` | `export` | Sign-in |
| `destroySessionsForCredential` | `export` | Sign-in |
| `rateLimit` | `export` | API wiring, Analytics, Search, Sign-in, Wikipedia list |
| `ERRORS` | `export` | API wiring, Analytics, Arbor, Collections, Content index, Database access, Debate and historiography records, ESV verses, Essay records, Evidence records, Maps, News and blog records, Publishing, Resource records, Save records, Search, Sign-in, Site settings, Sources, Timeline, Pictures, Uploads and images, Wikipedia list, Map labels, Deploy and server, Document records, Archaeological sites, Performance and caching, Footnote notes, Diagram pictures, Timeline-data records |
| `sendError` | `export` | Analytics, Arbor, Collections, Content index, Debate and historiography records, ESV verses, Essay records, Evidence records, Maps, News and blog records, Publishing, Resource records, Save records, Search, Sign-in, Site settings, Sources, Timeline, Pictures, Uploads and images, Wikipedia list, Map labels, Deploy and server, Document records, Archaeological sites, Performance and caching, Footnote notes, Diagram pictures, Timeline-data records |
| `sendValidationError` | `export` | Analytics, Arbor, Debate and historiography records, ESV verses, Essay records, Evidence records, News and blog records, Pictures, Resource records, Map labels, Maps, Publishing, Sources, Collections, Document records, Archaeological sites, Footnote notes, Diagram pictures, Timeline-data records |
| `sendRichTextError` | `export` | Debate and historiography records, Essay records, Evidence records, News and blog records, Publishing, Collections |
| `parseIdParam` | `export` | Arbor, Collections, Debate and historiography records, Essay records, Evidence records, Maps, News and blog records, Pictures, Publishing, Resource records, Sign-in, Sources, Wikipedia list, Map labels, Document records, Archaeological sites, Footnote notes, Timeline-data records |
| `validatePageParams` | `export` | Collections, Debate and historiography records, Essay records, Evidence records, News and blog records, Pictures, Resource records, Wikipedia list, Document records, Archaeological sites, Footnote notes |
| `isIdArray` | `export` | News and blog records, Document records, Archaeological sites, Evidence records |
| `isAllowedUrl` | `export` | News and blog records, Resource records, Document records, Archaeological sites |
| `refuseStateChange` | `export` | Collections, Debate and historiography records, Essay records, Evidence records, News and blog records, Resource records, Wikipedia list, Document records, Archaeological sites |
| `safeReadFile`, `safeWriteFile`, `safeMkdir` | `export` | Publishing, Uploads and images, Pictures |
| `escapeHTML` | `export` | Maps, Publishing, Resource records, Diagram pictures |
| `REUSE_TERMS` | `export` | Diagram pictures |
| `words`, `typoDistance` | `export` | Search |
| `fuzzyMatch` | `export` | Content index |
| `registerFuzzyMatch` | `export` | Pictures, Resource records |
| `api/middleware/security-headers.js` | `export` | API wiring |
| `reuseTerms` | `export` | API wiring |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `admin_sessions` | `table` | Database |
| `agent_network` | `table` | Database |
| `https://www.youtube-nocookie.com` | `service` | Outside (the video player that the page policy allows) |
| `https://www.esv.org` | `service` | Outside (ESV), probed by the ESV link guard under the page policy |
| `creativecommons.org` | `service` | Outside (the license page that the reuse terms name) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-server-core.test.js` covers rows 1, 3, 5, 6, 7 and 9 by text scan. `api/tests/editors-route.test.js` covers row 4.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | A missing or unpublished slug returns `SQL_RECORD_NOT_FOUND`, code E-PERSIST-004. Each detail-page script compares that code to show "not found": `frontend/assets/js/evidence-detail.js`, `frontend/assets/js/site-detail.js`, `frontend/assets/js/essay-detail.js`, `frontend/assets/js/blog-detail.js`, `frontend/assets/js/response-detail.js`, `frontend/assets/js/historiography-detail.js`, `frontend/assets/js/challenge-detail.js`, `frontend/assets/js/news-detail.js`, `frontend/assets/js/collection-detail.js` and `frontend/assets/js/record-detail.js` | The record modules and their public pages | A missing page shows a load-failure toast instead of "not found" |
| 2 | Every reader of an error body accepts an `error` that is text, and an `error` object with `code` and `message`. `sendError()` sends the object. The dev login and the 404 fallthrough send text | Public data access, MCP server, Admin API client | A reader that handles one shape shows a blank or wrong message for the other |
| 3 | The page policy `$page_csp` in `deploy/nginx-http.conf` and the policy string in `api/middleware/security-headers.js` are equal | Deploy and server | One side is edited and the other keeps the old rules. No page breaks |
| 4 | Passkey and editor management routes pass `requireOwner`. Removing a person ends their sessions, and removing one passkey ends the sessions that it opened | Sign-in | An editor adds a passkey of their own, or a removed person keeps working |
| 5 | The error registry in `api/lib/error-codes.js` holds `INVALID_MANUSCRIPT_DATE`, `DUPLICATE_MANUSCRIPT`, `INVALID_MANUSCRIPT_LINK` and `MANUSCRIPT_IN_USE`, each with the registry shape (`code`, `category`, `httpStatus`, `message`, `detail`, `severity`), so every manuscripts refusal names its field | Resource records | A manuscripts refusal reaches the admin as a blank or untyped message |
| 6 | Pictures uses the shared gate and request helpers like every other route module: `requireAuth` on the picture read and writes and the upload, `ERRORS` and `sendError` for its refusals, `sendValidationError` naming the metadata field, and `parseIdParam` and `validatePageParams` on the grid read. Uploads and images keeps only `safeMkdir` and `safeWriteFile`, for writing derivative files | Pictures, Uploads and images | A picture write skips the sign-in gate, or a refusal reaches the admin as a blank message |
| 7 | The stored-link check `isAllowedUrl` in `api/lib/request-params.js` allows a blank value, a site path, or an `http:` or `https:` URL, refuses a bare host, and its scheme list equals the public safeHref check in `frontend/assets/js/utils/safe-url.js`. The news article and resource write routes call it | News and blog records, Resource records, Public DOM helpers | A stored javascript link runs when a reader clicks it, or a safe URL is refused |
| 8 | A sign-in session is a row in `admin_sessions`, so a restart, and so a deploy, keeps the admin signed in. The row holds the SHA-256 of the cookie token, never the token, and a session ends 12 hours after sign-in. `api/scripts/reset-credentials.js` empties the table. Why: a deploy during a bulk publish signed the admin out part way through (D-259). `api/tests/auth.test.js` | Sign-in, Deploy and server | A deploy signs the admin out, or a copy of the database signs a stranger in |
| 9 | A request with `AGENT_KEY` reaches only the routes that `api/middleware/agent-key.js` lists: no delete but unpublish, and no passkey, editor, site settings or agent network route | Agent tool, Sign-in | A leaked key deletes records or changes who can sign in |
| 10 | The key works only through nginx on this machine, from a network in `agent_network`. An IPv6 network is its /64 | Deploy and server, Sign-in | A copy of the key works from anywhere |
| 11 | Each public read sends a `terms-of-service` link to `llms.txt`, and each single public record carries `reuse`: the credit line, `page_url` and the license. The page folders in `PAGE_PREFIXES` equal the sitemap's. `api/tests/reuse-terms.test.js` covers this row | MCP server, Publishing, AI agents | An agent copies a record with no credit, or cites a page that does not exist |
