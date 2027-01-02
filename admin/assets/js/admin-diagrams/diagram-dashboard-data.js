/**
 * The data layer of the diagram dashboard: every request that
 * diagram-dashboard-page.js and
 * diagram-dashboard-preview.js make. It reads the
 * classic-script globals `Admin` and `AdminHttp`, so the page loads them first.
 *
 * @module admin-diagrams/diagram-dashboard-data
 */

const partUrl = (slug, key) => `/diagrams/${encodeURIComponent(slug)}/parts/${encodeURIComponent(key)}`;

/** @returns {Promise<Array<{slug: string, title: string}>>} */
export function listDiagrams() {
  return Admin.api.get("/diagrams/admin");
}

/**
 * @param {string} slug
 * @returns {Promise<{slug: string, title: string, parts: object[], records: object[]}>}
 */
export function loadDiagram(slug) {
  return Admin.api.get(`/diagrams/admin/${encodeURIComponent(slug)}`);
}

/** @returns {Promise<object[]>} Every evidence record, drafts included. */
export function listRecords() {
  return Admin.api.get("/evidence/admin");
}

/**
 * @param {string} slug
 * @param {string} key
 * @param {object} part - The body that api/routes/diagrams.js reads.
 * @returns {Promise<object>} The diagram after the save.
 */
export function savePart(slug, key, part) {
  return Admin.api.put(partUrl(slug, key), part);
}

/**
 * @param {string} slug
 * @param {string} key
 * @returns {Promise<object>} The diagram after the change is forgotten.
 */
export function resetPart(slug, key) {
  return Admin.api.del(partUrl(slug, key));
}

/**
 * @param {string} slug
 * @param {string[]} steps - Element keys, in the order a reader sees them.
 * @returns {Promise<object>} The diagram after the save.
 */
export function saveSequence(slug, steps) {
  return Admin.api.put(`/diagrams/${encodeURIComponent(slug)}/sequence`, { steps });
}

/**
 * @param {string} slug
 * @param {string} key - The `data-text` of the line.
 * @param {string} body - Its words, or '' for the page's own.
 * @returns {Promise<object>} The diagram after the save.
 */
export function saveText(slug, key, body) {
  return Admin.api.put(`/diagrams/${encodeURIComponent(slug)}/texts/${encodeURIComponent(key)}`, { body });
}

/**
 * The public page itself, for the preview frame. The page in frontend/diagrams/
 * is named by the slug without its "-diagram" end.
 *
 * @param {string} slug
 * @returns {Promise<string>} Its HTML.
 */
export async function loadPage(slug) {
  const response = await AdminHttp.request(`/diagrams/${encodeURIComponent(slug.replace(/-diagram$/, ""))}.html`);
  if (!response.ok) throw new Error(`The page answered ${response.status}`);
  return response.text();
}
