/**
 * The `<map-pin-field>` element of the evidence edit page: the latitude,
 * longitude and maps of the record's one pin.
 *
 * It saves apart from the record, through the /maps/places routes of
 * api/routes/maps.js: the edit page calls `save()` after it saves the record,
 * when `dirty` is true. admin-evidence-glance.js shows `pinned`. It reads the classic-script global
 * `Admin`, so the page loads admin.js, and it relies on admin-toasts.js for
 * `showToast`.
 *
 * @module admin-evidence-pin-field
 */

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, text, onClick) {
  const node = element("button", `admin-btn admin-btn--sm ${className}`, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

export class MapPinField extends HTMLElement {
  #evidenceId = null;
  #latitude = null;
  #longitude = null;
  #boxes = [];
  #error = null;
  #removeButton = null;
  #dirty = false;
  // Null until the pin loads.
  #stored = null;

  /** @returns {boolean} True while a typed change is not yet saved. */
  get dirty() {
    return this.#dirty && !this.hidden;
  }

  /** @returns {boolean|null} Whether a pin is stored, or null when the record takes none. */
  get pinned() {
    return this.hidden || this.#stored === null ? null : this.#stored;
  }

  /**
   * Draw the card and fill it from the server. The card shows only while the
   * category control holds a category that can have a pin.
   *
   * @param {number|string} evidenceId
   * @param {HTMLSelectElement} category - The gospel category control of the record.
   * @returns {Promise<void>}
   */
  async show(evidenceId, category) {
    this.#evidenceId = Number(evidenceId);
    const card = element("div", "admin-form-card");
    card.append(element("div", "admin-form-card__title", "Map Pin"));
    this.replaceChildren(card);

    let data;
    try {
      data = await Admin.api.get(`/maps/places/${this.#evidenceId}`);
    } catch (error) {
      console.warn(`map-pin-field: record ${this.#evidenceId} did not load`, error);
      card.append(element("div", "admin-error", `The map pin did not load: ${error.message}`));
      return;
    }

    this.#latitude = this.#coordinate(card, "pin-latitude", "Latitude");
    this.#longitude = this.#coordinate(card, "pin-longitude", "Longitude");

    card.append(element("div", "admin-form-group__label", "Show on these maps"));
    this.#boxes = data.maps.map(({ map_key, map_name }) => {
      const label = element("label", "admin-checkbox-group");
      const box = element("input");
      box.type = "checkbox";
      box.value = map_key;
      label.append(box, element("span", "", map_name));
      card.append(label);
      return box;
    });

    this.#error = element("div", "admin-error");
    this.#error.setAttribute("role", "alert");
    this.#removeButton = button("admin-btn--danger", "Remove Pin", () => this.remove());
    const actions = element("div", "admin-form-actions");
    actions.append(this.#removeButton);
    card.append(this.#error, actions);

    const follow = () => {
      this.hidden = !data.pinnable_categories.includes(category.value);
    };
    category.addEventListener("change", follow);
    follow();

    this.addEventListener("input", () => {
      this.#dirty = true;
    });
    window.addEventListener("beforeunload", (event) => {
      if (!this.#dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
    this.#fill(data.pin);
  }

  #coordinate(card, id, text) {
    const group = element("div", "admin-form-group");
    const label = element("label", "admin-form-group__label", text);
    label.htmlFor = id;
    const box = element("input", "admin-input");
    box.id = id;
    box.type = "text";
    box.inputMode = "decimal";
    group.append(label, box);
    card.append(group);
    return box;
  }

  #fill(pin) {
    this.#latitude.value = String(pin?.lat ?? "");
    this.#longitude.value = String(pin?.lng ?? "");
    const chosen = new Set(pin?.map_keys.split(",") ?? []);
    for (const box of this.#boxes) box.checked = chosen.has(box.value);
    this.#removeButton.hidden = !pin;
    this.#error.textContent = "";
    this.#error.hidden = true;
    this.#dirty = false;
    this.#stored = Boolean(pin);
    // Tells the page that `pinned` changed.
    this.dispatchEvent?.(new Event("change", { bubbles: true }));
  }

  #refuse(message) {
    this.#error.textContent = message;
    this.#error.hidden = false;
    return false;
  }

  /** @returns {Promise<boolean>} Sends the pin to the server. False when it was not saved. */
  async save() {
    const lat = this.#latitude.value.trim();
    const lng = this.#longitude.value.trim();
    // A blank box must not read as 0, which is a real coordinate.
    if (!lat || !lng || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
      return this.#refuse("Latitude and longitude must both be numbers.");
    }
    const mapKeys = this.#boxes.filter((box) => box.checked).map((box) => box.value);
    if (mapKeys.length === 0) return this.#refuse("Choose at least one map.");

    try {
      this.#fill(await Admin.api.put(`/maps/places/${this.#evidenceId}`, {
        lat: Number(lat),
        lng: Number(lng),
        map_keys: mapKeys,
      }));
      return true;
    } catch (error) {
      console.warn(`map-pin-field: record ${this.#evidenceId} did not save`, error);
      return this.#refuse(`The map pin was not saved: ${error.message}`);
    }
  }

  /** @returns {Promise<void>} Removes the pin from every map, after the admin confirms. */
  async remove() {
    if (!confirm("Remove this pin from every map?")) return;
    this.#removeButton.disabled = true;
    try {
      await Admin.api.del(`/maps/places/${this.#evidenceId}`);
      this.#fill(null);
      window.showToast?.("Map pin removed.", "success");
    } catch (error) {
      console.warn(`map-pin-field: record ${this.#evidenceId} pin was not removed`, error);
      this.#refuse(`The map pin was not removed: ${error.message}`);
    } finally {
      this.#removeButton.disabled = false;
    }
  }
}

customElements.define("map-pin-field", MapPinField);
