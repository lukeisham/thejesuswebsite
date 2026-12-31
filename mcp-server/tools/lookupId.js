/**
 * MCP tool: lookupId
 *
 * Finds what one public ID stands for. server.js registers it and supplies
 * apiRequest; GET /id-index/lookup in api/routes/id-index.js answers it.
 */
export const name = 'lookupId';

export const description =
  'Look up one ID and get the published records of the site that cite it: a Pleiades, Wikidata, VIAF, DOI, ISBN, inscription (EDH, EDCS, PHI, CIL), papyrus, coin or manuscript number, among others. Give the whole number as it is written, without the name of its register. The same number can exist in two registers, so read `label` on each match. An unknown ID returns an empty `matches` list, not an error.';

export const inputSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'The whole ID, for example a Pleiades or Wikidata number. Letter case is ignored.', maxLength: 200 },
  },
  required: ['id'],
};

// Stable fields only, extra fields allowed: an MCP client rejects a result that
// breaks this schema, so declare a field only if the route always sends this type.
export const outputSchema = {
  type: 'object',
  properties: {
    matches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'string' },
          names: { type: 'array', items: { type: 'string' } },
          registry_url: { type: ['string', 'null'] },
          records: {
            type: 'array',
            items: {
              type: 'object',
              properties: { type: { type: 'string' }, title: { type: ['string', 'null'] }, url: { type: 'string' } },
              required: ['type', 'url'],
            },
          },
        },
        required: ['label', 'value', 'records'],
      },
    },
  },
  required: ['matches'],
};

/**
 * @param {object}   args       - Must contain a non-empty `id` string.
 * @param {Function} apiRequest - Shared fetch helper (injected for testability).
 * @returns {Promise<object>} MCP tool result.
 */
export async function handler(args, apiRequest) {
  const id = typeof args.id === 'string' ? args.id.trim() : '';
  if (!id) {
    return { content: [{ type: 'text', text: 'Error: id must be a non-empty string.' }], isError: true };
  }

  const found = await apiRequest(`/id-index/lookup?${new URLSearchParams({ id })}`);
  return {
    content: [{ type: 'text', text: JSON.stringify(found, null, 2) }],
    structuredContent: found,
  };
}
