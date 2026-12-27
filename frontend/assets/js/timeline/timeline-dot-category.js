/**
 * The class that gives a dot the shape of its category group.
 *
 * DOM-free. timeline-render.js imports it, and the admin timeline-events.js
 * reads it as `window.AdminTimelineDotCategory`
 * (admin/assets/js/cluster-logic-bridge/timeline-bridge.js). The shapes are
 * in pages/timeline/timeline-dots.css and admin-diagrams/timeline-dots.css; a
 * new class here needs a rule in both (setup/ARCHITECTURE/timeline.md row 24).
 * Colour stays the era's. Map pins have their own look.
 *
 * @module timeline/timeline-dot-category
 */

// A category that is not listed is a plain circle.
const CLASS_BY_CATEGORY = Object.freeze({
  events: "dot-cat--event",
  miracles: "dot-cat--miracle",
  parables: "dot-cat--teaching",
  sermons: "dot-cat--teaching",
  aphorisms: "dot-cat--teaching",
  discourses: "dot-cat--teaching",
  people: "dot-cat--person",
  places: "dot-cat--place",
  objects: "dot-cat--object",
});

/**
 * @param {string|null|undefined} category - a `gospel_category` value
 * @returns {string} the class name, or "" for a plain circle
 */
export function dotCategoryClass(category) {
  return Object.hasOwn(CLASS_BY_CATEGORY, category ?? "") ? CLASS_BY_CATEGORY[category] : "";
}
