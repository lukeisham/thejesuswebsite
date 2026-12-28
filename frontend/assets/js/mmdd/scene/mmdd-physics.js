/**
 * Keeps record cards apart while each stays tied to its true point. It moves
 * only an offset on screen: the stored x, y, z of a record never changes.
 * mmdd-render-records.js steps it once a frame until it is at rest.
 *
 * Each step pulls every card part of the way home, then pushes overlapping
 * cards apart along the shorter side of the overlap. No random numbers, so the
 * same input always settles the same way.
 *
 * @module mmdd/scene/mmdd-physics
 */

/** Share of its offset that a card gives up to the spring in one step. */
const SPRING = 0.12;
/** Space kept between cards, pixels. */
const GAP = 8;
/** A card that moved less than this in a step is at rest, pixels. */
const REST = 0.2;
/** Steps allowed after a change, so a crowded view cannot run for ever. */
export const MAX_STEPS = 180;

function separate(a, b) {
  const dx = b.x + b.dx - (a.x + a.dx);
  const dy = b.y + b.dy - (a.y + a.dy);
  const overlapX = (a.width + b.width) / 2 + GAP - Math.abs(dx);
  const overlapY = (a.height + b.height) / 2 + GAP - Math.abs(dy);
  if (overlapX <= 0 || overlapY <= 0) return;
  // Cards at one spot have no direction, so the later one goes right or down.
  if (overlapY <= overlapX) {
    const push = (overlapY / 2) * (dy < 0 ? -1 : 1);
    a.dy -= push;
    b.dy += push;
  } else {
    const push = (overlapX / 2) * (dx < 0 ? -1 : 1);
    a.dx -= push;
    b.dx += push;
  }
}

/**
 * @returns {{setTargets: Function, step: Function, offset: Function, settle: Function}}
 */
export function createPhysics() {
  let bodies = new Map();
  let steps = 0;

  /**
   * Give the cards their true screen places. A card that stays keeps its offset.
   *
   * @param {{id: string, x: number, y: number, width: number, height: number}[]} targets
   * @returns {void}
   */
  function setTargets(targets) {
    bodies = new Map(
      [...targets]
        .sort((a, b) => String(a.id).localeCompare(String(b.id)))
        .map((t) => [t.id, { ...t, dx: bodies.get(t.id)?.dx ?? 0, dy: bodies.get(t.id)?.dy ?? 0 }]),
    );
    steps = 0;
  }

  /** @returns {boolean} True while another step would still move a card. */
  function step() {
    if (steps >= MAX_STEPS) return false;
    steps += 1;
    const all = [...bodies.values()];
    const before = all.map((body) => [body.dx, body.dy]);
    for (const body of all) {
      body.dx *= 1 - SPRING;
      body.dy *= 1 - SPRING;
    }
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) separate(all[i], all[j]);
    }
    return all.some((body, i) => Math.hypot(body.dx - before[i][0], body.dy - before[i][1]) > REST);
  }

  /** Run to rest at once, for reduced motion and print. */
  function settle() {
    while (step());
  }

  /**
   * @param {string} id
   * @returns {{dx: number, dy: number}}
   */
  function offset(id) {
    const body = bodies.get(id);
    return { dx: body?.dx ?? 0, dy: body?.dy ?? 0 };
  }

  return { setTargets, step, settle, offset };
}
