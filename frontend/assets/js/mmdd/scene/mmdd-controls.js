/**
 * The travel controls: the list of choices, Back, Next and the `[` and `]`
 * keys. The public page and the MMDD Editor mount the same ones.
 *
 * With one child, Next takes it. At a fork, Next moves the focus to the list,
 * so the visitor chooses.
 *
 * @module mmdd/scene/mmdd-controls
 */

const TYPE_WORDS = { supports: "Supports", leads_to: "Leads to", related: "Related" };

/**
 * @param {Object} options
 * @param {HTMLElement} options.list - A list element for the choices.
 * @param {HTMLButtonElement} options.back
 * @param {HTMLButtonElement} options.next
 * @param {HTMLElement[]} options.keyTargets - Where `[` and `]` work.
 * @param {(id: number) => void} options.onGo
 * @param {() => void} options.onBack
 * @param {Document} [options.doc]
 * @returns {{render: Function}}
 */
export function createControls({ list, back, next, keyTargets, onGo, onBack, doc = document }) {
  let steps = [];

  function forward() {
    if (steps.length === 1) onGo(steps[0].id);
    else list.querySelector("button")?.focus();
  }

  back.addEventListener("click", onBack);
  next.addEventListener("click", forward);
  for (const target of keyTargets) {
    target.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "[" && !back.disabled) onBack();
      else if (event.key === "]" && steps.length > 0) forward();
      else return;
      event.preventDefault();
    });
  }

  /**
   * @param {object} journey - From mmdd-journey.js.
   * @param {(id: number) => ?string} titleOf
   * @returns {void}
   */
  function render(journey, titleOf) {
    steps = journey.choices();
    // With no history, the way back is to a parent, offered in the same list.
    const parents = journey.canGoBack() ? [] : journey.parents();
    const items = [
      ...steps.map((step) => ({ ...step, words: TYPE_WORDS[step.type] })),
      ...parents.map((step) => ({ ...step, words: "Comes from" })),
    ].map(({ id, words, seen }) => {
      const item = doc.createElement("li");
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "mmdd-choice";
      button.textContent = `${words}: ${titleOf(id) ?? "another record"}${seen ? " (seen)" : ""}`;
      button.addEventListener("click", () => onGo(id));
      item.append(button);
      return item;
    });
    list.replaceChildren(...items);
    back.disabled = !journey.canGoBack();
    next.disabled = steps.length === 0;
  }

  return { render };
}
