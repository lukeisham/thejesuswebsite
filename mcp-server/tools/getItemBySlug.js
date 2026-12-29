/**
 * MCP tool: getItemBySlug
 *
 * Retrieves a single published evidence record by its URL slug, including all
 * related data (pictures, sources, identifiers, internal links).
 *
 * @param {string} slug - The URL slug of the evidence item (required, non-empty).
 */
export const name = 'getItemBySlug';

export const description =
  'Read one published evidence record: an event, person, saying or other item about Jesus, with its description, pictures, sources, identifiers and links. Use it when you have the slug of an evidence record (result_type evidence); to find a slug, call searchEvidence first. An unknown or unpublished slug returns an error result, \"Evidence not found for slug ...\".';

export const inputSchema = {
  type: 'object',
  properties: {
    slug: {
      type: 'string',
      description: 'The URL slug of the evidence item (e.g. "baptism-of-jesus").',
      maxLength: 200,
    },
  },
  required: ['slug'],
};

// Stable fields only, extra fields allowed: an MCP client rejects a result that
// breaks this schema, so declare a field only if the route always sends this type.
export const outputSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    slug: { type: 'string' },
    title: { type: 'string' },
    primary_verse: { type: ['string', 'null'] },
    timeline_era: { type: ['string', 'null'] },
    description_plain: { type: ['string', 'null'] },
    mla_sources: { type: 'array' },
    identifiers: { type: 'array' },
  },
  required: ['slug'],
};

/**
 * Validate the slug, request the evidence endpoint, and return the result.
 *
 * @param {object}   args       - Must contain a non-empty `slug` string.
 * @param {Function} apiRequest - Shared fetch helper (injected for testability).
 * @returns {Promise<object>} MCP tool result.
 */
export async function handler(args, apiRequest) {
  const slug = (args.slug || '').trim();
  if (!slug) {
    return {
      content: [{ type: 'text', text: 'Error: slug must be a non-empty string.' }],
      isError: true,
    };
  }

  const notFound = {
    content: [{ type: 'text', text: `Evidence not found for slug "${slug}".` }],
    isError: true,
  };

  let data;
  try {
    data = await apiRequest(`/evidence/${encodeURIComponent(slug)}`);
  } catch (error) {
    // server.js apiRequest throws for every non-2xx reply with the HTTP status
    // on error.status, so an unknown or unpublished record (404) arrives here,
    // never as data.error. Any other failure propagates to the server's error
    // response.
    if (error.status === 404) return notFound;
    throw error;
  }
  if (!data || data.error) return notFound;

  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data };
}
