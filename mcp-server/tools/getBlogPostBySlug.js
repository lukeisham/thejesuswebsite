/**
 * MCP tool: getBlogPostBySlug
 *
 * Retrieves a single published blog post by its URL slug.
 */
export const name = 'getBlogPostBySlug';

export const description =
  'Read one published blog post in full, with its metadata. blog_content is a version-1 structured document (a JSON object); blog_content_plain is its plain-text form. Use it when you have the slug of a blog post (result_type blog); to find a slug, call searchEvidence first. An unknown or unpublished slug returns an error result, \"Blog post not found for slug ...\".';

export const inputSchema = {
  type: 'object',
  properties: {
    slug: {
      type: 'string',
      description: 'The URL slug of the blog post (e.g. "historical-jesus-debate-update").',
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
    blog_title: { type: ['string', 'null'] },
    blog_content: { type: ['object', 'string', 'null'] },
    blog_content_plain: { type: ['string', 'null'] },
  },
  required: ['slug'],
};

/**
 * Validate the slug, request the blog-posts endpoint, and return the result.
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
    content: [{ type: 'text', text: `Blog post not found for slug "${slug}".` }],
    isError: true,
  };

  let data;
  try {
    data = await apiRequest(`/blog-posts/${encodeURIComponent(slug)}`);
  } catch (error) {
    // server.js apiRequest throws for every non-2xx reply with the HTTP status
    // on error.status, so an unknown or draft slug (404) arrives here, never as
    // data.error. Any other failure propagates to the server's error response.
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
 * shadow beside it. An unparseable body stays as stored rather than
 * being presented as something else. Fields the API did not send
 * stay absent.
 */
function statedBody(data) {
  const out = { ...data };
  if (typeof out.blog_content === 'string') {
    try {
      out.blog_content = JSON.parse(out.blog_content);
    } catch {
      // An unparseable body stays as stored.
    }
  }
  return out;
}
