/**
 * The `<event-group-field>` element of the evidence editors: the subcategory of
 * an events record.
 *
 * A custom element, so that the pages' classic scripts can use this module with
 * no global, and so that deploy can version the file by its script tag. Both
 * evidence pages call `show()` and send `value` as `event_group`.
 *
 * @module admin-event-group-field
 */

// The keys of api/lib/event-groups.js, which the route and the table accept.
const GROUP_LABELS = {
  "birth-and-childhood": "Birth and Childhood",
  "beginnings-of-ministry": "Beginnings of the Baptist’s and Christ’s Ministries",
  "great-galilean-ministry": "The Great Galilean Ministry",
  "training-of-the-twelve": "The Special Training of the Twelve",
  "later-judean-and-perean": "The Later Judean and Perean Ministries",
  "last-ministry-in-jerusalem": "The Last Public Ministry in Jerusalem",
  "in-the-shadow": "In the Shadow with Jesus",
  "arrest-trial-and-crucifixion": "Arrest, Trial, Crucifixion and Burial",
  "resurrection-and-ascension": "Resurrection, Appearances and Ascension",
};

export class EventGroupField extends HTMLElement {
  #select = null;

  /**
   * Draw the card. It shows while the category is Events, and keeps its value
   * while hidden. The model clears the value of any other category.
   *
   * @param {?string} eventGroup
   * @param {HTMLSelectElement} categorySelect
   * @returns {void}
   */
  show(eventGroup, categorySelect) {
    const card = document.createElement("div");
    card.className = "admin-form-card";
    card.style.marginTop = "var(--space-md)";

    const label = document.createElement("label");
    label.className = "admin-form-card__title";
    label.htmlFor = "event-group-field-select";
    label.textContent = "Event subcategory";

    this.#select = document.createElement("select");
    this.#select.className = "admin-select";
    this.#select.id = label.htmlFor;
    for (const [value, text] of [["", "None"], ...Object.entries(GROUP_LABELS)]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      this.#select.append(option);
    }
    this.#select.value = eventGroup ?? "";

    card.append(label, this.#select);
    this.replaceChildren(card);

    const showForEvents = () => {
      this.hidden = categorySelect.value !== "events";
    };
    categorySelect.addEventListener("change", showForEvents);
    showForEvents();
  }

  /** @returns {?string} The chosen subcategory key. */
  get value() {
    return this.#select.value || null;
  }
}

customElements.define("event-group-field", EventGroupField);
