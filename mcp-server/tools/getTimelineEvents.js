/**
 * MCP tool: getTimelineEvents
 *
 * Returns timeline events from the published evidence, arranged in narrative
 * order. Optionally filters by era.
 *
 * @param {string} [era] - Optional era filter (one of "PreIncarnation", "OldTestament", "EarlyLife", "Life", "GalileeMinistry", "JudeanMinistry", "PassionWeek", "Post-Passion").
 */
export const name = "getTimelineEvents";

export const description =
  'List the published evidence events in narrative order. Use it for sequence or for one era of the life of Jesus; to find a topic, call searchEvidence. Optionally filter by era: \"PreIncarnation\", \"OldTestament\", \"EarlyLife\", \"Life\", \"GalileeMinistry\", \"JudeanMinistry\", \"PassionWeek\", or \"Post-Passion\". An era with no events gives an empty list; any other value returns an error result. Without an era the result is large.';

export const inputSchema = {
  type: "object",
  properties: {
    era: {
      type: "string",
      description:
        'Optional era to filter by. One of "PreIncarnation", "OldTestament", "EarlyLife", "Life", "GalileeMinistry", "JudeanMinistry", "PassionWeek", or "Post-Passion".',
      maxLength: 50,
    },
  },
};

// Stable fields only, extra fields allowed: an MCP client rejects a result that
// breaks this schema, so declare a field only if the route always sends this type.
export const outputSchema = {
  type: "object",
  properties: {
    events: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slug: { type: "string" },
          title: { type: "string" },
          timeline_era: { type: ["string", "null"] },
          primary_verse: { type: ["string", "null"] },
        },
        required: ["slug", "title"],
      },
    },
  },
  required: ["events"],
};

/**
 * Validate optional era, build the query string, and fetch timeline data.
 *
 * @param {object}   args       - May contain an optional `era` string.
 * @param {Function} apiRequest - Shared fetch helper (injected for testability).
 * @returns {Promise<object>} MCP tool result.
 */
export async function handler(args, apiRequest) {
  const era = (args.era || "").trim();
  const validEras = new Set([
    "PreIncarnation",
    "OldTestament",
    "EarlyLife",
    "Life",
    "GalileeMinistry",
    "JudeanMinistry",
    "PassionWeek",
    "Post-Passion",
  ]);

  if (era && !validEras.has(era)) {
    return {
      content: [
        {
          type: "text",
          text: `Error: era must be one of "PreIncarnation", "OldTestament", "EarlyLife", "Life", "GalileeMinistry", "JudeanMinistry", "PassionWeek", or "Post-Passion". Got "${era}".`,
        },
      ],
      isError: true,
    };
  }

  const path = era
    ? `/timeline?timeline_era=${encodeURIComponent(era)}`
    : "/timeline";

  const data = await apiRequest(path);
  // structuredContent must be an object, so the array is wrapped there only.
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: { events: data } };
}
