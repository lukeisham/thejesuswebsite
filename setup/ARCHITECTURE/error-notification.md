# Error notification

Route errors carry a stable machine-readable code. A failure is diagnosable from
its code alone, and the frontend branches on the code instead of on message text.

**Source of truth:** `api/lib/error-codes.js` — wins any disagreement with this doc.
**Spans:** `api/lib/error-codes.js`, `api/lib/error-handler.js`, `api/server.js`, `api/routes/essays.js` (one of the slug routes that return it), `frontend/assets/js/api.js`, `frontend/assets/js/utils/toasts.js`, `frontend/assets/js/evidence-detail.js`, `frontend/assets/js/essay-detail.js`, `frontend/assets/js/blog-detail.js`, `frontend/assets/js/response-detail.js`, `frontend/assets/js/historiography-detail.js`, `frontend/assets/js/challenge-detail.js`, `frontend/assets/js/news-detail.js`, `mcp-server/server.js`, `admin/assets/js/admin.js`.

## 1. Invariants

| Must hold | Why | Breaks silently if violated |
|---|---|---|
| Content and admin routes send errors through `sendError()` or `sendValidationError()` with a definition from `error-codes.js` | `sendError()` is the only place that strips `detail` in production, and it gives every error one code | A raw `res.status(500).json({ error: err.message })` shows internals to visitors and has no code to grep |
| The seven detail-page scripts compare `error.code === "E-PERSIST-004"` (`SQL_RECORD_NOT_FOUND`) to show the "not found" state | A missing slug must return that code from the route | If a route returns another code for a missing slug, the page shows a load-failure toast instead of "not found" |
| Every consumer of an error body accepts two shapes: `{ error: "text" }` and `{ error: { code, message } }` | `sendError()` sends the object. The dev-login route and the 404 fallthrough in `server.js` send text | A consumer that handles one shape shows a blank or wrong message for the other. No error appears |
| The admin `Admin.api` helpers append ` (field: <name>)` when `error.context.field` is a string that the message does not name, as written or with underscores as spaces, ignoring case. The appended name shows underscores as spaces | The admin toast shows only the message, so the failed field would be lost | The admin user sees a message with no field and cannot tell which input failed |

Rows 1 and 2 are enforced by `api/tests/guide-error-notification.test.js` (TEST-10). Row 3 is not. Row 4 is covered by `admin/tests/admin.test.js`.

## 2. Shape

- Codes are grouped by prefix in `error-codes.js`: `E-INPUT-*`, `E-TRANSFORM-*`, `E-PERSIST-*` and `E-EGRESS-*`.
- `api.js` returns `{ data, error }`. `error` is the full object when the body has one, and a string otherwise. The MCP server's `apiRequest()` in `mcp-server/server.js` reads both shapes.
- Pages show a failure with `showToast(message, "error")` from `utils/toasts.js`. It is the only error display. To make the technical cause copyable, pass `{ details }`: the toast then shows it and gets a Copy button.

## 3. Extending it

1. Add the definition to `api/lib/error-codes.js` under the matching category constant, with the next free number.
2. In the route, call `sendError(res, ERRORS.YOUR_CODE, context)`. For a field-level failure, call `sendValidationError()`.
3. If the page must behave differently for the new code, compare `error.code` in the page script, as the detail pages do for `E-PERSIST-004`. Otherwise call `showToast(message, "error")`, with `{ details: error.code }` when a reader may need to report it.
4. If you change the code or the status of a not-found response, update every detail-page script that compares `E-PERSIST-004`.

## 4. Not documented here

The code registry, the number of codes per category, the toast durations and the toast styling are in
`api/lib/error-codes.js`, `frontend/assets/js/utils/toasts.js` and `setup/STYLE_GUIDE/`.
