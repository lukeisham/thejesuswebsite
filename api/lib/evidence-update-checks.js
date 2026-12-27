// The field rules of an evidence save. routes/evidence.js applies them to a
// create, to PUT /evidence/:id and to each change of POST /evidence/batch, so
// the three cannot accept different values. Nothing here sends a response.

const ERRORS = require("./error-codes");
const { findBadPassageField } = require("./passage-reference");
const { PEOPLE_GROUPS } = require("./people-groups");
const { EVENT_GROUPS } = require("./event-groups");
const { isAiUses, isAiParts } = require("./ai-uses");
const { isPeriodInEra } = require("./timeline-periods");
const { VALID_LIST_KEYS } = require("../models/resource.model");

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The guide test of the ESV module reads these two field names.
const VERSE_FIELDS = ["primary_verse", "secondary_verse"];

// The trinity_person and is_god CHECKs of database/schema.sql.
// admin/assets/js/admin-trinity-field.js sends the same values.
const TRINITY_PERSONS = ["father", "son", "holy-spirit"];

const PEOPLE_GROUP_KEYS = PEOPLE_GROUPS.map((group) => group.key);
const EVENT_GROUP_KEYS = EVENT_GROUPS.map((group) => group.key);

const isOneOf = (value, allowed) => value === undefined || value === null || allowed.includes(value);

/** True when the body names no lists, or only lists an evidence record may join.
 *  Manuscripts is excluded: that list is derived from manuscript identifiers. */
function hasValidListKeys(keys) {
  return keys === undefined || (Array.isArray(keys) && keys.every((key) => key !== "manuscripts" && VALID_LIST_KEYS.includes(key)));
}

/**
 * The first field of a save that must be refused.
 *
 * @param {object} body - The fields to save.
 * @param {object} [existing] - The stored record, for an update.
 * @returns {{field: string, errorDef: object, extra?: object}|null} Null when every field passes.
 */
function findBadField(body, existing) {
  const bad = (field, errorDef = ERRORS.INVALID_BODY_FIELD, extra) => ({ field, errorDef, extra });
  if (body.slug !== undefined && !SLUG_PATTERN.test(body.slug)) {
    return bad("slug", ERRORS.INVALID_SLUG, { received: body.slug });
  }
  const verse = findBadPassageField(body, VERSE_FIELDS);
  if (verse) return bad(verse, ERRORS.INVALID_VERSE_REFERENCE, { received: body[verse] });
  if (!isAiUses(body.ai_uses)) return bad("ai_uses");
  if (!isAiParts(body.ai_parts)) return bad("ai_parts");
  if (!hasValidListKeys(body.resource_list_keys)) return bad("resource_list_keys", ERRORS.INVALID_LIST_KEY);
  if (!isOneOf(body.trinity_person, TRINITY_PERSONS)) return bad("trinity_person");
  if (body.is_god !== undefined && body.is_god !== 0 && body.is_god !== 1) return bad("is_god");
  if (!isOneOf(body.people_group, PEOPLE_GROUP_KEYS)) return bad("people_group");
  if (!isOneOf(body.event_group, EVENT_GROUP_KEYS)) return bad("event_group");
  // The timeline editor sends the era or the period alone, so the check needs
  // the stored value of the other one. The timeline draws a record by its
  // period and filters it by its era, so the two must agree.
  if ((body.timeline_era !== undefined || body.timeline_period !== undefined) && !isPeriodInEra({ ...existing, ...body })) {
    return bad("timeline_period", ERRORS.INVALID_BODY_FIELD, { reason: "The period does not belong to the era." });
  }
  return null;
}

module.exports = { findBadField, SLUG_PATTERN };
