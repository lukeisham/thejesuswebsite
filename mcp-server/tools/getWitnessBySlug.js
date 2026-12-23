/**
 * MCP tool: getWitnessBySlug
 *
 * Retrieves a single published witness document by its URL slug. server.js
 * registers it and supplies apiRequest; api/routes/witnesses.js answers it.
 */
export const name = 'getWitnessBySlug';

export const description =
  'Look up a published witness document (an internal or external witness to Jesus) by its URL slug. Returns its code, type, dates, author, reference, sources and identifiers. The text is a version-1 structured document (description as a JSON object); description_plain is its plain-text form.';

export const inputSchema = {
  type: 'object',
  properties: {
    slug: {
      type: 'string',
      description: 'The URL slug of the witness, as searchEvidence returns it.',
      maxLength: 200,
    },
  },
  required: ['slug'],
};

/**
 * Validate the slug, request the witnesses endpoint, and return the result.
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
    data = await apiRequest(`/witnesses/${encodeURIComponent(slug)}`);
  } catch (error) {
    // server.js apiRequest throws with the HTTP status, so an unknown or draft
    // slug arrives here as 404.
    if (error.status !== 404) throw error;
  }
  if (!data || data.error) {
    return {
      content: [{ type: 'text', text: `Witness not found for slug "${slug}".` }],
      isError: true,
    };
  }

  return {
    content: [{ type: 'text', text: JSON.stringify(statedBody(data), null, 2) }],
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
