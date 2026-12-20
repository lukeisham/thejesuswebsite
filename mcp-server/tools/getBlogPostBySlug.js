/**
 * MCP tool: getBlogPostBySlug
 *
 * Retrieves a single published blog post by its URL slug.
 */
export const name = 'getBlogPostBySlug';

export const description =
  'Look up a published blog post by its URL slug. Returns the full post with its metadata. The body is stated in blog_content_format: a version-1 structured document (blog_content as a JSON object) or, during transition, markdown; blog_content_plain is its plain-text form.';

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

  return {
    content: [{ type: 'text', text: JSON.stringify(statedBody(data), null, 2) }],
  };
}

/**
 * State the body form instead of presenting stored text bare: the format
 * marker and plain-text shadow travel with the body, and a document body
 * is returned as the parsed document object, never as markdown-looking
 * syntax. A markdown body during transition is labelled markdown by its
 * format marker. Fields the API did not send stay absent; no format is
 * guessed from content.
 */
function statedBody(data) {
  const out = { ...data };
  if (out.blog_content_format === 'document' && typeof out.blog_content === 'string') {
    try {
      out.blog_content = JSON.parse(out.blog_content);
    } catch {
      // An unparseable document stays as stored, labelled by its marker,
      // rather than being presented as another format.
    }
  }
  return out;
}
