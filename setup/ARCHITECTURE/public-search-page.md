# Public search page

Lets a visitor find content of every type from one box, and fold filters away on a small screen.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The `q` and `type` values in the page address | `snapshot` | Browser address bar |
| Typing in `search-input` and a click on a chip in `filter-chips` or `mode-chips` | `user action` | Visitor |
| The `result_type`, `slug`, `title`, `snippet` and `thumbnail` of each result | `service` | Public data access |
| The open filter groups, saved under `filter_groups_open` | `snapshot` | Browser session storage |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `frontend/assets/js/search.js` | `export` | Search |
| `initFilterPanel` | `export` | Evidence and challenge pages |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `search` | `export` | Public data access |
| `getParams` | `export` | Public routing |
| `debounce`, `html`, `raw`, `safeJoin`, `renderBadge`, `renderSnippet`, `showToast` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-search-page.test.js` covers rows 1 to 5 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each page that loads a script of this module has every element id that the script looks up | Search | A part of the page stays empty or hidden, with at most a console warning |
| 2 | Each detail link that this module builds starts with the `urlPattern` of a content type, and each plain link it returns names an existing file | Configuration | A list row or a link leads to the 404 page |
| 3 | The type chips and the result links cover each type in `SEARCHABLE` | Search | A result type cannot be filtered, or its rows link to nothing |
| 4 | A page that calls `initFilterPanel` has a `data-action="filter-toggle"` button whose `aria-controls` names its panel. In the panel, each `.filter-group__lead` button names its group of chips in `aria-controls`, and a page calls it after it marks the active chips | Evidence records | The filter button does nothing |
| 5 | Each search result row shows the standard list thumbnail from the result `thumbnail` in the `.search-result-row__thumb-img` box with `alt=""` and lazy loading, and the `.search-result-row__thumb-placeholder` box where the result has none, under the same placeholder rule as every other list | Search, Pictures | A broken-image glyph shows, or a screen reader reads each result title twice |
