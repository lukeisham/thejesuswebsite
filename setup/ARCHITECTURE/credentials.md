# Credentials

Keeps the list of who can sign in, so the owner can add a device, invite an editor, or remove either.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `handle` in a `req` body, and `:handle` in the address | `route` | The owner's browser |
| `settings:owner` | `user action` | Site settings |
| The invite form and its Remove buttons | `user action` | Owner |
| `public_key`, `credential_id`, `user_handle`, `sign_count` | `export` | Sign-in (`create`, `updateSignCount`) |
| Delete button on a passkey row | `user action` | Site settings (`admin/settings/index.html`) |
| `--confirm` and `DRY_RUN` | `user action` | Operator running `api/scripts/reset-credentials.js` and `api/scripts/cleanup-credentials.js` by hand |
| `DB_PATH`, or the file `thejesuswebsite.db` when it is not set, which the cleanup script opens | `snapshot` | Operator running `api/scripts/cleanup-credentials.js` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `getByCredentialId`, `getByUserHandle`, `getForLogin`, `getAllByUserHandle`, `countAll`, `countByUserHandle`, `getById`, `create`, `updateSignCount`, `remove` | `export` | Sign-in, API wiring |
| `getLiveByTokenHash`, `removeByHandle` | `export` | Sign-in |
| `api/routes/editors.js` | `export` | API wiring |
| `Admin.Credentials` | `global` | Site settings |
| `admin/assets/js/admin-editors.js` | `export` | Site settings |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable` | `export` | Database access |
| `requireOwner`, `OWNER_HANDLE`, `destroySessionsForHandle`, `ERRORS`, `sendError` | `export` | Server core |
| `validateHandle`, `hashInviteToken` | `export` | Sign-in |
| `admin/auth/invite.html` | `element` | Sign-in |
| `Admin.api` | `global` | Admin shell |
| `Admin` | `global` | Admin shell |
| `Passkey` | `global` | Sign-in |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-credentials.test.js` covers rows 1 and 2 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Passkey login offers at most 64 credentials in all (`LIMIT 64` in `getForLogin`), and the cleanup script keeps at most the same 64 for each handle (`KEEP` in `api/scripts/cleanup-credentials.js`). The editors' invite records are in `editor_invites` | Sign-in (login options build `allowCredentials` from this read) | A browser rejects a longer list, so no one can sign in |
| 2 | The passkey script declares no top-level `Admin`: it adds `Admin.Credentials` to the global that `admin.js` declares | Admin shell | The browser drops the whole script, and the settings page shows no passkey section |
