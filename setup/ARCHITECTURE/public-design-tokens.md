# Public design tokens

The one set of public design values, so that every public page shares its colours, type, spacing and motion, and a change is made in one place.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `reduced-motion` class on the html element | element | Site chrome scripts |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `--bg-primary` and the other custom properties in `frontend/assets/css/base/variables.css` | global | Public components, Public page shell |
| `skip-link` in `frontend/assets/css/base/invisible-header.css` | class | Site chrome scripts (skip-link focus), Public page shell (page markup) |

## 3. Uses

None.

## 4. Cross-module behaviour

None.
