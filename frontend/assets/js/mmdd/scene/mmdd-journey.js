/**
 * Where the visitor is along the links, and how they got there. It holds no DOM.
 * mmdd-stage.js drives it, and mmdd-controls.js shows its choices.
 *
 * A link runs from parent (source) to child (target). Forward follows a link.
 * Back retraces the visitor's own steps; with no steps taken, the parents are
 * offered instead. Links may loop, so a step is never refused for being seen.
 *
 * @module mmdd/scene/mmdd-journey
 */

/**
 * @returns {object} See the methods below.
 */
export function createJourney() {
  /** `source>target` to the link. */
  const links = new Map();
  let history = [];
  let current = null;

  const all = () => [...links.values()];
  const seen = (id) => history.includes(id);

  return {
    /**
     * Each diagram carries the links that touch it, so links arrive in parts.
     *
     * @param {{source_id: number, target_id: number, relationship_type: string}[]} more
     */
    addLinks(more) {
      for (const link of more) links.set(`${link.source_id}>${link.target_id}`, link);
    },
    /** @param {number} id - Open on a record, with no history. */
    start(id) {
      history = [];
      current = id;
    },
    /** @param {number} id - Step to a record. */
    go(id) {
      if (id === current) return;
      if (current !== null) history.push(current);
      current = id;
    },
    /** @returns {?number} The record stepped back to, or null at the start. */
    back() {
      if (history.length === 0) return null;
      current = history.pop();
      return current;
    },
    /** @returns {?number} */
    current: () => current,
    /** @returns {boolean} */
    canGoBack: () => history.length > 0,
    /** @returns {Set<number>} */
    visited: () => new Set(history),
    /** @returns {number[]} The records walked, oldest first, ending at the current one. */
    walked: () => (current === null ? [] : [...history, current]),
    /** @returns {{id: number, type: string, seen: boolean}[]} The children of the current record. */
    choices: () =>
      all()
        .filter((link) => link.source_id === current)
        .map((link) => ({ id: link.target_id, type: link.relationship_type, seen: seen(link.target_id) })),
    /** @returns {{id: number, type: string, seen: boolean}[]} The parents of the current record. */
    parents: () =>
      all()
        .filter((link) => link.target_id === current)
        .map((link) => ({ id: link.source_id, type: link.relationship_type, seen: seen(link.source_id) })),
    /**
     * The link between two records in either direction.
     *
     * @param {number} a
     * @param {number} b
     * @returns {?{source_id: number, target_id: number, relationship_type: string}}
     */
    linkBetween: (a, b) => links.get(`${a}>${b}`) ?? links.get(`${b}>${a}`) ?? null,
  };
}
