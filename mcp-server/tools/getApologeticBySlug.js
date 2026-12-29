/**
 * MCP tool: getApologeticBySlug
 *
 * Retrieves a single published apologetic record by its URL slug. server.js
 * registers it and supplies apiRequest; api/routes/apologetics.js answers it.
 */
export const name = 'getApologeticBySlug';

export const description =
  'Read one published apologetic work (a defence of the Christian account of Jesus): its author, ISBN, dates, reference, sources and identifiers. description is a version-1 structured document (a JSON object); description_plain is its plain-text form. Use it when you have the slug of an apologetic work (result_type apologetics); to find a slug, call searchEvidence first. An unknown or unpublished slug returns an error result, \"Apologetic record not found for slug ...\".';

export const inputSchema = {
  type: 'object',
  properties: {
    slug: {
      type: 'string',
      description: 'The URL slug of the apologetic record, as searchEvidence returns it.',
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
    author: { type: ['string', 'null'] },
    date_label: { type: ['string', 'null'] },
    description: { type: ['object', 'string', 'null'] },
    description_plain: { type: ['string', 'null'] },
  },
  required: ['slug'],
};

/**
 * Validate the slug, request the apologetics endpoint, and return the result.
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

  let data;
  try {
    data = await apiRequest(`/apologetics/${encodeURIComponent(slug)}`);
  } catch (error) {
    // server.js apiRequest throws with the HTTP status, so an unknown or draft
    // slug arrives here as 404.
    if (error.status !== 404) throw error;
  }
  if (!data || data.error) {
    return {
      content: [{ type: 'text', text: `Apologetic record not found for slug "${slug}".` }],
      isError: true,
    };
  }

  const record = statedBody(data);
  return {
    content: [{ type: 'text', text: JSON.stringify(record, null, 2) }],
    structuredContent: record,
  };
}

// The description is returned as the document object it is. An unparseable one
// stays as stored.
function statedBody(data) {
  if (typeof data.description !== 'string') return data;
  try {
    return { ...data, description: JSON.parse(data.description) };
  } catch {
    return data;
  }
}
