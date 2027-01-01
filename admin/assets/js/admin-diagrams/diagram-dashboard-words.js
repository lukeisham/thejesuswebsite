/**
 * The words card of the diagram dashboard: a searchable list of the lines of the
 * page, and a box to reword one. A save is live on the public page at once.
 *
 * diagram-dashboard-page.js mounts it. diagram-dashboard-preview.js supplies the
 * lines and the clicked line. It relies on admin-toasts.js through `toast`.
 *
 * @module admin-diagrams/diagram-dashboard-words
 */

// api/routes/diagrams.js sets the same limit.
const TEXT_LIMIT = 600;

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

/**
 * @param {{save: (key: string, body: string) => Promise<void>,
 *   toast: (message: string, type: string, options?: object) => void,
 *   onChoose: (key: string|null) => void}} handlers - `save` rejects with the server's message.
 * @returns {{card: HTMLElement, show: (lines: Array<{key: string, words: string, inKey: boolean}>) => void,
 *   choose: (key: string|null) => void}}
 */
export function mountWordsCard({ save, toast, onChoose }) {
  let lines = [];
  let chosen = null;

  const search = element("input", "admin-input");
  search.type = "search";
  search.setAttribute("aria-label", "Find a line");
  search.setAttribute("placeholder", "Find a line");
  const list = element("div", "admin-diagram-dash__lines");
  const box = element("textarea", "admin-textarea");
  box.maxLength = TEXT_LIMIT;
  box.rows = 3;
  box.setAttribute("aria-label", "Words of the line");

  const send = async (body) => {
    try {
      await save(chosen, body);
      toast(body ? "Saved. The public page shows it now." : "Back to the page's own words.", "success");
    } catch (error) {
      console.warn("diagram-dashboard-words: the line was not saved", chosen, error);
      toast(`The line was not saved: ${error.message}`, "error", { details: error.message });
    }
  };
  const saveButton = button("admin-btn--primary", "Save", () => {
    // An empty body restores the page's words, which only Reset may ask for.
    if (box.value.trim()) return send(box.value);
    toast("Type the words first. To restore the page's words, use Reset.", "error");
  });
  const resetButton = button("admin-btn--secondary", "Reset to the page's words", () => send(""));
  const actions = element("div", "admin-diagram-dash__toolbar");
  actions.append(saveButton, resetButton);

  const card = element("div", "admin-form-card");
  card.append(element("div", "admin-form-card__title", "Words"), search, list, box, actions);

  const drawList = () => {
    const wanted = (search.value ?? "").trim().toLowerCase();
    list.replaceChildren(
      ...lines
        .filter(({ words }) => words.toLowerCase().includes(wanted))
        .map(({ key, words, inKey }) => {
          // A key line is hidden from sighted readers, so it cannot be clicked.
          const item = button("admin-btn--ghost", inKey ? `Key · ${words}` : words, () => choose(key));
          item.setAttribute("aria-pressed", String(key === chosen));
          return item;
        }),
    );
  };

  const fill = () => {
    const found = lines.find(({ key }) => key === chosen);
    box.value = found?.words ?? "";
    box.disabled = saveButton.disabled = resetButton.disabled = !found;
  };

  function choose(key) {
    chosen = key;
    onChoose(key);
    drawList();
    fill();
  }

  search.addEventListener("input", drawList);
  fill();

  return {
    card,
    show(next) {
      lines = next;
      drawList();
      fill();
    },
    choose,
  };
}
