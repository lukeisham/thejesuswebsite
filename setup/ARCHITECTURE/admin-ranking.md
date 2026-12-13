# Admin ranking

Lets an admin list be reordered by drag or by keyboard, and works out the new sort order of the items, so that a saved list keeps the order the admin chose.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Pointer or keyboard move of a row | `user action` | Admin list pages |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `AdminRanking`, `AdminRanking.computeSortOrders`, `AdminRanking.init` | `global` | Collections, Resource records, Wikipedia list |

## 3. Uses

None.

## 4. Cross-module behaviour

None.
