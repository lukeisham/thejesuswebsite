/**
 * The `<resource-lists-field>` element of the evidence editors: one checkbox
 * for each resource list that can show the record.
 *
 * A custom element, so that the pages' classic scripts can use this module with
 * no global, and so that deploy can version the file by its script tag. Both
 * evidence pages call `show()` and send `selectedKeys` as `resource_list_keys`
 * and `peopleGroup` as `people_group`.
 *
 * @module admin-resource-lists-field
 */

// The list_key CHECK in database/schema.sql, less the lists that
// api/models/resource.model.js derives (DERIVED_LIST_KEYS): manuscripts, places,
// sites, sources, the two witness lists, apologetics and world events. No record
// is added to those by hand.
// admin-evidence-bulk.js offers the same lists.
export const LIST_LABELS = {
  "sermons-and-sayings": "Sermons & Sayings",
  "parables": "Parables",
  "objects": "Objects",
  "people": "People",
  "spiritual-entities": "Spiritual Entities",
  "ot-verses": "OT Verses",
  "ot-predictions": "OT Predictions",
  "miracles": "Miracles",
  "events": "Events",
};

// The keys of api/lib/people-groups.js, which builds the People list headings.
const GROUP_LABELS = {
  "family-and-birth": "Family and birth",
  "twelve-and-followers": "The Twelve and followers",
  "healed": "The healed",
  "gentiles-and-samaritans": "Gentiles and Samaritans",
  "children-and-others": "Children and others he met",
  "rulers-priests-and-trial": "Rulers, priests and the trial",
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
  #group = null;

  /**
   * Draw the card with the given lists ticked. The People group choice shows
   * while the People box is ticked, and keeps its value while hidden.
   *
   * @param {string[]} [selectedKeys]
   * @param {?string} [peopleGroup]
   * @returns {void}
   */
  show(selectedKeys = [], peopleGroup = null) {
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

    const groupRow = document.createElement("div");
    groupRow.className = "admin-form-group";
    const groupLabel = document.createElement("label");
    groupLabel.className = "admin-form-group__label";
    groupLabel.htmlFor = "resource-list-people-group";
    groupLabel.textContent = "People group";
    this.#group = document.createElement("select");
    this.#group.className = "admin-select";
    this.#group.id = "resource-list-people-group";
    for (const [value, label] of [["", "None"], ...Object.entries(GROUP_LABELS)]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      this.#group.append(option);
    }
    this.#group.value = peopleGroup ?? "";
    groupRow.append(groupLabel, this.#group);

    const people = this.#inputs.find((input) => input.value === "people");
    const showForPeople = () => {
      groupRow.hidden = !people.checked;
    };
    people.addEventListener("change", showForPeople);
    showForPeople();

    card.append(title, ...options, groupRow);
    this.replaceChildren(card);
  }

  /** @returns {string[]} The ticked list keys. */
  get selectedKeys() {
    return this.#inputs.filter((input) => input.checked).map((input) => input.value);
  }

  /** @returns {?string} The chosen People group key. */
  get peopleGroup() {
    return this.#group.value || null;
  }
}

customElements.define("resource-lists-field", ResourceListsField);
