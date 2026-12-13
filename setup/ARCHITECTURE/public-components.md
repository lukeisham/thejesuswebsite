# Public components

Shared styles for the parts of the public site: cards, buttons, tables, badges, icons, toasts, the sidebar, the cookie banner and the footer, so that every page gets the same look.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Class names on page elements | element | Public page shell, Site chrome scripts, Public routing, Public DOM helpers |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `toast`, `toast-container`, `toast--visible` | class | Public DOM helpers (toast script) |
| `cookie-consent`, `cookie-consent__text`, `cookie-consent__actions`, `cookie-consent__accept`, `cookie-consent__decline` | class | Site chrome scripts (cookie script) |
| `sidebar--open`, `nav-item--active` | class | Public routing (sidebar script) |
| `.filter-bar`, `.filter-bar__chips`, `.filter-bar__toggle`, `.filter-bar__toggle-label` | `class` | Evidence records, Debate and historiography records |
| `.scroll-sentinel` | `class` | Evidence and challenge pages, Essay and response pages, News and blog pages, Historiography pages, About and resources pages, Wikipedia list |

## 3. Uses

None.

## 4. Cross-module behaviour

None.
