/**
 * The AI line above the date line of an evidence record, essay, response or
 * blog post: five words, bold when AI did that work. A click on a bold word
 * colours the word and each part of the page that carries it in `data-ai`.
 * rich-text.js writes that attribute through aiAttribute(); the detail pages
 * set it on fixed parts through renderAiLine(). Colours are in
 * components/ai-highlight.css. site-page.js draws the same line on the Home
 * and About pages.
 *
 * The choice lives only in the page, so a reload clears it.
 *
 * @module utils/ai-highlight
 */

// Keys match api/lib/ai-uses.js.
export const AI_TYPES = [
  {
    key: "brainstorming",
    label: "Brainstorming",
    definition: "AI proposing and exploring possible topics, arguments or outlines before writing begins.",
  },
  {
    key: "search",
    label: "Search",
    definition: "AI searching for, locating and gathering relevant primary and secondary historical sources.",
  },
  {
    key: "analysis",
    label: "Analysis",
    definition: "AI sorting and organising gathered information.",
  },
  {
    key: "generation",
    label: "Generation",
    definition: "AI drafting and composing original prose for publication.",
  },
  {
    key: "spelling",
    label: "Spelling & grammar",
    definition: "AI proofreading written text to identify spelling mistakes and grammatical errors.",
  },
];

/**
 * @param {...(string|string[]|null|undefined)} sources - Comma-separated keys
 *   or lists of keys.
 * @returns {string[]} The known keys among them, once each, in line order.
 */
export function aiKeys(...sources) {
  const found = sources.flatMap((source) => (typeof source === "string" ? source.split(",") : source ?? []));
  return AI_TYPES.map((type) => type.key).filter((key) => found.includes(key));
}

/**
 * Only known keys reach the markup, so stored text never does (JS-6).
 *
 * @param {...(string|string[]|null|undefined)} sources
 * @returns {string} ' data-ai="…"', or "" when no key is known.
 */
export function aiAttribute(...sources) {
  const keys = aiKeys(...sources);
  return keys.length ? ` data-ai="${keys.join(" ")}"` : "";
}

function partUses(parts) {
  if (!parts) return {};
  try {
    return JSON.parse(parts) ?? {};
  } catch (error) {
    console.warn("ai-highlight: ai_parts is not JSON", error);
    return {};
  }
}

const keysOf = (element) => (element.getAttribute("data-ai") || "").split(" ").filter(Boolean);

function wash(element, key, on) {
  element.classList.toggle("ai-wash", on);
  AI_TYPES.forEach((type) => element.classList.toggle(`ai-wash--${type.key}`, on && type.key === key));
}

/**
 * Draws the line, or removes it when the record declares nothing and carries no
 * mark. Call after the record's text is in the page.
 *
 * @param {HTMLElement} root - The record's article; marks are read inside it.
 * @param {object} options
 * @param {string|null|undefined} options.uses - The record's ai_uses.
 * @param {string|null|undefined} [options.parts] - The record's ai_parts.
 * @param {Object<string, HTMLElement|null>} [options.partElements] - The page
 *   element of each part name in ai_parts.
 * @param {Array<HTMLElement|null>} [options.proofread] - The title and body.
 *   Proofreading covers all the writing, so "spelling" colours these when no
 *   part of the page is marked with it.
 * @param {Node|null} [options.before] - The line goes above this node; at the
 *   end of root when absent.
 * @param {Node|null} [options.alsoBefore] - A second place for the same line.
 *   Both lines show one choice.
 * @returns {void}
 */
export function renderAiLine(root, { uses, parts, partElements = {}, proofread = [], before = null, alsoBefore = null }) {
  const host = before?.parentNode ?? root;
  host.querySelector(".ai-line")?.remove();

  const stored = partUses(parts);
  for (const [name, element] of Object.entries(partElements)) {
    if (!element) continue;
    const keys = aiKeys(stored[name]);
    if (keys.length) element.setAttribute("data-ai", keys.join(" "));
  }

  const marked = [...root.querySelectorAll("[data-ai]")];
  const used = aiKeys(uses, marked.flatMap(keysOf));
  if (uses == null && !used.length) return;

  const targets = (key) => {
    const found = marked.filter((element) => keysOf(element).includes(key));
    return found.length || key !== "spelling" ? found : proofread.filter(Boolean);
  };

  const words = [];
  const statuses = [];
  let active = null;

  const choose = (key) => {
    if (active) targets(active).forEach((element) => wash(element, active, false));
    active = active === key ? null : key;
    const shown = active ? targets(active) : [];
    shown.forEach((element) => wash(element, active, true));
    words.forEach(({ type, word }) => {
      word.setAttribute("aria-pressed", String(type.key === active));
      wash(word, type.key, type.key === active);
    });
    statuses.forEach((status) => { status.textContent = active ? `${shown.length} parts highlighted` : ""; });
  };

  const drawLine = () => {
    const line = document.createElement("div");
    line.className = "ai-line";
    const status = document.createElement("span");
    status.className = "sr-only";
    status.setAttribute("aria-live", "polite");
    // One live region speaks, or a screen reader reads each change twice.
    if (!statuses.length) statuses.push(status);
    for (const type of AI_TYPES) {
      const word = document.createElement("span");
      word.textContent = type.label;
      const isUsed = used.includes(type.key);
      word.className = isUsed ? "ai-line__word ai-line__word--used" : "ai-line__word";
      word.title = `${isUsed ? "Used" : "Not used"}. ${type.definition}`;
      if (isUsed) {
        word.setAttribute("role", "button");
        word.setAttribute("tabindex", "0");
        word.setAttribute("aria-pressed", "false");
        word.addEventListener("click", () => choose(type.key));
        word.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          choose(type.key);
        });
        words.push({ type, word });
      }
      line.append(word, " ");
    }
    line.append(status);
    return line;
  };

  host.insertBefore(drawLine(), before);
  if (alsoBefore) alsoBefore.parentNode.insertBefore(drawLine(), alsoBefore);
}
