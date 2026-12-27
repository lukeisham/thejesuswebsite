/**
 * The data layer of the MMDD editor: every call that admin-mmdd-page.js, and
 * later the drawing and dragging modules, make to api/routes/mmdd.js. It draws
 * nothing. It reads the classic-script global `Admin`, so the page loads
 * admin.js first.
 *
 * @module admin-mmdd-data
 */

/** @returns {Promise<object[]>} Every subfield with its title, place and node count. */
export async function listSubfields() {
  return (await Admin.api.get("/mmdd/admin/subfields")).subfields;
}

/**
 * @param {string} key
 * @returns {Promise<{subfield: object, nodes: object[], links: object[], elsewhere: object[], unplaced: object[]}>}
 */
export function loadDiagram(key) {
  return Admin.api.get(`/mmdd/admin/diagram/${encodeURIComponent(key)}`);
}

/**
 * @param {{key: string, title: string, x: ?number, y: ?number, z: ?number}} subfield
 * @returns {Promise<object[]>} The subfields after the save.
 */
export async function saveSubfield({ key, title, x, y, z }) {
  return (await Admin.api.put(`/mmdd/subfields/${encodeURIComponent(key)}`, { title, x, y, z })).subfields;
}

/**
 * @param {string} key
 * @returns {Promise<null>}
 */
export function deleteSubfield(key) {
  return Admin.api.del(`/mmdd/subfields/${encodeURIComponent(key)}`);
}

/**
 * Place a record in a subfield, or move it there.
 *
 * @param {number} evidenceId
 * @param {{subfield: string, x: number, y: number, z: number}} position
 * @returns {Promise<object>} The stored position.
 */
export function placeNode(evidenceId, position) {
  return Admin.api.put(`/mmdd/nodes/${evidenceId}`, position);
}
