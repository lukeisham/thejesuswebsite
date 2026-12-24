/**
 * The `<trinity-field>` element of the evidence editors: the person of the
 * Trinity a record names, and whether the record is God.
 *
 * A custom element, so that the pages' classic scripts can use this module with
 * no global, and so that deploy can version the file by its script tag. Both
 * evidence pages call `show()` and send `values` in the save body.
 * api/routes/evidence.js refuses a person other than these three, and the
 * evidence table refuses a person on a record that is not God.
 *
 * @module admin-trinity-field
 */

const PERSONS = {
  "father": "Father",
  "son": "Son",
  "holy-spirit": "Holy Spirit",
};

export class TrinityField extends HTMLElement {
  #person = null;
  // The admin's own God choice, kept apart from the lock a person puts on it,
  // so that clearing the person brings the choice back.
  #chosenGod = false;
  #buttons = [];
  #god = null;

  /**
   * Draw the card. It shows while the record is in the People category or
   * list, or already holds a value, and keeps its values while hidden.
   *
   * @param {{trinity_person?: ?string, is_god?: number}} record
   * @param {HTMLSelectElement} categorySelect
   * @param {import('./admin-resource-lists-field.js').ResourceListsField} listsField
   * @returns {void}
   */
  show(record, categorySelect, listsField) {
    this.#person = record.trinity_person ?? null;
    this.#chosenGod = record.is_god === 1 && this.#person === null;

    const card = document.createElement("div");
    card.className = "admin-form-card admin-trinity-field";

    const title = document.createElement("div");
    title.className = "admin-form-card__title";
    title.textContent = "Trinity";

    const persons = document.createElement("div");
    persons.className = "admin-trinity-field__persons";
    persons.setAttribute("role", "group");
    persons.setAttribute("aria-label", "Person of the Trinity");
    this.#buttons = Object.entries(PERSONS).map(([key, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.value = key;
      button.textContent = label;
      button.addEventListener("click", () => {
        this.#person = this.#person === key ? null : key;
        this.#draw();
      });
      return button;
    });
    persons.append(...this.#buttons);

    const godRow = document.createElement("div");
    godRow.className = "admin-checkbox-group";
    this.#god = document.createElement("input");
    this.#god.type = "checkbox";
    this.#god.id = "trinity-field-god";
    this.#god.addEventListener("change", () => {
      this.#chosenGod = this.#god.checked;
    });
    const godLabel = document.createElement("label");
    godLabel.htmlFor = this.#god.id;
    godLabel.textContent = "God";
    godRow.append(this.#god, godLabel);

    card.append(title, persons, godRow);
    this.replaceChildren(card);
    this.#draw();

    const showForPeople = () => {
      this.hidden = !(
        categorySelect.value === "people" ||
        listsField.selectedKeys.includes("people") ||
        this.#person !== null ||
        this.#god.checked
      );
    };
    categorySelect.addEventListener("change", showForPeople);
    listsField.addEventListener("change", showForPeople);
    showForPeople();
  }

  /** @returns {{trinity_person: ?string, is_god: number}} */
  get values() {
    return { trinity_person: this.#person, is_god: this.#god.checked ? 1 : 0 };
  }

  #draw() {
    for (const button of this.#buttons) {
      const pressed = button.value === this.#person;
      button.className = `admin-btn admin-btn--sm ${pressed ? "admin-btn--primary" : "admin-btn--secondary"}`;
      button.setAttribute("aria-pressed", String(pressed));
    }
    this.#god.disabled = this.#person !== null;
    this.#god.checked = this.#person !== null || this.#chosenGod;
  }
}

customElements.define("trinity-field", TrinityField);
