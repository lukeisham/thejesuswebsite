/**
 * MCP tool: getCollections
 *
 * Lists every published collection. server.js registers it and supplies apiRequest;
 * api/routes/collections.js answers it.
 */
export const name = 'getCollections';

export const description =
  'List the collections of the site: sets of evidence about Jesus gathered around one question. Use it when a user asks for a themed set; to find one record, call searchEvidence. Returns the title, page URL and short description of each, and records_api, the address of its items.';

export const inputSchema = {
  type: 'object',
  properties: {},
};

// Stable fields only, extra fields allowed: an MCP client rejects a result that
// breaks this schema, so declare a field only if the route always sends this type.
export const outputSchema = {
  type: 'object',
  properties: {
    collections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: ['string', 'null'] },
          url: { type: 'string' },
          description: { type: ['string', 'null'] },
          records_api: { type: 'string' },
        },
        required: ['url'],
      },
    },
  },
  required: ['collections'],
};

const SITE = 'https://thejesuswebsite.org';

/**
 * List the published collections.
 *
 * @param {object}   args       - Not used: the tool takes no argument.
 * @param {Function} apiRequest - Shared fetch helper (injected for testability).
 * @returns {Promise<object>} MCP tool result.
 */
export async function handler(args, apiRequest) {
  // An API failure is not caught: server.js turns it into the MCP error result,
  // and a partial list would read as the whole list.
  const { items } = await apiRequest('/collections?page=1&limit=100');
  const published = items.map((collection) => ({
    title: collection.title,
    url: `${SITE}/collections/${encodeURIComponent(collection.slug)}`,
    description: collection.summary || collection.description_plain,
    records_api: `${SITE}/api/collections/${encodeURIComponent(collection.slug)}`,
  }));

  const listing = { collections: published };
  return {
    content: [{ type: 'text', text: JSON.stringify(listing, null, 2) }],
    structuredContent: listing,
  };
}
