/**
 * MCP tool: getMapData
 *
 * Returns a single map and its associated pins by the map's unique key.
 *
 * @param {string} mapKey - The unique map key (required, non-empty).
 */
export const name = 'getMapData';

export const description =
  'Read one map and its pins. Use it for where something happened. The keys are \"roman-empire\", \"levant\", \"judea\", \"galilee\" and \"jerusalem\". Returns the map metadata and one pin for each published record shown on the map (a person, place, object, event, miracle, or saying, sermon or discourse), with its category, latitude and longitude. An unknown key returns an error result, \"Map not found for key ...\".';

export const inputSchema = {
  type: 'object',
  properties: {
    mapKey: {
      type: 'string',
      description: 'The unique map key (e.g. "roman-empire", "galilee", "jerusalem").',
      maxLength: 200,
    },
  },
  required: ['mapKey'],
};

// Stable fields only, extra fields allowed: an MCP client rejects a result that
// breaks this schema, so declare a field only if the route always sends this type.
export const outputSchema = {
  type: 'object',
  properties: {
    map_key: { type: 'string' },
    map_name: { type: 'string' },
    pins: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          evidence_slug: { type: ['string', 'null'] },
          evidence_title: { type: ['string', 'null'] },
          gospel_category: { type: ['string', 'null'] },
          lat: { type: ['number', 'null'] },
          lng: { type: ['number', 'null'] },
        },
      },
    },
  },
  required: ['map_key', 'pins'],
};

/**
 * Validate the map key, request the maps endpoint, and return the result.
 *
 * @param {object}   args       - Must contain a non-empty `mapKey` string.
 * @param {Function} apiRequest - Shared fetch helper (injected for testability).
 * @returns {Promise<object>} MCP tool result.
 */
export async function handler(args, apiRequest) {
  const mapKey = (args.mapKey || '').trim();
  if (!mapKey) {
    return {
      content: [{ type: 'text', text: 'Error: mapKey must be a non-empty string.' }],
      isError: true,
    };
  }

  const notFound = {
    content: [{ type: 'text', text: `Map not found for key "${mapKey}".` }],
    isError: true,
  };

  let data;
  try {
    data = await apiRequest(`/maps/${encodeURIComponent(mapKey)}`);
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
