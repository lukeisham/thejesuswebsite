/**
 * The "AI declaration" tick boxes of the evidence, essay, response and blog
 * editors, and of the picture library. Each imports this and sends getValue()
 * as `ai_uses`.
 * The keys match api/lib/ai-uses.js, which refuses any other on save.
 *
 * @module admin-ai-uses
 */

/** Key and label of each AI use; admin-ai-highlight.js draws from it too. */
export const AI_USE_TYPES = [
  ["brainstorming", "Brainstorming"],
  ["search", "Search"],
  ["analysis", "Analysis"],
  ["generation", "Generation"],
  ["spelling", "Spelling & grammar"],
];

/**
 * @param {HTMLElement} parent
 * @param {string} id
 * @param {string} label
 * @param {boolean} checked
 * @returns {HTMLInputElement}
 */
export function addCheckbox(parent, id, label, checked) {
  const row = document.createElement("div");
  row.className = "admin-checkbox-group";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.id = id;
  box.checked = checked;
  const text = document.createElement("label");
  text.htmlFor = id;
  text.textContent = label;
  row.append(box, text);
  parent.append(row);
  return box;
}

/**
 * @param {HTMLElement} container - The form card that receives the tick boxes.
 * @param {string|null} value - The stored ai_uses: null shows no declaration,
 *   "" declares that no AI was used.
 * @returns {{ getValue: () => (string|null) }}
 */
export function mountAiUses(container, value) {
  const group = document.createElement("fieldset");
  group.className = "admin-form-group";
  const legend = document.createElement("legend");
  legend.className = "admin-form-group__label";
  legend.textContent = "AI declaration";
  group.append(legend);
  container.append(group);

  const stored = value == null ? [] : value.split(",");
  const show = addCheckbox(group, "ai-uses-show", "Show a declaration on this page", value != null);
  const boxes = AI_USE_TYPES.map(([key, label]) => [key, addCheckbox(group, `ai-uses-${key}`, `Used: ${label}`, stored.includes(key))]);
  const sync = () => boxes.forEach(([, box]) => { box.disabled = !show.checked; });
  show.addEventListener("change", sync);
  sync();

  return {
    getValue: () => (show.checked ? boxes.filter(([, box]) => box.checked).map(([key]) => key).join(",") : null),
  };
}
