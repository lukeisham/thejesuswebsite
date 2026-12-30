# Archaeological sites

Gives each excavation its own record and page, so that a visitor can see what was found at a place apart from the place itself.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Site fields and `identifier_ids` in a `req` body | `route` | Signed-in admin |
| `page` and `limit` in `req.query` | `route` | Visitors and AI agents |
| Create, edit, publish and delete buttons | `user action` | Admin on the sites page |
| Rows of `site_identifiers`: the identifiers of each site | `table` | The database |
| The slug in the page address | `snapshot` | Browser address bar |
| The country, period and finds choices of the Sites page | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/sites.js` | `export` | API wiring |
| `GET /sites`, `GET /sites/:slug` | `route` | Public data access |
| `siteModel`, `update` | `export` | Publishing |
| `getPlacedSites` | `export` | Maps |
| `archaeological_sites` | `table` | Content index, Publishing, Resource records, Search |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `identifierHref`, `registryHref` | `export` | Public text helpers |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement`, `validateSlug`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `numberSql`, `readNumber`, `saveNumber` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange`, `isAllowedUrl`, `isIdArray` | `export` | Server core |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorUtils.wireAutoSlug` | `global` | Admin editor parts |
| `Admin`, `Admin.api`, `Admin.publishItem`, `Admin.unpublishItem`, `Admin.statusBadge`, `AdminLayout` | `global` | Admin shell |
| `AdminImagePicker`, `AdminImagePicker.mount` | `global` | Admin components |
| `GET /evidence/admin` | `route` | Evidence records |
| `GET /identifiers/admin` | `route` | Resource records |
| `evidence` | `table` | Evidence records |
| `pictures` | `table` | Pictures |
| `getSites`, `getSiteBySlug` | `export` | Public data access |
| `getSegment` | `export` | Public routing |
| `safeHref`, `showToast`, `html`, `raw`, `safeJoin`, `renderCredit` | `export` | Public DOM helpers |
| `getIdentifierLabel` | `export` | Public text helpers |
| `createPagedList`, `sliceRows` | `export` | Site chrome scripts |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-archaeological-sites.test.js` covers rows 1 to 9 by text scan. `frontend/tests/site-detail.test.js` covers the behaviour of row 10.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The model lets `update` write `published_draft`, and `api/routes/publish.js` maps `sites` to this model | Publishing | The publish button reports success and the site keeps its old state |
| 2 | The public reads return only sites with `published_draft` 1 | Visitors and AI agents | Drafts are read by anyone |
| 3 | The Sites list in `api/models/resource.model.js` links each published site to `/evidence/sites/`, and takes no manual row | Resource records | The list is empty, or holds a second copy of a site |
| 4 | `frontend/evidence/sites/[slug].html` has every element id that `site-detail.js` looks up | Publishing, which writes each public page from that template | A part of the page stays empty or hidden |
| 5 | `site-detail.js` reads the slug from the path segment that follows the `urlPattern` of `sites` | Configuration | Every site page reports that the site is missing |
| 6 | The countries, periods and finds are the same values in `api/models/site.model.js`, `admin/assets/js/admin-sites.js`, `frontend/assets/js/sites.js` and the options of `frontend/resources/sites.html` | Visitors, the admin | A choice finds no site, or a saved value is refused |
| 7 | The site page shows `image_credit`, which `api/models/site.model.js` reads from the `credit` column of `pictures`. Parts of a credit are divided by " · ", and a part that ends in an https address is shown as a link. The picture itself links to the stored main copy, which a reader can save | Pictures | A photo is published without the credit that its licence requires |
| 8 | A thumbnail on the Sites list is the site's own picture and links to the site page, which shows its credit. A site with no picture has no thumbnail | Pictures | A photo is published with no route to the credit that its licence requires |
| 9 | The Sites list and the site page show the numbers of `identifiers` in the order of `SITE_REGISTERS` in `sites.js` (IAA first), then the Pleiades number. The site page adds the registered name to an IAA number | Resource records, which own `iaa_location` | The two pages disagree, or a number for a wider area reads as the number of the site alone |
| 10 | On a site page marked `data-prerendered`, `site-detail.js` keeps the title, description, picture, modern name and credit that the generator wrote through a failed read (an error toast only). It leaves the address of a picture the generator drew alone, because that may be a smaller copy of the original. The trail in the HTML is not pre-rendered, because `addCurrentCrumb()` appends the current crumb to it | Publishing (row 14) | The text that crawlers read disappears, or the current crumb shows twice |
