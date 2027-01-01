# Diagrams

Someone drawing a diagram for the site picks its class and gets that class's look and layers, so that diagrams read as one set.

This file covers diagrams that explain data or places.

## §16 Diagrams

| § | Covers |
| :-- | :-- |
| 16.1 | The two classes |
| 16.2 | Data diagrams |
| 16.3 | Visual diagrams |
| 16.4 | Layers |
| 16.5 | Labels |
| 16.6 | The copied image |
| 16.7 | The highlight sequence |
| 16.8 | Year columns and impact light |

### §16.1 Classes

| Class | Shows | Example |
| :-- | :-- | :-- |
| Data diagram | Dates, people, sources and how they connect | Dating the Life of Jesus |
| Visual diagram | A place or a thing, drawn | Jerusalem, AD 30 |

### §16.2 Data diagram

The look follows Mark Barry's Visual Unit (visualunit.me). Take the style only, never the artwork.

| Part | Rule |
| :-- | :-- |
| Ground | White, with wide white space |
| Type | Heavy sans capitals title, with a light subtitle after a vertical bar |
| Rules | Thick black rule under the title and each section heading. Dotted guides |
| Lines | Flat ruling bars with round ends, and ring nodes where one ruler follows another |
| Colour | Calm and soft: charcoal ink, one muted brick accent for Jesus, purples for Rome, sea greens for the Herods, slate for the priests, amber for a rival date |
| Year bars | On a year-by-year timeline, a faint bar for each year, with alternate years a shade darker |
| Keys | Numbered or lettered discs that match the key in text |
| Cascade | On the Life and Death diagrams, Biblical markers that crowd together step rightward in date order, each one row lower than the last. A move back up starts a new cascade. Guide test: `api/tests/guide-style-diagrams.test.js` |
| Lines of words | One element with its own `data-text` for each line. No automatic wrapping |
| Below the drawing | Only footnotes and references show, on every diagram page. The key stays in the page for labels and screen readers |

Colours come from the `--diagram-*` tokens in `variables.css`.

### §16.3 Visual diagram

A clear educational illustration: crisp, precise line work with soft, natural colour.

| Part | Rule |
| :-- | :-- |
| Subject | A clean cutaway, cross-section or exploded view |
| Ground | Pure white or very lightly textured |
| Callouts | Thin leader lines to well-spaced labels, each a name and a short explanation |
| Feel | Uncluttered and calm, dense with information. Clarity before decoration |

### §16.4 Layers

| Class | Layer | Holds |
| :-- | :-- | :-- |
| Data | Base | The drawing itself. Always shown |
| Data | Records | An element that opens a published record outlines on hover and focus. It has no marker |
| Data | Explain | Highlighted key elements, numbered discs and their labels |
| Visual | View | North, South, East or West |
| Visual | State | Enclosed or Cutaway |
| Visual | Labels | Leader lines and callouts |

### §16.5 Labels

A label opens on hover, keyboard focus and tap, and `Escape` closes it. Its words are the words of the key in the page's text.

The cursor says what a pointer does. Guide test: `api/tests/guide-style-diagrams.test.js`

| Cursor | On |
| :-- | :-- |
| Hand | A link to a record or witness, and a linked marker or a year that a click lights |
| Question mark | Every other part, such as a Biblical marker with no record |
| Open hand | The ground, which drags |

On the Life diagram, each piece of external evidence links to a witness page. Each Biblical marker links to an evidence record, or carries `d-unlinked` until one exists.

### §16.6 Copied image

The copy holds the layers on screen, on a white ground. A diagram with panels gets one copy button for each panel, so that text stays readable in an uploaded picture.

### §16.7 Highlight sequence

A data diagram shows one part at a time, in the order the admin chooses. With no saved order, it follows the steps drawn in its own page, if it has any.

| Part | Rule |
| :-- | :-- |
| Spotlight | The rest of the drawing is shaded with the diagram paper. The current part, and each part that it names, has an accent outline |
| Count | A dark pill with a path icon and `x / y` |
| Controls | Back and Next above the drawing. Once started, a click on the drawing also goes forward |
| Start and end | Position 0 shows the whole drawing. The step after the last returns to it |
| Track | One mark for each step, filled to the current one |
| Caption | The words of the current part |

### §16.8 Year columns and impact light

A data diagram on a year scale can answer what one year, or one part, bears on.

| Part | Rule |
| :-- | :-- |
| Year column | A click on a year lights the whole column in the selection colour. Several can be lit. A second click clears one |
| Marker | A click on a marker or its evidence keeps that set clear, with its line in the selection colour, and fades the rest |
| Selection colour | `--diagram-select`, never the accent that draws the life of Jesus |
| Impact | A right-click on a ruler or marker lights the years that it affects, with a soft accent glow, and outlines the part |
| Reason | One line above the drawing says why those years |
| Clearing | A click elsewhere clears the impact and the marker, and `Escape` clears all |
