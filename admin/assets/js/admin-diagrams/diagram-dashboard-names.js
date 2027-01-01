/**
 * What the dashboard calls a part of a drawing. The database knows a part by its
 * key, which means little to the admin, so the part takes the name of its own
 * words. The lines are those that diagram-dashboard-preview.js reports.
 *
 * @module admin-diagrams/diagram-dashboard-names
 */

function fromKey(key) {
  const words = key.replace(/^band-/, "").replace(/-/g, " ");
  if (key.startsWith("band-")) return `Shading: ${words}`;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * @param {string} key - The part's element key.
 * @param {Array<{words: string, parts: string[], inKey: boolean}>} lines
 * @param {Array<{element_key: string, label_title: string|null}>} saved - The diagram's changed parts.
 * @returns {string}
 */
export function partName(key, lines, saved) {
  const label = saved.find((part) => part.element_key === key)?.label_title;
  if (label) return label;
  const held = lines.filter((line) => line.parts.includes(key));
  // The key's title names a point best; a bare number names nothing.
  const named = held.find((line) => line.inKey) ?? held.find((line) => /[a-z]/i.test(line.words));
  return named ? named.words.replace(/\.$/, "") : fromKey(key);
}

/**
 * @param {string} key
 * @param {string} shape - 'drawn', 'box' or 'pin'.
 * @returns {string}
 */
export function partKind(key, shape) {
  if (shape === "box") return "A box you drew";
  if (shape === "pin") return "A pin you placed";
  return key.startsWith("band-") ? "Shading in the drawing" : "Part of the drawing";
}
