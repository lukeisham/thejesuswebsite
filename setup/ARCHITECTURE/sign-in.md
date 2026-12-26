# Sign-in

Lets only the owner and invited editors into the admin area, with a passkey instead of a password, and leaves the owner in control of who can sign in.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `handle`, `attemptId`, `id`, `clientDataJSON`, `authenticatorData`, `signature`, `publicKeyPem` in a `req` body | `route` | The admin's browser |
| `SETUP_TOKEN`, `RP_ID`, `ORIGIN`, `ADMIN_DEV_BYPASS`, `ADMIN_DEV_BYPASS_SECRET` | `snapshot` | The environment file |
| `token` in a `req` body | `route` | The invited editor's browser |
| `handle` in a `req` body, and `:handle` in the address | `route` | The owner's browser |
| `address` in a `req` body | `route` | The owner's browser |
| `settings:owner` | `user action` | Site settings |
| The invite form and its Remove buttons | `user action` | Owner |
| Delete button on a passkey row | `user action` | Site settings (`admin/settings/index.html`) |
| The invite token after "#" in the page address, and the `accept-btn` button | `user action` | Invited editor |
| `setupToken` and `signedout` in the page address | `user action` | Admin |
| `login-btn` and `register-btn` buttons | `user action` | Admin |
| `NODE_ENV`, which closes the dev bypass and marks the cookie secure in production | `snapshot` | The environment file |
| `--confirm` and `DRY_RUN` | `user action` | Operator running `api/scripts/reset-credentials.js` and `api/scripts/cleanup-credentials.js` by hand |
| `DB_PATH`, or the file `thejesuswebsite.db` when it is not set, which the cleanup script opens | `snapshot` | Operator running `api/scripts/cleanup-credentials.js` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `admin/assets/js/passkey.js` | `export` | Site settings |
| `Admin.Credentials` | `global` | Site settings |
| `admin/assets/js/admin-editors.js` | `export` | Site settings |
| `admin/assets/js/admin-agent-network.js` | `export` | Site settings |
| `api/routes/auth.js`, `api/routes/passkey.js`, `api/routes/dev-bypass.js`, `api/routes/editors.js`, `api/routes/agent-network.js` | `export` | API wiring |
| `countAll` | `export` | API wiring |
| `GET /auth/me`, `POST /auth/logout` | `route` | Admin API client, Site settings |
| `admin/auth/login.html` | `element` | Admin API client, Admin shell |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `admin_sessions` | `table` | Database |
| `pickWritable` | `export` | Database access |
| `getNetworks`, `allowTried`, `clearAllowed` | `export` | Server core |
| `requireAuth`, `requireOwner`, `OWNER_HANDLE`, `AGENT_HANDLE`, `createSession`, `getSession`, `destroySession`, `destroySessionsForCredential`, `destroySessionsForHandle`, `readToken`, `SESSION_COOKIE`, `SESSION_TTL_MS`, `rateLimit`, `ERRORS`, `sendError`, `parseIdParam` | `export` | Server core |
| `AdminHttp`, `AdminHttp.postJson` | `global` | Admin API client |
| `Admin`, `Admin.api` | `global` | Admin shell |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-sign-in.test.js` covers rows 1 to 8 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The sign-in page stays at `admin/auth/login.html`, the address that the admin scripts send a signed-out admin to | Admin API client, Admin shell | A signed-out admin lands on a missing page |
| 2 | `GET /auth/me` answers 401 with no session, and `POST /auth/logout` ends the session. The admin session check calls both under `/api` | Admin API client | An expired session passes the page check, or Logout leaves the session open |
| 3 | The request to add a passkey sends `attemptId`, `id`, `clientDataJSON` and `publicKeyPem`, the names that `/credentials/add/verify` reads | `admin/assets/js/admin-credentials.js` | Adding a passkey fails only after the admin approves it on the device |
| 4 | First-run registration sends the handle that `OWNER_HANDLE` names | Server core | The first passkey belongs to an editor, and no one can invite or manage passkeys |
| 5 | `Passkey.createCredential` returns `id`, `clientDataJSON` and `publicKeyPem`, the names that each verify route reads | `api/routes/passkey.js` | Registration fails only after the person approves it on the device |
| 6 | The invite page is `admin/auth/invite.html`, and it reads the token after "#". The token never goes in the path or the query | `admin/assets/js/admin-editors.js` | An invite link opens a missing page, or the token reaches the access log |
| 7 | Passkey login offers at most 64 credentials in all (`LIMIT 64` in `getForLogin`), and the cleanup script keeps at most the same 64 for each handle (`KEEP` in `api/scripts/cleanup-credentials.js`). The editors' invite records are in `editor_invites` | `api/models/credential.model.js`, `api/scripts/cleanup-credentials.js` | A browser rejects a longer list, so no one can sign in |
| 8 | The passkey section script declares no top-level `Admin`: it adds `Admin.Credentials` to the global that `admin.js` declares | Admin shell | The browser drops the whole script, and the settings page shows no passkey section |
