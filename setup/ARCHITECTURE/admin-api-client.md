# Admin API client

Gives every admin script one way to call the API and one way to check the signed-in session. A failed request and an expired session are handled the same way on every admin page.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `AdminHttp`, `AdminHttp.request`, `AdminHttp.postJson` | `global` | Admin shell, Sign-in |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin shell, Admin editor parts, Analytics, Arbor, Collections, Debate and historiography records, Essay and response records, Evidence records, News and blog records, Resource records, Site settings, Sign-in, Timeline, Wikipedia list |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-admin-api-client.test.js` covers row 1 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Only `admin/assets/js/admin-http.js` calls `fetch()` in the admin. Every other admin script goes through `AdminHttp` | Every admin script (JS-5) | A request skips the sign-in redirect and the error text |
| 2 | A 401 response sends the user to the sign-in page, and the client throws an error instead of returning a result that looks like success | Admin pages | An expired session shows an empty page, not the sign-in page |
| 3 | The admin client and the frontend client stay separate (D-017). The admin client throws, and the frontend client never throws | Public data access | A shared client changes one side's error handling without warning |
