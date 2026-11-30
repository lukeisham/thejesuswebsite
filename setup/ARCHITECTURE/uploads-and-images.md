# Uploads and images

Stores the images that the admin uploads, makes the smaller copies that pages need, and lets only image files into the public uploads folder.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `filename`, `data` (base64 image) | `route` | Admin shell (`Admin.uploadImage`) |
| Image chosen in the picker | `user action` | Evidence records, News and blog records |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `POST /uploads` | `route` | Admin shell |
| `api/routes/uploads.js` | `export` | API wiring |
| `standardizeImage`, `createDisplayCopy` | `export` | Evidence records |
| `AdminImagePicker` | `global` | Evidence records, News and blog records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `requireAuth` | `export` | Server core |
| `safeMkdir`, `safeWriteFile` | `export` | Server core |
| `ERRORS`, `sendError` | `export` | Server core |
| `Admin` | `global` | Admin shell |
| `showToast` | `global` | Admin components |
| `sharp` | `service` | Outside (npm package, optional) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-uploads-and-images.test.js` covers row 2 by text scan. Row 1 is checked by behaviour tests in `api/tests/uploads.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Uploads accept images only, chosen by the first bytes of the file, never by name or type | nginx, which serves the uploads folder from the site origin | The browser's script policy trusts every file on our origin, so a script file uploaded here would run as a page script (see the security guide) |
| 2 | `POST /uploads` returns `image_path`, `thumb_path` and `display_path`, and `Admin.uploadImage` passes them on unchanged | Admin shell | An editor saves an image with no path, or with a stale copy path |
