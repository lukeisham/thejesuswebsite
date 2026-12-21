/**
 * Timeline node patterns.
 *
 * Pure, DOM-free helpers that decide which nodes in a period share a book and
 * which single-node periods form a staircase. `cluster-placement.js` is the
 * only caller: it uses the parsed books, the group order and the run steps to
 * set each node's cross-axis offset. setup/ARCHITECTURE/visual-placement.md
 * rows 6 and 7 hold the rules that keep the public page and the editor in step.
 *
 * @module cluster-logic/period-patterns
 */

/** Number of steps before a staircase run starts again at the spine. */
const RUN_STEPS = 6;

const PASSAGE_PATTERN = /^\s*([A-Za-z0-9][A-Za-z0-9 .]*?)\s+(\d+):(\d+)\s*$/;

/**
 * Read a "Book chapter:verse" reference.
 *
 * @param {string} verse - a record's `primary_verse`
 * @returns {{book: string, chapter: number, verse: number}|null} null when the
 *   value is not a book, chapter and one verse; such a node is its own group
 *   and never part of a run
 */
export function parsePassage(verse) {
  if (typeof verse !== "string") return null;
  const match = PASSAGE_PATTERN.exec(verse);
  if (!match) return null;
  const book = match[1] === "Psalms" ? "Psalm" : match[1];
  return { book, chapter: Number(match[2]), verse: Number(match[3]) };
}

/**
 * Compare two event ids without assuming their type.
 *
 * @param {*} a
 * @param {*} b
 * @returns {number}
 */
function compareIds(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Sort a book group by chapter, then verse, then event id. The API gives no
 * order inside a period, so every sort must be total.
 *
 * @param {{event: Object, chapter: number, verse: number}} a
 * @param {{event: Object, chapter: number, verse: number}} b
 * @returns {number}
 */
function compareEntries(a, b) {
  return (
    a.chapter - b.chapter ||
    a.verse - b.verse ||
    compareIds(a.event?.id, b.event?.id)
  );
}

/**
 * Sort groups by size, then book name, then first event id. A group with no
 * readable passage sorts after a named group of the same size. The size break
 * is what puts the largest book group above the spine in `cluster-placement.js`.
 *
 * @param {{book: string|null, events: Array}} a
 * @param {{book: string|null, events: Array}} b
 * @returns {number}
 */
function compareGroups(a, b) {
  const size = b.events.length - a.events.length;
  if (size !== 0) return size;
  if ((a.book === null) !== (b.book === null)) return a.book === null ? 1 : -1;
  if (a.book !== b.book) return a.book < b.book ? -1 : 1;
  return compareIds(a.events[0]?.id, b.events[0]?.id);
}

/**
 * Split a period's events into book groups, ordered by group size then book
 * name. An event with no readable passage forms a group of its own, so two
 * unreadable verses never share one. Each named group holds its events in
 * chapter, verse and id order, so the API's unordered rows place the same way
 * every time.
 *
 * @param {Array<{primary_verse?: string, id: number}>} events
 * @returns {Array<{book: string|null, events: Array}>}
 */
export function groupByBook(events) {
  if (!Array.isArray(events)) {
    console.warn("period-patterns: groupByBook expects a list of events", { events });
    return [];
  }

  const byBook = new Map();
  const unnamed = [];
  for (const event of events) {
    const passage = parsePassage(event?.primary_verse);
    if (!passage) {
      unnamed.push({ book: null, events: [event] });
      continue;
    }
    let group = byBook.get(passage.book);
    if (!group) {
      group = { book: passage.book, entries: [] };
      byBook.set(passage.book, group);
    }
    group.entries.push({ event, chapter: passage.chapter, verse: passage.verse });
  }

  const groups = [...byBook.values()].map(({ book, entries }) => ({
    book,
    events: entries.sort(compareEntries).map((entry) => entry.event),
  }));
  groups.push(...unnamed);
  groups.sort(compareGroups);
  return groups;
}

/**
 * Find the staircase runs in period order. A run is two or more consecutive
 * periods of one era with exactly one node each, and every node has the same
 * book. An empty period, a period with a second node, another book or another
 * era ends the current run.
 *
 * @param {Map<string, Array>} groupedEvents - Map from period to its events
 * @param {string[]} periodOrder - the canonical period list
 * @returns {Map<number, number>} event id -> step, where the step repeats every
 *   six nodes and step 0 sits on the spine; a node outside a run is absent
 */
export function findRuns(groupedEvents, periodOrder) {
  const steps = new Map();
  if (typeof groupedEvents?.get !== "function" || !Array.isArray(periodOrder)) {
    console.warn("period-patterns: findRuns needs a period map and a period list", {
      groupedEvents,
      periodOrder,
    });
    return steps;
  }

  let run = [];
  let runBook = null;
  let runEra;

  const endRun = () => {
    if (run.length >= 2) {
      run.forEach((event, index) => steps.set(event.id, index % RUN_STEPS));
    }
    run = [];
  };

  for (const period of periodOrder) {
    const events = groupedEvents.get(period) ?? [];
    if (events.length !== 1) {
      endRun();
      continue;
    }
    const event = events[0];
    const passage = parsePassage(event?.primary_verse);
    if (!passage) {
      endRun();
      continue;
    }
    if (run.length > 0 && runBook === passage.book && runEra === event.timeline_era) {
      run.push(event);
      continue;
    }
    endRun();
    run = [event];
    runBook = passage.book;
    runEra = event.timeline_era;
  }
  endRun();
  return steps;
}
