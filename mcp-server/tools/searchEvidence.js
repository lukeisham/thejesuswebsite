/**
 * MCP tool: searchEvidence
 *
 * Searches the published evidence corpus via the public FTS endpoint.
 * Returns ranked matches across all searchable entity types (evidence, essays, etc.).
 *
 * @param {string} query - The search term (required, non-empty).
 * @param {string} [type]  - Optional entity type filter (e.g. "evidence").
 * @param {number} [limit] - Max results to return (1–100, default 25).
 */
export const name = 'searchEvidence';

export const description =
  'Full-text search of the published site. Use it first, to find records and their slugs. Returns ranked matches; no match gives an empty list. Read a match with the tool for its result_type: evidence getItemBySlug, essays getEssayBySlug, blog getBlogPostBySlug, news getNewsArticleBySlug, witnesses getWitnessBySlug, apologetics getApologeticBySlug, world-events getWorldEventBySlug. Other types have no get tool.';

export const inputSchema = {
  type: 'object',
  properties: {
    query: {
      type: 'string',
      description: 'The search term — at least one non-whitespace character.',
      maxLength: 200,
    },
    type: {
      type: 'string',
      description: 'Optional entity type to narrow results (e.g. "evidence", "witnesses" or "world-events").',
      maxLength: 50,
    },
    limit: {
      type: 'number',
      description: 'Maximum number of results to return (1–100, default 25).',
    },
  },
  required: ['query'],
};

// Stable fields only, extra fields allowed: an MCP client rejects a result that
// breaks this schema, so declare a field only if the route always sends this type.
export const outputSchema = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slug: { type: ['string', 'null'] },
          title: { type: ['string', 'null'] },
          result_type: { type: 'string' },
          snippet: { type: ['string', 'null'] },
        },
        required: ['result_type'],
      },
    },
  },
  required: ['results'],
};

/**
 * Build and validate the request, then call the shared fetch helper.
 *
 * @param {object}   args      - Validated tool arguments.
 * @param {Function} apiRequest - Shared fetch helper (injected for testability).
 * @returns {Promise<object>} MCP tool result with content array.
 */
export async function handler(args, apiRequest) {
  const query = (args.query || '').trim();
  if (!query) {
    return {
      content: [{ type: 'text', text: 'Error: query must be a non-empty string.' }],
      isError: true,
    };
  }

  const params = new URLSearchParams();
  params.set('q', query);

  if (args.type) {
    params.set('type', args.type);
  }

  if (args.limit != null) {
    const resolved = Math.max(1, Math.min(Number(args.limit), 100));
    params.set('limit', String(resolved));
  }

  const data = await apiRequest(`/search?${params.toString()}`);
  // structuredContent must be an object, so the array is wrapped there only.
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: { results: data } };
}
