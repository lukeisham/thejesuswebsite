// The AI-use keys. Records and pictures store them in ai_uses as a
// comma-separated list, ai_parts holds them per fixed page part, and body
// documents hold them in `ai` marks (lib/rich-text-document.js, lib/ai-marks.js).
// The same keys are repeated in frontend/assets/js/utils/ai-highlight.js and
// admin/assets/js/admin-ai-uses.js; api/tests/guide-ai-highlight.test.js
// fails when they differ.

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

// The record parts outside the body that can carry a mark.
const AI_PART_KEYS = ["sources"];

/**
 * @param {*} value - A mark's uses, or one part's list.
 * @returns {boolean} True for a non-empty list of distinct keys.
 */
function isAiUseList(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    new Set(value).size === value.length &&
    value.every((key) => AI_USE_KEYS.includes(key))
  );
}

/**
 * @param {*} value - A request body's ai_parts field.
 * @returns {boolean} True for absent, null, or JSON text that maps known parts
 *   to lists of keys.
 */
function isAiParts(value) {
  if (value === undefined || value === null) return true;
  if (typeof value !== "string") return false;
  let parts;
  try {
    parts = JSON.parse(value);
  } catch {
    return false;
  }
  if (typeof parts !== "object" || parts === null || Array.isArray(parts)) return false;
  return Object.entries(parts).every(([part, uses]) => AI_PART_KEYS.includes(part) && isAiUseList(uses));
}

module.exports = { AI_USE_KEYS, AI_PART_KEYS, DEFAULT_AI_USES, isAiUses, isAiUseList, isAiParts };
