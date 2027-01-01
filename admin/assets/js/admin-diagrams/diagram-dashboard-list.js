/**
 * The finder of the diagram dashboard: every part and every loose line of the
 * page, with one search over their names and words. It is the way to what a
 * click cannot reach, such as the key, which the page hides.
 *
 * diagram-dashboard-page.js mounts it.
 *
 * @module admin-diagrams/diagram-dashboard-list
 */

import { button, element } from "./diagram-dashboard-dom.js";

/**
 * @param {{onPart: (key: string) => void, onLine: (key: string) => void}} handlers
 * @returns {{card: HTMLElement, show: (items: {parts: Array<{key: string, name: string, words: string}>,
 *   lines: Array<{key: string, words: string, inKey: boolean}>}, selected: string|null) => void}}
 */
export function mountList({ onPart, onLine }) {
  let items = { parts: [], lines: [] };
  let selected = null;

  const search = element("input", "admin-input");
  search.type = "search";
  search.setAttribute("aria-label", "Search parts and words");
  search.setAttribute("placeholder", "Search parts and words");
  const results = element("div", "admin-diagram-dash__results");
  const card = element("div", "admin-form-card");
  card.append(element("div", "admin-form-card__title", "Find"), search, results);

  const entry = (key, text, onClick) => {
    const node = button("admin-btn--ghost", text, () => onClick(key));
    node.setAttribute("aria-pressed", String(key === selected));
    return node;
  };

  const group = (title, nodes) => (nodes.length ? [element("div", "admin-form-group__label", title), ...nodes] : []);

  const draw = () => {
    const wanted = (search.value ?? "").trim().toLowerCase();
    const matches = (text) => text.toLowerCase().includes(wanted);
    results.replaceChildren(
      ...group(
        "Parts of the drawing",
        items.parts.filter((part) => matches(`${part.name} ${part.words}`)).map((part) => entry(part.key, part.name, onPart)),
      ),
      ...group(
        "Other words",
        items.lines
          .filter((line) => matches(line.words))
          .map((line) => entry(line.key, line.inKey ? `Key · ${line.words}` : line.words, onLine)),
      ),
    );
  };

  search.addEventListener("input", draw);

  return {
    card,
    show(next, key) {
      items = next;
      selected = key;
      draw();
    },
  };
}
