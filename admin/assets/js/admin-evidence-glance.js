/**
 * The `<evidence-glance>` strip of the evidence edit page: the main facts of the
 * record as the form holds them now, and what it still lacks.
 *
 * The page gives the reader of the form, so this file knows no element ids.
 *
 * @module admin-evidence-glance
 */

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/**
 * The same gaps as `gaps` of api/scripts/agent.js, plus those that only the
 * form shows.
 *
 * @param {{category: string, era: string, verse: string, image: string, alt: string,
 *   pinned: boolean|null, sources: number}} facts
 * @returns {string[]}
 */
export function missingFrom(facts) {
  return [
    !facts.category && "category",
    !facts.era && "era",
    !facts.verse && "primary verse",
    !facts.image && "picture",
    facts.image && !facts.alt && "alt text",
    facts.pinned === false && "map pin",
    !facts.sources && "source",
  ].filter(Boolean);
}

export class EvidenceGlance extends HTMLElement {
  #read = null;

  /**
   * @param {function(): object} read - Returns the facts of `missingFrom`, plus
   *   `categoryLabel`, `eraLabel` and `periodLabel`.
   * @param {HTMLElement} form - A change inside it redraws the strip.
   * @returns {void}
   */
  show(read, form) {
    this.#read = read;
    // click and focusin: the picture and source pickers set values without an event.
    for (const type of ["input", "change", "click", "focusin"]) {
      form.addEventListener(type, () => queueMicrotask(() => this.update()));
    }
    this.update();
  }

  /** @returns {void} */
  update() {
    const facts = this.#read();
    const missing = missingFrom(facts);
    const list = element("dl", "evidence-glance");
    const pin = facts.pinned === null ? "Not used" : facts.pinned ? "Set" : "None";
    for (const [term, value] of [
      ["Category", facts.categoryLabel],
      ["When", [facts.eraLabel, facts.periodLabel].filter(Boolean).join(", ")],
      ["Primary verse", facts.verse],
      ["Map pin", pin],
      ["Sources", String(facts.sources)],
      ["Missing", missing.join(", ") || "Nothing"],
    ]) {
      const item = element("div", "evidence-glance__item");
      if (term === "Missing" && missing.length) item.className += " evidence-glance__item--missing";
      item.append(element("dt", "", term), element("dd", "", value || "None"));
      list.append(item);
    }
    this.replaceChildren(list);
  }
}

customElements.define("evidence-glance", EvidenceGlance);
