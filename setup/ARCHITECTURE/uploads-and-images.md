# Uploads and images

Turns untrusted image bytes into stored derivative files under the public uploads folder, so only real images reach the site origin.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Untrusted image bytes in a `buffer`, and the uploaded file's `name` | `export` | Pictures |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `intakeImage`, `removeStoredImage` | `export` | Pictures |
| `standardizeImage`, `createDisplayCopy`, `DISPLAY_COPY_WIDTH` | `export` | Pictures |
| `makeThumbnailBuffer`, `THUMBNAIL_WIDTH` | `export` | Pictures |
| `createAvifCopy`, `avifPathFor` | `export` | Pictures |
| `existingAvifPath` | `export` | Pictures, Evidence records, Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `ERRORS` | `export` | Server core |
| `safeMkdir`, `safeWriteFile` | `export` | Server core |
| `sharp` | `service` | Outside (npm package, optional) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-uploads-and-images.test.js` covers rows 1 to 7 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Intake accepts images only, typed by the first bytes of the file (JPEG, PNG, GIF or WebP), never by name or declared type; SVG and AVIF are refused by having no magic-byte entry | Pictures, nginx, which serves the uploads folder from the site origin | The browser's script policy trusts every file on our origin, so a script file stored here would run as a page script |
| 2 | `intakeImage` returns `image_path`, `thumb_path`, `display_path`, `width`, `height` and `ext`, writing under `public/uploads/` in a year and month folder with a new file name for every store, made from the uploaded name and a random tail. A derivative that cannot be made is null in the result, never a failed intake, and a GIF is stored untouched with no derivative copies. The `ext` is that of the main copy, which is `jpg` for an opaque PNG whose JPEG is under a quarter of its size | Pictures | A replaced picture keeps its old address and visitors keep the old picture for a year, or an upload fails over a derived copy |
| 3 | The derivative widths are constants here: the main copy fits the standardising bound in `api/lib/image-standardize.js`, the thumbnail's shorter side is `THUMBNAIL_WIDTH` (160 px, twice the 80 px square list box) in `api/lib/image-intake.js`, and `DISPLAY_COPY_WIDTH` in `api/lib/image-display-copy.js` equals the display descriptor in `frontend/assets/js/evidence-detail.js`. A new derivative size is regenerated from the stored main copy by script, never by re-uploading: `api/scripts/rebuild-thumbnails.js` cuts again every thumbnail smaller than a new upload would get, under a new file name and repoints its registry and evidence rows | Pictures, Evidence and challenge pages | The browser picks the wrong file, or a new size forces a re-upload that duplicates the picture |
| 4 | `/uploads/` is cached immutable for a year (Deployment guide), which is safe only because every store and every replacement takes a new file name | Deploy and server, Pictures | A visitor keeps a replaced picture from cache for a year |
| 5 | Alt text for an uploaded image comes from a stored alt text column, named with the suffix _alt, that the admin form writes: blog, news, essay, response and historiography thumbnails each have one beside the thumbnail column, as do the evidence and challenge dedicated pictures. A new image field is nullable and has its own such column | News and blog records, Essay records, Debate and historiography records, Evidence records, the public pages | A screen reader gets a missing or stale description |
| 6 | An AVIF copy sits beside a stored main copy or display copy under the same name ending `.avif`, only when it is smaller. Intake cuts it from the uploaded bytes, not from the stored copy. It has no database column: it is found by its name, `removeStoredImage` removes it with its source, the orphan cleanup keeps it, and the evidence page and its generated preload draw it in place of its source. `deploy.sh` writes missing copies before the pages | Pictures, Evidence records, Publishing, Deploy and server | The preload and the page fetch two files, or a cleanup removes a copy that a published page names |
| 7 | The bytes as uploaded are kept under the main copy's name in a folder beside `public/uploads/` whose name adds -originals, which is not served. `removeStoredImage` removes the original with its main copy, and the backup script copies the folder. A GIF has none | Pictures, Deploy and server | Camera location data is published, or a deleted picture stays on disk |
