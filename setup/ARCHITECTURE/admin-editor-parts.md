# Admin editor parts

Shared admin editor helpers: validation, id lists, figure and footnote panels, and the save scaffold. Every record editor uses the same ones.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `AdminEditorUtils`, `AdminEditorUtils.parseIdList`, `AdminEditorUtils.validate`, `AdminEditorUtils.wireAutoSlug`, `AdminEditorUtils.wireInsertImageButton`, `AdminEditorUtils.mountFigureCaptionsPanel`, `AdminEditorUtils.mountMlaPanel` (takes the Sources panel as `opts.sourcesPanel`, required) | `global` | Collections, Debate and historiography records, Essay records, Evidence records, News and blog records, Admin editor parts |
| `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp`, `AdminFigureCaptions`, `AdminFootnotesPanel`, `AdminFigureShortcodes` | `global` | Debate and historiography records, Essay records, Evidence records, News and blog records, Admin editor parts |
| `UpdateRecord` | `global` | Arbor, Timeline, Admin editor parts |
| `AdminInsertImage` | `global` | Debate and historiography records, Essay records, Evidence records, News and blog records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `Admin`, `Admin.slugify`, `Admin.statusBadge` | `global` | Admin shell |
| `showToast` | `global` | Admin components |
| `.admin-form-card--stacked` | `class` | Admin components |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-admin-editor-parts.test.js` covers rows 1 to 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `AdminEditorUtils.esc` escapes the same five characters to the same entities as `escapeHTML` in `frontend/assets/js/utils/escape-html.js` | Public DOM helpers | Text escaped in the editor differs from the public page, and a missed character leaves a page open to injected markup |
| 2 | `AdminEditorUtils.SLUG_PATTERN` equals the `SLUG_PATTERN` in `api/lib/journal-field-validation.js` | Essay records | The form accepts a slug that the API refuses, and the save fails after the editor said it was valid |
| 3 | Auto-slug is `AdminEditorUtils.wireAutoSlug`, which never rewrites a slug that is filled when the page wires it. The slug rule is `Admin.slugify` in `admin/assets/js/admin.js` only, and no other admin file holds it | Essay records, Debate and historiography records, Evidence records, News and blog records, Collections, Wikipedia ranking | A fix reaches only some editors, or a new title changes a published URL |
| 4 | The identifier shortcode help in `admin/assets/js/admin-shortcode-help.js` states the manuscript badge rule: the badge shows the common or technical name, links to the manuscript's entry on the Manuscripts page, and renaming it in Admin Manuscripts corrects every mention | Resource records | An editor expects a manuscript badge to link to an external webpage, or renames it in the wrong place |
