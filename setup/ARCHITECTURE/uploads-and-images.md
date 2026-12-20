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

Guide test: `api/tests/guide-uploads-and-images.test.js` covers rows 2 and 4 by text scan. Row 1 is checked by behaviour tests in `api/tests/uploads.test.js`. Row 5 is covered by `api/tests/guide-admin-editor-parts.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Uploads accept images only, chosen by the first bytes of the file, never by name or type | nginx, which serves the uploads folder from the site origin | The browser's script policy trusts every file on our origin, so a script file uploaded here would run as a page script (see the security guide) |
| 2 | `POST /uploads` returns `image_path`, `thumb_path` and `display_path`, and `Admin.uploadImage` passes them on unchanged | Admin shell | An editor saves an image with no path, or with a stale copy path |
| 3 | Alt text for an uploaded image comes from a stored alt text column, named with the suffix _alt, that the admin form writes. A new image field is nullable and has its own such column | Evidence records, News and blog records, the public pages | A screen reader gets a missing or stale description |
| 4 | `DISPLAY_COPY_WIDTH` in `api/lib/image-display-copy.js` equals the `720w` descriptor in `frontend/assets/js/evidence-detail.js`, and a replaced picture gets a new file name | Evidence and challenge pages, Deploy and server | The browser picks the wrong file, or a visitor keeps the old picture for a year |
| 5 | The shared picture contract as consumed by the editor, stated here until a Pictures module guide adopts it unchanged: a figure node carries `pictureId` (registry id, null only pre-registry or unregistered), `src` (stored path, never a URL or SVG), `caption`, `alt` and `credit` (per-use override; absent inherits the registry value, empty string is explicitly blank and wins), `align` (null in flow, left or right floated) and `size` (width-by-height set at insert from the registered dimensions, not user-edited). Upload is one pipeline behind `Admin.uploadImage` today and the picture library call when it lands; the picker resolves null on cancel, else the picture with its caption, alt, credit, align and size for a body insert, and never splices text or nodes itself, so cancelling leaves no half-inserted figure and choosing from a library uploads nothing. Alt text is required unless the registry row is decorative, caption and credit are optional, and publishing is never blocked for a missing one. Usage scanning reads figure references as shortcodes or JSON nodes per each row's declared format during dual-read, never retained originals or plain-text shadows | Admin editor parts, Essay records, Public figures | The editor and a later picture library disagree on figure fields, or a cancelled pick leaves a figure with no picture |
