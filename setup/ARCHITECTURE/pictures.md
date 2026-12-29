# Pictures

The home of every registered site picture: it registers each upload once, holds the canonical description, and lets editors pick, place and organise pictures.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Raw picture bytes in the `buffer` of an upload, with optional `alt`, `caption`, `credit`, `tags` and `is_decorative` metadata, and the file's `name`, which names the stored files | `route` | Signed-in admin, through every editor, thumbnail field and the Pictures page |
| Picture metadata edits: `alt`, `caption`, `credit`, `details`, `tags`, `is_decorative` | `route` | Signed-in admin, on the Pictures page |
| Grid reads naming `search`, `mode`, `filter`, `sort`, `tag`, `contentType`, `page` and `limit` | `route` | Signed-in admin, on the Pictures page and in the library |
| The dedicated picture and thumbnail columns and the body columns the usage scan reads, named in row 8 | `table` | The record, Maps and Site settings modules |
| A picture chosen, placed or cleared in the picker, insert flow or Pictures page | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `POST /uploads`, `GET /pictures`, `GET /pictures/:id`, `PUT /pictures/:id`, `DELETE /pictures/:id` | `route` | Pictures, Save records |
| `api/routes/uploads.js`, `api/routes/pictures.js` | `export` | API wiring |
| `uploadPicture` | `export` | Pictures |
| `listPictures`, `getPicture`, `findPictureByPath`, `findPictureByHash`, `createPicture`, `updatePicture`, `deletePicture`, `listPictureUsages` | `export` | Pictures |
| `listAiUses` | `export` | Evidence records, Essay records, Debate and historiography records, News and blog records |
| `pictures` | `table` | Pictures, Save records, Database, Evidence records, Essay records, Debate and historiography records, News and blog records, Resource records, Search, Document records, Archaeological sites |
| `AdminPictureLibrary`, `AdminPictureLibrary.mount`, `AdminPictureLibrary.upload`, `AdminPictureLibrary.choose`, `AdminPictureLibrary.fetchPage`, `AdminPictureLibrary.normalisePicture`, `AdminPictureLibrary.pictureFileName`, `AdminPictureLibrary.uploadProblem`, `AdminPictureLibrary.ACCEPT`, `AdminPictureLibrary.MAX_BYTES` | `global` | Pictures, Debate and historiography records, Essay records, Evidence records, News and blog records, Document records, Publishing, Collections |
| `AdminImagePicker`, `AdminImagePicker.mount`, `AdminImagePicker.mountCard` | `global` | Pictures, Debate and historiography records, Essay records, Evidence records, Maps, News and blog records, Site settings |
| `AdminInsertImage`, `AdminInsertImage.wireButton`, `AdminInsertImage.wireRichText`, `AdminInsertImage.insertIntoEditor`, `AdminInsertImage.choosePicture`, `AdminInsertImage.figureFromPickerResult`, `AdminInsertImage.placementResult`, `AdminInsertImage.placementProblem` | `global` | Pictures, Debate and historiography records, Essay records, Evidence records, News and blog records, Document records, Publishing, Collections |
| `AdminPicturesPage`, `AdminPicturesPage.mount`, `AdminPicturesPage.figureReference`, `AdminPicturesPage.figureShortcode`, `AdminPicturesPage.usageLabel`, `AdminPicturesPage.usageRecordHref` | `global` | Pictures |
| `api/scripts/check-pictures.js`, `api/scripts/backfill-evidence-images.js`, `api/scripts/create-avif-copies.js` | `service` | Pictures |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `isAiUses` | `export` | AI highlight |
| `intakeImage`, `removeStoredImage`, `standardizeImage`, `createDisplayCopy`, `DISPLAY_COPY_WIDTH`, `makeThumbnailBuffer`, `THUMBNAIL_WIDTH`, `createAvifCopy`, `avifPathFor`, `existingAvifPath` | `export` | Uploads and images |
| `AdminFigureShortcodes`, `AdminRichTextEditor` | `global` | Admin editor parts |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminHttp`, `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `safeWriteFile`, `registerFuzzyMatch` | `export` | Server core |
| `db` | `export` | Configuration |
| `pickWritable`, `paginate`, `cachedStatement` | `export` | Database access |
| `evidence` | `table` | Evidence records |
| `challenges`, `responses`, `historiography` | `table` | Debate and historiography records |
| `context_essays` | `table` | Essay records |
| `blog_posts`, `news_articles` | `table` | News and blog records |
| `site_settings` | `table` | Site settings |
| `maps` | `table` | Maps |
| `creativecommons.org` | `service` | Outside (licence pages that credit lines link to) |
| `sharp` | `service` | Outside (npm package, optional) |
| `better-sqlite3` | `service` | Outside (npm package) |
| `collections` | `table` | Collections |
| `collection_items` | `table` | Collections |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-pictures.test.js` covers rows 1 to 8 by text scan. `api/tests/guide-modules.test.js` covers the tables in sections 1 to 3, ownership, layers and cycles.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Many doors, one pipeline: editor insert, paste, drag-drop, every thumbnail field, the Pictures page, Maps and Site settings upload only through `AdminPictureLibrary.upload` on the client and `uploadPicture` behind `POST /uploads` on the server. The client sends the raw binary body through the `AdminHttp` request call; no editor, picker or page invents its own upload path, and no foundation module calls Pictures: a page passes the upload call into the editor as an option | Admin editor parts, the record modules, Maps, Site settings | One door skips validation, deduplication or registration, and the registry stops being the list of every picture |
| 2 | The shared picture contract, stated once here and cross-referenced from Admin editor parts, Public figures and Public text helpers: a figure carries `pictureId` (registry id, null only pre-registry or unregistered), `src` (stored path, never a URL or SVG), `caption`, `alt` and `credit` (the figure's own values, copied from the registry at insert; absent means none is shown, empty string is explicitly blank), `align` (null in flow, left or right floated, no centre or full-width form) and `size` (width-by-height set at insert from the registered dimensions, not user-edited), as figure-node fields in a document body. Alt is required unless the registry row is decorative, caption and credit are optional, and publishing is never blocked. The picker and placement flow resolve null on cancel, else the picture with its caption, alt, credit, align and size for a body insert or the picture reference for a thumbnail or dedicated field; they never splice text or nodes themselves, choosing from the library uploads nothing, and cancelling after an upload leaves a registered unused picture | Admin editor parts, Public figures, Public text helpers, the record modules | The editor, renderer and library disagree on figure fields, or a cancelled pick leaves a half-inserted figure |
| 3 | Content-hash deduplication: re-uploading the same bytes returns the existing registry entry with `deduped` set and writes no second copy. The upload resolves the picture reference `id`, `image_path`, `thumb_path`, `display_path`, `width`, `height`, `alt`, `caption`, `credit`, `details`, `is_decorative`, `tags`, `content_hash` and `deduped`; a registry failure is an error and the files just written are removed, never a silent unregistered file | Every upload door | The same picture is stored twice, or a file exists that no registry row names |
| 4 | The registry is the home of canonical `alt`, `caption`, `credit`, `details`, `tags` and `is_decorative`. The picker prefills from it, a body insert and the Pictures page copy buttons put these values into the figure (the public page reads only the figure), and a per-use value is a snapshot: editing the registry never rewrites a body figure or a per-use thumbnail alt. A per-use thumbnail alt that is null falls back to the registry value, and a body figure never does. The picker button "Use the picture's own alt text" saves null, and a blanked alt field saves empty text, which stays blank. Saving a record never copies a per-use alt into the registry: an empty registry alt stays empty until an editor types it on the Pictures page, or an approved register run of `api/scripts/check-pictures.js` backfills it | The record modules, Public figures | A metadata edit silently changes published pages, or a blank alt and an inherited alt are confused |
| 5 | A thumbnail field references the same registered picture: setting it from the library or an upload stores the main path and its own alt column, with no second upload and no second resizing. List reads join the registry for the thumbnail derivative and the effective alt | News and blog records, Essay records, Debate and historiography records | A thumbnail drifts from the registered picture, or a list downloads the main copy |
| 6 | Delete is guarded: a picture still used anywhere the usage scan reads is refused with the usages named; an unused picture deletes its registry row and then its files, and a file-removal failure is reported as an orphan, never swallowed. Replacing a picture creates a new registry entry and leaves every existing usage unchanged; the old row stays while nothing names it, and the linter reports it as `unused_pictures` | The record modules, Maps, Site settings | A page loses its picture, or a replace silently repoints published usages |
| 7 | Orphans are reported, never auto-deleted: `api/scripts/check-pictures.js` audits registry rows, files and usages and writes nothing in audit or check mode; cleanup runs only under its explicit apply switch after the report is approved, and it removes only `orphan_files`. A registered picture that no usage names is reported as `unused_pictures` (a warning) and no mode removes it. Regeneration cuts a display copy from the stored main copy, so a tall picture keeps its width, and a picture counts as regenerated only when every derivative it needed was made. A Sharp failure leaves a recorded null derivative (`thumb_path` or `display_path`) that the linter reports, not a silent gap | Deploy and server, Database | Cleanup deletes a picture a page still uses, or a missing derivative hides until a page renders without one |
| 8 | The usage scan reads the dedicated columns (`image`, `thumbnail_path`, `image_display_path`, `challenge_picture`, `blog_thumbnail`, `hero_image`, `news_article_thumbnail`, `essay_thumbnail`, `response_thumbnail`, `historiography_thumbnail`, `og_image`, `image_path`) and the body columns (`description`, `challenge_body`, `challenge_summary`, `response_content`, `essay_content`, `blog_content`; a witness, apologetic record and world event use `image` and `description`) as JSON figure nodes, never plain-text shadows. External and `/assets/` references are reported, never registered, and a body the scan cannot read as a document blocks delete and orphan cleanup. The evidence Pictures-section extraction exception applies to figure nodes | Evidence records, Debate and historiography records, Essay records, News and blog records, Maps, Site settings | A used picture looks unused and is deleted, or a backup copy keeps a dead picture alive forever |
| 10 | `details` holds `description`, `maker`, `title`, `date`, `medium`, `holder`, `photographer`, `licence` and `source_url`. A save with `details` builds `caption` and `credit` from them in `api/lib/picture-details.js`, and the picker does not edit those two lines for such a picture. In the lines, a title between asterisks is italic (the plain-text shadow of a body drops the asterisks, behaviour test `api/tests/rich-text-document.test.js`), a Creative Commons licence gets its creativecommons.org address, and a credit part, divided by ` · `, that ends in an https address is a link | Public figures, Public DOM helpers, the record modules | A hand edit is lost at the next save, or a page shows asterisks and bare addresses |
| 9 | The picture dialog layer, `--admin-z-dialog`, is above the sidebar and the modals, because the dialog opens over the first and from inside the second | Admin shell, Admin components | The dialog opens behind the sidebar or a modal, and a picture cannot be chosen |
