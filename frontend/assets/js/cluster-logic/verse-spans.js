/**
 * Verse reference spans.
 *
 * Pure, DOM-free. Turns a stored reference such as "Mark 15:42-46" into
 * numbers that can be compared, so event-squares.js can tell whether one
 * event's verses fall within another's. A verse is `chapter * 1000 + verse`,
 * and a whole chapter runs from verse 0 to 999, so spans are for comparison
 * only and not for counting verses.
 *
 * @module cluster-logic/verse-spans
 */

const CHAPTER = 1000;

/**
 * The spans of one reference. Read forms: "Book 3", "Book 5-7", "Book 3:16",
 * "Book 3:16-18", "Book 3:16-4:2", and more parts after a comma, which stay in
 * the chapter before them.
 *
 * @param {?string} reference - a `primary_verse` or `secondary_verse` value
 * @returns {Array<{book:string, from:number, to:number}>} empty when there is
 *   no reference, or it is not one of these forms
 */
export function verseSpans(reference) {
  if (!reference) return [];
  const whole = /^\s*((?:[1-3]\s)?\D+?)\s*(\d[\d:,\s–-]*)$/.exec(reference);
  if (!whole) {
    console.warn("verse-spans: unreadable reference", { reference });
    return [];
  }

  const book = whole[1];
  const spans = [];
  let chapter = null;
  for (const part of whole[2].split(",")) {
    const m = /^\s*(\d+)(?::(\d+))?(?:\s*[-–]\s*(\d+)(?::(\d+))?)?\s*$/.exec(part);
    if (!m) {
      console.warn("verse-spans: unreadable reference", { reference });
      return [];
    }
    const [, a, av, b, bv] = m;
    let from;
    let to;
    if (av !== undefined) {
      chapter = Number(a);
      from = chapter * CHAPTER + Number(av);
      if (b === undefined) to = from;
      else if (bv !== undefined) {
        chapter = Number(b);
        to = chapter * CHAPTER + Number(bv);
      } else to = chapter * CHAPTER + Number(b);
    } else if (chapter !== null) {
      // After a comma, a bare number is a verse of the chapter before it.
      from = chapter * CHAPTER + Number(a);
      to = chapter * CHAPTER + Number(b ?? a);
    } else {
      from = Number(a) * CHAPTER;
      to = Number(b ?? a) * CHAPTER + CHAPTER - 1;
    }
    spans.push({ book, from, to });
  }
  return spans;
}
