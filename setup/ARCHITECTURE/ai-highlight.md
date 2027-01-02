# AI highlight

Readers can see which parts of a page had AI help, and what kind, so that they can judge the work.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| A click or key press on a bold word of a record's line | `user action` | Visitor |
| A highlighter word, "Erase" or a "Sources" tick in an editor | `user action` | Admin |
| A selection or a cursor move in an editor's body | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `renderAiLine` | `export` | Essay and response pages, Evidence and challenge pages, News and blog pages |
| `aiAttribute` | `export` | Public text helpers, Evidence and challenge pages |
| `AI_USE_KEYS`, `AI_PART_KEYS`, `DEFAULT_AI_USES`, `isAiUses`, `isAiUseList`, `isAiParts` | `export` | Essay records, Evidence records, Debate and historiography records, News and blog records, Pictures, Agent tool, Publishing |
| `listBlocks`, `markBlock`, `markWords` | `export` | Agent tool |
| `mountAiUses`, `AI_USE_TYPES` | `export` | Essay records, Evidence records, Debate and historiography records, News and blog records, Pictures, Publishing |
| `mountAiHighlight` | `export` | Essay records, Evidence records, Debate and historiography records, News and blog records, Publishing |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-ai-highlight.test.js` covers rows 1 to 4, 6 and 7 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The five use keys are the same in `api/lib/ai-uses.js`, `frontend/assets/js/utils/ai-highlight.js` and `admin/assets/js/admin-ai-uses.js`, and the last two list them in one order with one label each | The record modules, Pictures | A stored use has no word or no colour |
| 2 | The five wash colours have the same values in the public and the admin variables files | Public text helpers | The editor shows a colour that the reader does not see |
| 3 | The words are text with a colour wash: no border, box or button shape. A word is bold and can be clicked only when the record used that AI. One wash shows at a time, and a reload clears it | The record pages | The line turns back into a panel, or an unused word looks used |
| 4 | `index.html` and `about.html` load `frontend/assets/js/site-page.js`, which draws each page's line with `renderAiLine` from the data on `ai-declaration`, and on About a second time into `ai-declaration-foot` above the date line, under the paragraph that starts "AI assistance" or "A.I. declaration", and the declared keys are those of `api/lib/ai-uses.js` | Publishing, Public page shell | A page shows no declaration, or names a type that no record shows |
| 5 | A mark is stored as the `ai` mark on text and as `aiUses` on a figure, table or video. A picture's own uses are its `ai_uses`, and a record's list of sources is its `ai_parts` | Public text helpers, Admin editor parts, Pictures | A mark saves, and no page shows it |
| 6 | The editor shows each use of a marked part: the rich-text editor sets the bands of each part, and the admin highlighter stylesheet draws them | Admin editor parts | A marked part shows no colour, or hides a use |
| 7 | A highlighter word is pressed while the selected or clicked content holds its use, and pressing it again removes the use: the highlighter reads `aiUses` and hears `addSelectionListener` of the editor handle | Admin editor parts | A word stays switched off over marked content |
