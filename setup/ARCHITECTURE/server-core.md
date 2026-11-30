# Server core

Holds the pieces that every API route shares: the sign-in gate, the rate limiter, the error registry and responses, request checks, safe file access and the security headers. A change here reaches every route.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `req` | `route` | Express, for each request to a route that `api/server.js` mounts |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `requireAuth` | `export` | Analytics, Arbor, Collections, Content index, Debate and historiography records, Drafts, Essay and response records, Evidence records, Maps, News and blog records, Publishing, Resource records, Site settings, Sources, Timeline, Uploads and images, Wikipedia list |
| `createSession`, `getSession`, `destroySession`, `readToken`, `SESSION_COOKIE`, `SESSION_TTL_MS` | `export` | Sign-in |
| `rateLimit` | `export` | API wiring, Analytics, Search, Sign-in, Wikipedia list |
| `ERRORS` | `export` | API wiring, Analytics, Arbor, Collections, Content index, Database access, Debate and historiography records, Drafts, ESV verses, Essay and response records, Evidence records, Maps, News and blog records, Publishing, Resource records, Search, Sign-in, Site settings, Sources, Timeline, Uploads and images, Wikipedia list |
| `sendError` | `export` | Analytics, Arbor, Collections, Content index, Debate and historiography records, Drafts, ESV verses, Essay and response records, Evidence records, Maps, News and blog records, Publishing, Resource records, Search, Sign-in, Site settings, Sources, Timeline, Uploads and images, Wikipedia list |
| `sendValidationError` | `export` | Analytics, Arbor, Debate and historiography records, ESV verses, Essay and response records, Evidence records, News and blog records, Resource records |
| `parseIdParam` | `export` | Arbor, Collections, Debate and historiography records, Essay and response records, Evidence records, Maps, News and blog records, Publishing, Resource records, Sign-in, Sources, Wikipedia list |
| `validatePageParams` | `export` | Collections, Debate and historiography records, Essay and response records, Evidence records, News and blog records, Resource records, Wikipedia list |
| `isIdArray` | `export` | News and blog records |
| `safeReadFile`, `safeWriteFile`, `safeMkdir` | `export` | Publishing, Uploads and images |
| `escapeHTML` | `export` | Maps, Publishing |
| `api/middleware/security-headers.js` | `export` | API wiring |

## 3. Uses

None.

## 4. Cross-module behaviour

None.
