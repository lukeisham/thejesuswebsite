# Credentials

Stores the passkeys that let the admin sign in, so the signed-in admin can enrol a new device or remove a lost one.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `public_key`, `credential_id`, `user_handle`, `sign_count` | `export` | Sign-in (`create`, `updateSignCount`) |
| Delete button on a passkey row | `user action` | Site settings (`admin/settings/index.html`) |
| `--confirm` and `DRY_RUN` | `user action` | Operator running `api/scripts/reset-credentials.js` and `api/scripts/cleanup-credentials.js` by hand |
| `DB_PATH`, or the file `thejesuswebsite.db` when it is not set, which the cleanup script opens | `snapshot` | Operator running `api/scripts/cleanup-credentials.js` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `getByCredentialId`, `getByUserHandle`, `getByUserHandleForLogin`, `getAllByUserHandle`, `countAll`, `countByUserHandle`, `getById`, `create`, `updateSignCount`, `remove` | `export` | Sign-in, API wiring |
| `Admin.Credentials` | `global` | Site settings |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable` | `export` | Database access |
| `Admin.api` | `global` | Admin shell |
| `Admin` | `global` | Admin shell |
| `Passkey` | `global` | Sign-in |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-credentials.test.js` covers rows 1 and 2 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Passkey login reads at most 64 credentials for one user handle (`LIMIT 64` in `getByUserHandleForLogin`), and the cleanup script keeps the same 64 (`KEEP` in `api/scripts/cleanup-credentials.js`) | Sign-in (login options build `allowCredentials` from this read) | Cleanup keeps a different number from the one login reads, so the stored list and the login list drift apart |
| 2 | The passkey script declares no top-level `Admin`: it adds `Admin.Credentials` to the global that `admin.js` declares | Admin shell | The browser drops the whole script, and the settings page shows no passkey section |
