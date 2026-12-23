/**
 * The `<resource-lists-field>` element of the evidence editors: one checkbox
 * for each resource list that can show the record.
 *
 * A custom element, so that the pages' classic scripts can use this module with
 * no global, and so that deploy can version the file by its script tag. Both
 * evidence pages call `show()` and send `selectedKeys` as `resource_list_keys`.
 *
 * @module admin-resource-lists-field
 */

// The list_key CHECK in database/schema.sql, less manuscripts, places and sites:
// those lists are derived, from manuscript identifiers, from each record's
// category and from the site records, so no record is added to them by hand.
const LIST_LABELS = {
  "sermons-and-sayings": "Sermons & Sayings",
  "parables": "Parables",
  "objects": "Objects",
  "people": "People",
  "ot-verses": "OT Verses",
  "ot-predictions": "OT Predictions",
  "internal-witnesses": "Internal Witnesses",
  "external-witnesses": "External Witnesses",
  "world-events": "World Events",
  "miracles": "Miracles",
  "events": "Events",
  "apologetics": "Apologetics",
  "sources": "Sources",
};

function buildOption(key, label, checked) {
  const group = document.createElement("div");
  group.className = "admin-checkbox-group";

  const input = document.createElement("input");
  input.type = "checkbox";
  input.id = `resource-list-${key}`;
  input.value = key;
  input.checked = checked;

  const text = document.createElement("label");
  text.htmlFor = input.id;
  text.textContent = label;

  group.append(input, text);
  return group;
}

export class ResourceListsField extends HTMLElement {
  #inputs = [];

  /**
   * Draw the card with the given lists ticked.
   *
   * @param {string[]} [selectedKeys]
   * @returns {void}
   */
  show(selectedKeys = []) {
    const card = document.createElement("div");
    card.className = "admin-form-card";
    card.style.marginTop = "var(--space-md)";

    const title = document.createElement("div");
    title.className = "admin-form-card__title";
    title.textContent = "Show in resource lists";

    const options = Object.entries(LIST_LABELS).map(([key, label]) =>
      buildOption(key, label, selectedKeys.includes(key)),
    );
    this.#inputs = options.map((option) => option.children[0]);

    card.append(title, ...options);
    this.replaceChildren(card);
  }

  /** @returns {string[]} The ticked list keys. */
  get selectedKeys() {
    return this.#inputs.filter((input) => input.checked).map((input) => input.value);
  }
}

customElements.define("resource-lists-field", ResourceListsField);
