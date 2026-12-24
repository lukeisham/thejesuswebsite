/**
 * MCP tool: getCollections
 *
 * Lists every published collection: the hand-written pages first, then those
 * made in the admin. server.js registers it and supplies apiRequest;
 * api/routes/collections.js answers it.
 */
export const name = 'getCollections';

export const description =
  'List the collections of the site: sets of evidence about Jesus gathered around one question. Returns the title, page URL and short description of each. Where one public API request returns the records behind a page, records_api holds its address.';

export const inputSchema = {
  type: 'object',
  properties: {},
};

const SITE = 'https://thejesuswebsite.org';

// The API does not list hand-written pages, so they are stated here. They must
// name the same pages as the /collections/*.html entries of
// api/scripts/generate-sitemap.js, and the descriptions follow the cards of
// frontend/collections/index.html. The list_key of each records_api is the one
// that frontend/assets/js/ot-prophecies.js and named-in-gospels.js request.
const HAND_WRITTEN = [
  {
    title: 'Old Testament prophecies fulfilled by Jesus',
    url: 'https://thejesuswebsite.org/collections/old-testament-prophecies.html',
    description: 'Old Testament verses that the New Testament quotes and applies to Jesus.',
    records_api: 'https://thejesuswebsite.org/api/resources?list_key=ot-predictions&page=1&limit=100',
    records_note: 'The page shows each item that is not a subheading. Read totalPages for more.',
  },
  {
    title: 'Everyone named in the Gospels',
    url: 'https://thejesuswebsite.org/collections/named-in-the-gospels.html',
    description: 'The contemporaries of Jesus whom the four Gospels mention by name.',
    records_api: 'https://thejesuswebsite.org/api/resources?list_key=people&page=1&limit=100',
    records_note: 'This is the whole People list. The page shows only the contemporaries named in a Gospel. Read totalPages for more.',
  },
  {
    title: 'Rembrandt: paintings, etchings and drawings',
    url: 'https://thejesuswebsite.org/collections/rembrandt.html',
    description: 'The 17 works by Rembrandt and his workshop that this site uses.',
  },
];

/**
 * Join the hand-written collections with those published in the admin.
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
    description: collection.description_plain,
  }));

  return {
    content: [{ type: 'text', text: JSON.stringify({ collections: [...HAND_WRITTEN, ...published] }, null, 2) }],
  };
}
