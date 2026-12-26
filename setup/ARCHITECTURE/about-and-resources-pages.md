# About and resources pages

Tells visitors who is behind the site and how it was made, and lets them browse its curated reading lists.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The `created` and `edited` dates in `about-dates.json` | `snapshot` | Public page shell |
| The `key` or `list_key` value in the page address, or the `category` data value of the page body | `snapshot` | Browser address bar and the page |
| Resource rows with `item_type`, `resource_title`, `resource_url`, `resource_description`, `primary_verse`, `secondary_verse` and `gospel_category`, the record lists' `numbers`, `date_from`, `author` and `location`, and the Sources list's MLA citation fields | `service` | Public data access |
| Scrolling to `scroll-sentinel`, the `retry-load` button, the sentence search of each list and the Places filters | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `frontend/assets/js/resources.js` | `export` | Resource records |
| `frontend/assets/js/places.js` | `export` | Resource records |
| `bookOf`, `isNamed` | `export` | Collections |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `enableDefinitionDismiss`, `isAiDeclarationHidden`, `setAiDeclarationHidden` | `export` | Public DOM helpers |
| `getResources` | `export` | Public data access |
| `getAboutDates` | `export` | Public data access |
| `getParams` | `export` | Public routing |
| `html`, `raw`, `showToast`, `delegate`, `safeHref`, `safeJoin` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `renderCreatedEditedLine` | `export` | Public text helpers |
| `esvPassageUrl`, `BOOK_FORMS` | `export` | Public text helpers |
| `formatMlaCitation` | `export` | Public text helpers |
| `registryHref` | `export` | Public text helpers |
| `textValue`, `createLink`, `mapCell`, `pleiadesCell`, `recordMapKeys`, `startPlaceTable` | `export` | Map labels |
| `https://pleiades.stoa.org` | `service` | Outside (the Pleiades gazetteer) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-about-and-resources-pages.test.js` covers rows 1 to 5, 7, 9 and 10 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each page that loads `resources.js` has every element id that the script looks up; `frontend/resources/places.html` loads `frontend/assets/js/places.js`, which lists published place records only and links to the Map Labels page, which links back; its element ids are row 4 of the Map labels guide | Resource records | A part of the list page stays empty or hidden |
| 2 | Each list key has one page in `frontend/resources/`, named for the key, with the key in `data-category` on its body. `places.html` loads `places.js` and `sites.html` loads `sites.js`, as `manuscripts.html` loads `manuscripts.js` (row 4) | Resource records | A list page shows no resources |
| 3 | `VALID_LIST_KEYS` and `LIST_KEY_LABELS` in `resources.js` hold the same keys as each other, and those keys are `VALID_LIST_KEYS` in `api/models/resource.model.js` and the `list_key` CHECK minus the legacy `manuscripts` key. That one difference is deliberate: the Manuscripts page is derived, not a manual list | Resource records, Database | A list that the admin fills shows as empty, or its title shows the raw key |
| 4 | `frontend/resources/manuscripts.html` lists identifiers, not a list key, so it loads `frontend/assets/js/manuscripts.js`, holds every element id that script looks up, and its entries carry manuscript entry anchors | Resource records | A manuscript mention lands on a page with no entry to scroll to |
| 5 | Only the `ot-predictions` page shows a row's `secondary_verse`: the row shows the primary verse, then an arrow, then the secondary verse. Every other list shows the primary verse only | Resource records | An arrow suggests a fulfilment on a list where the verses have no such relation, or the New Testament verse is missing |
| 6 | The People search counts a person as unnamed only when the title starts with `Unnamed`, and takes the person's book from `primary_verse` alone | Resource records, Evidence records | A person shows as named, or is missing from a book that mentions them |
| 7 | The Parables search shows a parable for the book of its `primary_verse` or of its `secondary_verse`, its parallel passage. `resources.js` mounts it on the `parables` list only | Resource records, Evidence records | A parable is missing from a Gospel that tells it |
| 8 | A row of the two witness lists, Apologetics and World Events shows its identifier under the description, and a thumbnail that opens the record page. These four lists are in date order | Resource records, Document records | A witness is shown with no identifier, or a picture with no route to its credit |
| 9 | The Sermons & Sayings search splits its rows by the `gospel_category` of the linked record, `sermons`, `aphorisms` or `discourses`, and takes the book from either verse. A row with no record shows only when no kind and no book is chosen. `resources.js` mounts it on the `sermons-and-sayings` list only | Resource records, Evidence records, Database | A sermon, aphorism or discourse is missing from its own search |
| 10 | The `objects` list is grouped under one subheading per book of `primary_verse`, in Bible order, in place of the stored subheadings, with rows that have no verse last. Each list that `resources.js` renders has a sentence search above it, also while the list is empty. A list with no sentence of its own takes its noun from `LIST_NOUNS` in `list-search.js`, which offers a book, century or author only where the rows hold one, and a word box on each of those lists except `internal-witnesses`, `external-witnesses`, `ot-verses`, `miracles`, `events`, `spiritual-entities` and `objects`. The `events` sentence also offers each subheading as a sub-section | Resource records, Document records | A list page has no search, or offers a choice that matches nothing |
| 11 | The `sources` page shows each row as an MLA citation from `formatMlaCitation`, with no rank number, in the order the API sends. A row that gives no citation is neither shown nor counted | Resource records, Public text helpers | The works-cited list shows blank or numbered entries |
