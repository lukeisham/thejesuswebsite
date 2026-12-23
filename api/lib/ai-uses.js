// The AI-use keys a record can declare, stored in the ai_uses column as a
// comma-separated list. The routes check writes with isAiUses(). The same keys
// label the public bar (frontend/assets/js/utils/ai-declaration.js) and the
// editor tick boxes (admin/assets/js/admin-ai-uses.js).

const AI_USE_KEYS = ["search", "spelling", "brainstorming", "analysis", "generation"];

// A new essay or blog post starts with these. Evidence takes the same list from
// its column default in database/schema.sql, so change the two together.
const DEFAULT_AI_USES = "search,spelling,analysis,generation";

/**
 * @param {*} value - A request body's ai_uses field.
 * @returns {boolean} True for absent, null (no declaration), "" (no AI used)
 *   or a list of distinct keys.
 */
function isAiUses(value) {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string") return false;
  const keys = value.split(",");
  return new Set(keys).size === keys.length && keys.every((key) => AI_USE_KEYS.includes(key));
}

module.exports = { AI_USE_KEYS, DEFAULT_AI_USES, isAiUses };
