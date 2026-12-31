// Adds the credit and license terms to a tool result. server.js calls it on each
// result, so a tool file never handles the terms itself.

const SITE = "https://thejesuswebsite.org";

// The same text as REUSE_TERMS in api/middleware/reuse-terms.js, which this
// separate package cannot import (setup/ARCHITECTURE/mcp-server.md, row 12).
const REUSE_TERMS = {
  license: "CC BY-NC 4.0",
  license_url: "https://creativecommons.org/licenses/by-nc/4.0/",
  not_covered: "ESV Bible text, and pictures, map data and quotations credited to other sources",
  terms_url: "https://thejesuswebsite.org/llms.txt",
};

const SITE_REUSE = { credit: `The Jesus Website, ${SITE}`, page_url: SITE, ...REUSE_TERMS };

/**
 * The result with its reuse terms. A record from the API already holds its own
 * `reuse`, with the address of its page, and stays as it is. The terms are also
 * a text block, because some clients show the model only the text.
 *
 * @param {object} result - An MCP tool result.
 * @returns {object}
 */
export function withReuseTerms(result) {
  if (result.isError || !result.structuredContent || result.structuredContent.reuse) return result;
  return {
    ...result,
    content: [...result.content, { type: "text", text: JSON.stringify({ reuse: SITE_REUSE }, null, 2) }],
    structuredContent: { ...result.structuredContent, reuse: SITE_REUSE },
  };
}
