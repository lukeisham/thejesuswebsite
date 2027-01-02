/**
 * The highlighter of the evidence, essay, response and blog editors: one word
 * for each AI use, Erase, a tick that shows the washes, and a tick for each use
 * on the list of sources. The words mark the selection through the rich-text
 * editor's markAi(), and are pressed while its aiUses() holds their use; the
 * source ticks become the record's ai_parts, which the
 * page sends on save. Colours are in admin-components/ai-highlight.css.
 *
 * @module admin-ai-highlight
 */

import { AI_USE_TYPES, addCheckbox } from "./admin-ai-uses.js";

function storedSources(parts) {
  if (!parts) return [];
  try {
    return JSON.parse(parts).sources ?? [];
  } catch (error) {
    console.warn("admin-ai-highlight: ai_parts is not JSON", error);
    return [];
  }
}

function button(label, modifier, onClick) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = `ai-highlighter__word${modifier}`;
  element.textContent = label;
  // Keeping focus in the editor keeps the selection that the click marks.
  element.addEventListener("mousedown", (event) => event.preventDefault());
  element.addEventListener("click", onClick);
  return element;
}

/**
 * @param {HTMLElement} container - The form card that receives the controls.
 * @param {object} options
 * @param {string|null} [options.parts] - The stored ai_parts.
 * @param {function(): ?object} options.editor - The body's rich-text editor, or
 *   null before it mounts.
 * @returns {{ getParts: () => (string|null) }}
 */
export function mountAiHighlight(container, { parts = null, editor }) {
  const group = document.createElement("fieldset");
  group.className = "admin-form-group ai-highlighter";
  const legend = document.createElement("legend");
  legend.className = "admin-form-group__label";
  legend.textContent = "AI highlighter";
  const words = document.createElement("div");
  words.className = "ai-highlighter__words";
  const status = document.createElement("p");
  status.className = "ai-highlighter__status";
  status.setAttribute("aria-live", "polite");
  group.append(legend, words, status);
  container.append(group);

  const show = addCheckbox(group, "ai-highlight-show", "Show highlights", true);
  const showWashes = () => editor()?.showAi(show.checked);
  const toggles = [];
  const pressWords = () => {
    const held = editor()?.aiUses() ?? [];
    toggles.forEach(([key, word]) => word.setAttribute("aria-pressed", String(held.includes(key))));
  };
  show.addEventListener("change", showWashes);

  const mark = (use) => {
    const marked = editor()?.markAi(use);
    status.textContent = marked ? "" : "Select text, or click a picture or table, then press a word.";
    showWashes();
  };
  for (const [key, label] of AI_USE_TYPES) {
    const word = button(label, ` ai-highlighter__word--${key}`, () => mark(key));
    word.setAttribute("aria-pressed", "false");
    toggles.push([key, word]);
    words.append(word);
  }
  words.append(button("Erase", "", () => mark(null)));

  const stored = storedSources(parts);
  const boxes = AI_USE_TYPES.map(([key, label]) =>
    [key, addCheckbox(group, `ai-sources-${key}`, `Sources: ${label}`, stored.includes(key))]);
  // The editor mounts after this call, so it is first reached on the next turn.
  setTimeout(() => {
    showWashes();
    editor()?.addSelectionListener(pressWords);
    pressWords();
  }, 0);

  return {
    getParts: () => {
      const sources = boxes.filter(([, box]) => box.checked).map(([key]) => key);
      return sources.length ? JSON.stringify({ sources }) : null;
    },
  };
}
