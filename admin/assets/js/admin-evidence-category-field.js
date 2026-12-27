/**
 * The `<evidence-category-field>` element of the evidence editors: one radio
 * button for each option of the gospel category `<select>`.
 *
 * The `<select>` stays in the page, hidden, and keeps the value: the save reads
 * it, and the event group, Trinity and pin fields follow its `change` event.
 *
 * @module admin-evidence-category-field
 */

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export class EvidenceCategoryField extends HTMLElement {
  /**
   * @param {HTMLSelectElement} select - The category control, already in its form group.
   * @returns {void}
   */
  show(select) {
    const set = element("fieldset", "evidence-category");
    set.append(element("legend", "admin-form-group__label", "Gospel Category"));
    const list = element("div", "evidence-category__options");
    const buttons = [...select.options].map((option) => {
      const label = element("label", "evidence-category__option");
      const radio = element("input");
      radio.type = "radio";
      radio.name = "evidence-category";
      radio.value = option.value;
      radio.checked = option.value === select.value;
      radio.addEventListener("change", () => {
        select.value = radio.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
      label.append(radio, element("span", "", option.textContent.trim()));
      list.append(label);
      return radio;
    });
    set.append(list);

    const group = select.closest(".admin-form-group");
    const hint = group?.querySelector(".admin-form-hint");
    if (hint) set.append(hint);
    if (group) group.hidden = true;
    this.replaceChildren(set);

    select.addEventListener("change", () => {
      for (const radio of buttons) radio.checked = radio.value === select.value;
    });
  }
}

customElements.define("evidence-category-field", EvidenceCategoryField);
