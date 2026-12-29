/**
 * MCP tool: getNewsArticleBySlug
 *
 * Retrieves a single published news article by its URL slug. Returns metadata
 * plus the source URL (the full article lives on the external news site).
 *
 * @param {string} slug - The URL slug of the news article (required, non-empty).
 */
export const name = 'getNewsArticleBySlug';

export const description =
  'Read the metadata and source URL of one published news article. The article text is on the publisher\'s site. Use it when you have the slug of a news article (result_type news); to find a slug, call searchEvidence first. An unknown or unpublished slug returns an error result, \"News article not found for slug ...\".';

export const inputSchema = {
  type: 'object',
  properties: {
    slug: {
      type: 'string',
      description: 'The URL slug of the news article (e.g. "new-discovery-qumran").',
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
    news_article_title: { type: ['string', 'null'] },
    news_article_url: { type: ['string', 'null'] },
    news_article_date: { type: ['string', 'null'] },
    news_article_publisher: { type: ['string', 'null'] },
  },
  required: ['slug'],
};

/**
 * Validate the slug, request the news-articles endpoint, and return the result.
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
    content: [{ type: 'text', text: `News article not found for slug "${slug}".` }],
    isError: true,
  };

  let data;
  try {
    data = await apiRequest(`/news-articles/${encodeURIComponent(slug)}`);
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
