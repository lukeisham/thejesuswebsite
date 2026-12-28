/**
 * The public loader that mmdd/scene/mmdd-world.js reads diagrams through. It
 * turns an ApiResult into a value or a thrown error.
 *
 * @module mmdd/viewer/mmdd-data
 */

import { getMmddSubfields, getMmddDiagram, getMmddRecord } from "../../api.js";

/** The code of a 404 from api/lib/error-codes.js: here, "switched off" or "not found". */
export const NOT_FOUND = "E-PERSIST-004";

function unwrap({ data, error }) {
  if (!error) return data;
  const failure = new Error(error.message ?? error);
  failure.code = error.code;
  throw failure;
}

/**
 * @returns {{list: () => Promise<object[]>, load: (key: string) => Promise<object>, positionsOf: (slug: string) => Promise<object[]>}}
 */
export function createPublicLoader() {
  return {
    list: async () => unwrap(await getMmddSubfields()).subfields,
    load: async (key) => unwrap(await getMmddDiagram(key)),
    positionsOf: async (slug) => unwrap(await getMmddRecord(slug)).positions,
  };
}
