/**
 * The elements of the diagram dashboard, built with the admin's shared classes.
 * diagram-dashboard-page.js, diagram-dashboard-panel.js and
 * diagram-dashboard-list.js call it.
 *
 * @module admin-diagrams/diagram-dashboard-dom
 */

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/**
 * @param {string} className - The admin-btn variant.
 * @param {string} text
 * @param {() => void} onClick
 * @returns {HTMLButtonElement}
 */
export function button(className, text, onClick) {
  const node = element("button", `admin-btn admin-btn--sm ${className}`, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

/**
 * @param {string} value
 * @param {string} text
 * @returns {HTMLOptionElement}
 */
export function option(value, text) {
  const node = element("option", "", text);
  node.value = value;
  return node;
}

/**
 * @param {string} text - The label.
 * @param {HTMLElement} control
 * @returns {HTMLLabelElement}
 */
export function field(text, control) {
  const node = element("label", "admin-form-group");
  node.append(element("span", "admin-form-group__label", text), control);
  return node;
}
