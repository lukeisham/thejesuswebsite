/**
 * The `<mmdd-field>` element of the evidence edit page: the positions and links
 * of one record in the Mobile Multi Dimensional Diagram.
 *
 * It saves with its own button, apart from the record, through
 * api/routes/mmdd.js. It reads the classic-script global `Admin`, so the page
 * loads admin.js, and it relies on admin-toasts.js for `showToast`.
 *
 * @module admin-mmdd-field
 */

// The relationship_type values of api/routes/mmdd.js and database/schema.sql.
const LINK_TYPES = { supports: "Supports", leads_to: "Leads to", related: "Related" };

const COORDINATES = ["x", "y", "z"];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function input(label, value, type) {
  const node = element("input", "admin-input");
  node.type = type;
  node.value = String(value ?? "");
  node.placeholder = label;
  node.setAttribute("aria-label", label);
  return node;
}

// A blank box must not read as 0, which is a real coordinate.
function wholeNumber(box) {
  const text = box.value.trim();
  return /^-?\d+$/.test(text) ? Number(text) : null;
}

export class MmddField extends HTMLElement {
  #evidenceId = null;
  #rows = { nodes: [], parents: [], children: [] };
  #lists = {};
  #suggestions = null;
  #saveButton = null;
  #dirty = false;

  /**
   * Draw the card and fill it from the server.
   *
   * @param {number|string} evidenceId
   * @returns {Promise<void>}
   */
  async show(evidenceId) {
    this.#evidenceId = Number(evidenceId);
    const card = element("div", "admin-form-card");
    card.style.marginTop = "var(--space-md)";
    card.append(element("div", "admin-form-card__title", "MMDD"));
    this.replaceChildren(card);

    let data;
    try {
      data = await Admin.api.get(`/mmdd/admin/${this.#evidenceId}`);
    } catch (error) {
      console.warn(`mmdd-field: record ${this.#evidenceId} did not load`, error);
      card.append(element("div", "admin-error", `The MMDD data did not load: ${error.message}`));
      return;
    }

    this.#suggestions = element("datalist");
    this.#suggestions.id = "mmdd-subfields";
    card.append(this.#suggestions);
    this.#section(card, "nodes", "Positions: subfield, then x, y, z", "Add position");
    this.#section(card, "parents", "Parents", "Add parent");
    this.#section(card, "children", "Children", "Add child");

    this.#saveButton = element("button", "admin-btn admin-btn--secondary admin-mmdd-save", "Save MMDD");
    this.#saveButton.type = "button";
    this.#saveButton.addEventListener("click", () => this.save());
    card.append(this.#saveButton);

    this.addEventListener("input", () => {
      this.#dirty = true;
    });
    window.addEventListener("beforeunload", (event) => {
      if (!this.#dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
    this.#fill(data);
  }

  #section(card, key, heading, addLabel) {
    const list = element("div");
    const add = element("button", "admin-btn admin-btn--sm admin-btn--ghost", addLabel);
    add.type = "button";
    add.addEventListener("click", () => {
      this.#addRow(key, {});
      this.#dirty = true;
    });
    this.#lists[key] = list;
    card.append(element("div", "admin-form-group__label", heading), list, add);
  }

  #addRow(key, value) {
    const row = element("div", "admin-mmdd-row");
    const fields = key === "nodes" ? this.#nodeInputs(value) : this.#linkInputs(value);
    const remove = element("button", "admin-btn admin-btn--sm admin-btn--danger", "Remove");
    remove.type = "button";
    const entry = { row, fields };
    remove.addEventListener("click", () => {
      row.remove();
      this.#rows[key] = this.#rows[key].filter((other) => other !== entry);
      this.#dirty = true;
    });
    row.append(...Object.values(fields), remove);
    if (value.title) row.append(element("span", "admin-mmdd-row__title", value.title));
    this.#rows[key].push(entry);
    this.#lists[key].append(row);
  }

  #nodeInputs(node) {
    const subfield = input("Subfield", node.subfield, "text");
    subfield.setAttribute("list", "mmdd-subfields");
    const coordinates = COORDINATES.map((axis) => [axis, input(axis, node[axis], "number")]);
    return { subfield, ...Object.fromEntries(coordinates) };
  }

  #linkInputs(link) {
    const id = input("Record ID", link.evidence_id, "number");
    const type = element("select", "admin-select");
    type.setAttribute("aria-label", "Link type");
    for (const [value, text] of Object.entries(LINK_TYPES)) {
      const option = element("option", "", text);
      option.value = value;
      type.append(option);
    }
    type.value = link.relationship_type ?? "supports";
    return { id, type };
  }

  #fill(data) {
    for (const key of Object.keys(this.#rows)) {
      this.#rows[key] = [];
      this.#lists[key].replaceChildren();
      for (const value of data[key]) this.#addRow(key, value);
    }
    this.#suggestions.replaceChildren(
      ...data.subfields.map((subfield) => {
        const option = element("option");
        option.value = subfield;
        return option;
      }),
    );
    this.#dirty = false;
  }

  /** @returns {{nodes: object[], parents: object[], children: object[]}} The body of PUT /mmdd/:id. */
  get value() {
    const links = (key) =>
      this.#rows[key].map(({ fields }) => ({
        evidence_id: wholeNumber(fields.id),
        relationship_type: fields.type.value,
      }));
    return {
      nodes: this.#rows.nodes.map(({ fields }) => ({
        subfield: fields.subfield.value.trim(),
        ...Object.fromEntries(COORDINATES.map((axis) => [axis, wholeNumber(fields[axis])])),
      })),
      parents: links("parents"),
      children: links("children"),
    };
  }

  /** @returns {Promise<void>} Sends the card to the server and shows the stored result. */
  async save() {
    this.#saveButton.disabled = true;
    try {
      this.#fill(await Admin.api.put(`/mmdd/${this.#evidenceId}`, this.value));
      window.showToast?.("MMDD saved.", "success");
    } catch (error) {
      console.warn(`mmdd-field: record ${this.#evidenceId} did not save`, error);
      window.showToast?.(`MMDD was not saved: ${error.message}`, "error");
    } finally {
      this.#saveButton.disabled = false;
    }
  }
}

customElements.define("mmdd-field", MmddField);
