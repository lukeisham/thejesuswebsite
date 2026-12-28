/**
 * Stitches the diagrams into one space. It keeps only the diagrams near the
 * camera, so the number of records on the page stays small however many
 * diagrams there are, and the visitor sees no seam.
 *
 * The loader is given, so that the public page reads the published feed
 * (mmdd/viewer/mmdd-data.js) and the MMDD Editor reads drafts.
 *
 * @module mmdd/scene/mmdd-world
 */

import { TILE } from "./mmdd-projection.js";

/** The most diagrams on the page at once. */
export const MAX_DIAGRAMS = 5;

const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const centre = (s) => ({ x: s.x + TILE / 2, y: s.y + TILE / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * @param {{list: () => Promise<object[]>, load: (key: string) => Promise<object>}} loader
 * @returns {object} See the methods below.
 */
export function createWorld(loader) {
  /** Subfield key to `{key, title, x, y, z}`. */
  let subfields = new Map();
  /** Subfield key to its loaded diagram. */
  const loaded = new Map();

  const nodePlace = (node) => {
    const origin = subfields.get(node.subfield);
    return origin ? add(origin, node) : null;
  };

  async function init() {
    subfields = new Map((await loader.list()).map((s) => [s.key, s]));
  }

  async function ensure(key) {
    if (!subfields.has(key)) return null;
    if (!loaded.has(key)) loaded.set(key, await loader.load(key));
    return loaded.get(key);
  }

  /**
   * Load the diagrams nearest a point and drop the far ones. A diagram that
   * fails to load stops this call, and the next move tries it again.
   *
   * @param {{x: number, y: number}} point - World units.
   * @returns {Promise<boolean>} True when the set of diagrams changed.
   */
  async function focus(point) {
    const near = [...subfields.values()]
      .sort((a, b) => distance(centre(a), point) - distance(centre(b), point))
      .slice(0, MAX_DIAGRAMS)
      .map((s) => s.key);
    let changed = false;
    for (const key of near) {
      if (loaded.has(key)) continue;
      await ensure(key);
      changed = true;
    }
    for (const key of [...loaded.keys()]) {
      if (near.includes(key)) continue;
      loaded.delete(key);
      changed = true;
    }
    return changed;
  }

  /** @returns {object[]} One card for each position in the loaded diagrams. */
  function records() {
    return [...loaded.values()].flatMap((diagram) =>
      diagram.nodes.map((node) => ({
        key: `${node.evidence_id}@${node.subfield}`,
        id: node.evidence_id,
        subfield: node.subfield,
        title: node.title,
        slug: node.slug,
        verse: node.primary_verse,
        local: { x: node.x, y: node.y, z: node.z },
        point: nodePlace(node),
      })),
    );
  }

  /** @returns {object[]} The links of the loaded diagrams. */
  const links = () => [...loaded.values()].flatMap((diagram) => diagram.links);

  /**
   * The place of a record: in the preferred diagram, else the nearest one to it.
   * A linked record outside the loaded diagrams is found in `elsewhere`, so the
   * line still has its end.
   *
   * @param {number} id
   * @param {?string} preferred - A subfield key.
   * @returns {?object} A record as records() gives it, or null.
   */
  function locate(id, preferred = null) {
    const found = [
      ...records().filter((r) => r.id === id),
      ...[...loaded.values()]
        .flatMap((diagram) => diagram.elsewhere ?? [])
        .filter((node) => node.evidence_id === id)
        .map((node) => ({
          key: `${id}@${node.subfield}`,
          id,
          subfield: node.subfield,
          title: node.title,
          slug: node.slug,
          verse: node.primary_verse,
          point: nodePlace(node),
        })),
    ].filter((r) => r.point);
    const home = subfields.get(preferred);
    if (!home) return found[0] ?? null;
    return (
      found.find((r) => r.subfield === preferred) ??
      found.sort((a, b) => distance(a.point, centre(home)) - distance(b.point, centre(home)))[0] ??
      null
    );
  }

  /** @returns {{minX: number, minY: number, maxX: number, maxY: number}} Every tile. */
  function bounds() {
    const all = [...subfields.values()];
    if (all.length === 0) return { minX: 0, minY: 0, maxX: TILE, maxY: TILE };
    return {
      minX: Math.min(...all.map((s) => s.x)),
      minY: Math.min(...all.map((s) => s.y)),
      maxX: Math.max(...all.map((s) => s.x + TILE)),
      maxY: Math.max(...all.map((s) => s.y + TILE)),
    };
  }

  return {
    init,
    ensure,
    focus,
    records,
    links,
    locate,
    bounds,
    subfields: () => [...subfields.values()],
    loaded: () => new Map(loaded),
    /** Drop every loaded diagram, so the next focus reads fresh data. */
    reset: () => loaded.clear(),
  };
}
