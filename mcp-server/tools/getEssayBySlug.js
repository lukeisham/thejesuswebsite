/**
 * MCP tool: getEssayBySlug
 *
 * Retrieves a single published contextual essay by its URL slug.
 */
export const name = 'getEssayBySlug';

export const description =
  'Read one published contextual essay in full. body is a version-1 structured document (a JSON object); body_plain is its plain-text form. Use it when you have the slug of an essay (result_type essays); to find a slug, call searchEvidence first. An unknown or unpublished slug returns an error result, \"Essay not found for slug ...\".';

export const inputSchema = {
  type: 'object',
  properties: {
    slug: {
      type: 'string',
      description: 'The URL slug of the essay (e.g. "messianic-expectations").',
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
    title: { type: ['string', 'null'] },
    author: { type: ['string', 'null'] },
    body: { type: ['object', 'string', 'null'] },
    body_plain: { type: ['string', 'null'] },
    mla_sources: { type: 'array' },
    identifiers: { type: 'array' },
  },
  required: ['slug'],
};

/**
 * Validate the slug, request the essays endpoint, and return the result.
 *
 * @param {object}   args       - Must contain a non-empty `slug` string.
 * @param {Function} apiRequest - Shared fetch helper (injected for testability).
 * @returns {Promise<object>} MCP tool result.
 */
export async function handler(args, apiRequest) {
  const slug = typeof args.slug === 'string' ? args.slug.trim() : '';
  if (!slug) {
    return {
      content: [{ type: 'text', text: 'Error: slug must be a non-empty string.' }],
      isError: true,
    };
  }

  const notFound = {
    content: [{ type: 'text', text: `Essay not found for slug "${slug}".` }],
    isError: true,
  };

  let data;
  try {
    data = await apiRequest(`/essays/${encodeURIComponent(slug)}`);
  } catch (error) {
    // server.js apiRequest throws for every non-2xx reply with the HTTP status
    // on error.status, so an unknown or unpublished record (404) arrives here,
    // never as data.error. Any other failure propagates to the server's error
    // response.
    if (error.status === 404) return notFound;
    throw error;
  }
  if (!data || data.error) return notFound;

  const record = statedBody(data);
  return {
    content: [{ type: 'text', text: JSON.stringify(record, null, 2) }],
    structuredContent: record,
  };
}

/**
 * Return the body as the document object it is, with its plain-text
 * shadow beside it. The public essay route names it `body`
 * (api/models/essay.model.js normalizeForPublic). An unparseable body stays
 * as stored rather than being presented as something else. Fields the API did
 * not send stay absent.
 */
function statedBody(data) {
  const out = { ...data };
  if (typeof out.body === 'string') {
    try {
      out.body = JSON.parse(out.body);
    } catch {
      // An unparseable body stays as stored.
    }
  }
  return out;
}
