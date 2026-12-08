# Sign-in

Lets only the admin into the admin area, with a passkey instead of a password.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `handle`, `attemptId`, `id`, `clientDataJSON`, `authenticatorData`, `signature`, `publicKeyPem` in a `req` body | `route` | The admin's browser |
| `SETUP_TOKEN`, `RP_ID`, `ORIGIN`, `ADMIN_DEV_BYPASS`, `ADMIN_DEV_BYPASS_SECRET` | `snapshot` | The environment file |
| `setupToken` and `signedout` in the page address | `user action` | Admin |
| `login-btn` and `register-btn` buttons | `user action` | Admin |
| `NODE_ENV`, which closes the dev bypass and marks the cookie secure in production | `snapshot` | The environment file |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `Passkey`, `Passkey.base64urlToBuffer`, `Passkey.bufferToBase64url`, `Passkey.arrayBufferToPem`, `Passkey.describeCredentialError` | `global` | Credentials |
| `admin/assets/js/passkey.js` | `export` | Site settings |
| `api/routes/auth.js`, `api/routes/passkey.js`, `api/routes/dev-bypass.js` | `export` | API wiring |
| `GET /passkey/credentials`, `POST /passkey/credentials/add/options`, `POST /passkey/credentials/add/verify`, `DELETE /passkey/credentials/:id` | `route` | Credentials |
| `GET /auth/me`, `POST /auth/logout` | `route` | Admin API client |
| `admin/auth/login.html` | `element` | Admin API client, Admin shell |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `countAll`, `countByUserHandle`, `getById`, `getByCredentialId`, `getByUserHandleForLogin`, `getAllByUserHandle`, `create`, `updateSignCount`, `remove` | `export` | Credentials |
| `requireAuth`, `createSession`, `getSession`, `destroySession`, `readToken`, `SESSION_COOKIE`, `SESSION_TTL_MS`, `rateLimit`, `ERRORS`, `sendError`, `parseIdParam` | `export` | Server core |
| `AdminHttp`, `AdminHttp.postJson` | `global` | Admin API client |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-sign-in.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The sign-in page stays at `admin/auth/login.html`, the address that the admin scripts send a signed-out admin to | Admin API client, Admin shell | A signed-out admin lands on a missing page |
| 2 | `GET /auth/me` answers 401 with no session, and `POST /auth/logout` ends the session. The admin session check calls both under `/api` | Admin API client | An expired session passes the page check, or Logout leaves the session open |
| 3 | The request to add a passkey sends `attemptId`, `id`, `clientDataJSON` and `publicKeyPem`, the names that `/credentials/add/verify` reads | Credentials | Adding a passkey fails only after the admin approves it on the device |
