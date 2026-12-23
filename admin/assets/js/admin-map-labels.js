/**
 * The Map Labels admin page (resources/map-labels.html): the names the map art
 * writes, one table row each. Only the names and the Pleiades number can be
 * edited, because PUT /map-labels/:id (api/routes/map-labels.js) refuses the
 * rest. Admin, AdminAuth and AdminLayout are the globals of the classic scripts
 * that the page loads first.
 *
 * @module admin-map-labels
 */

const EDITABLE = [
  ["popular_name", "Popular name"],
  ["bible_name", "Bible name"],
  ["first_century_name", "1st-century name"],
  ["modern_name", "Modern name"],
  ["pleiades_number", "Pleiades number"],
];

// The column headings after the editable ones, with the text each one shows.
const FIXED = [
  ["Latitude", (label) => String(label.lat)],
  ["Longitude", (label) => String(label.lng)],
  ["Point", (label) => label.position_certainty],
  ["Maps", (label) => label.map_keys.split(",").join(", ")],
];

function element(tag, properties = {}, children = []) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

/**
 * @param {{ bible_name: ?string, first_century_name: ?string, modern_name: ?string }} label
 * @returns {boolean} True when the label has no modern name, or has neither a
 *   Bible nor a 1st-century name.
 */
export function lacksName(label) {
  return !label.modern_name || (!label.bible_name && !label.first_century_name);
}

function buildRow(label, onSaved) {
  const inputs = new Map();
  const save = element("button", {
    type: "button",
    className: "admin-btn admin-btn--sm admin-btn--secondary",
    textContent: "Save",
    disabled: true,
  });

  const editable = EDITABLE.map(([field, heading]) => {
    const input = element("input", {
      type: "text",
      className: "admin-input",
      value: label[field] ?? "",
      spellcheck: false,
      ariaLabel: `${heading} of ${label.popular_name}`,
    });
    input.addEventListener("input", () => { save.disabled = false; });
    inputs.set(field, input);
    return element("td", {}, [input]);
  });

  save.addEventListener("click", async () => {
    save.disabled = true;
    const changes = Object.fromEntries([...inputs].map(([field, input]) => [field, input.value]));
    try {
      const updated = await window.Admin.api.put(`/map-labels/${label.id}`, changes);
      Object.assign(label, updated);
      for (const [field, input] of inputs) input.value = updated[field] ?? "";
      window.showToast(`Saved ${updated.popular_name}.`, "success");
      onSaved();
    } catch (error) {
      save.disabled = false;
      window.showToast(`${label.popular_name} was not saved.`, "error", { details: error.message });
    }
  });

  const fixed = FIXED.map(([, text]) => element("td", { textContent: text(label) }));
  return element("tr", {}, [...editable, ...fixed, element("td", {}, [save])]);
}

/**
 * Draw the filter, the count and the table into `main`.
 *
 * @param {HTMLElement} main
 * @param {object[]} labels Rows of GET /map-labels/admin.
 * @returns {void}
 */
export function renderMapLabels(main, labels) {
  const filter = element("input", { type: "checkbox", id: "only-unnamed" });
  const count = element("p", { className: "admin-text--muted", role: "status" });
  const headings = [...EDITABLE.map(([, heading]) => heading), ...FIXED.map(([heading]) => heading), "Save"];
  const head = element("thead", {}, [
    element("tr", {}, headings.map((textContent) => element("th", { textContent }))),
  ]);
  const body = element("tbody");

  const rows = new Map();
  const showCount = () => {
    const unnamed = labels.filter(lacksName).length;
    count.textContent = `${labels.length} labels. ${unnamed} with no modern name, or no Bible or 1st-century name.`;
  };
  for (const label of labels) rows.set(label, buildRow(label, showCount));

  // Rows stay built, so that unsaved text survives a change of filter.
  const showRows = () => {
    body.replaceChildren(
      ...labels.filter((label) => !filter.checked || lacksName(label)).map((label) => rows.get(label)),
    );
  };
  filter.addEventListener("change", showRows);

  showCount();
  showRows();
  main.replaceChildren(
    element("div", { className: "admin-checkbox-group" }, [
      filter,
      element("label", { htmlFor: filter.id, textContent: "Only labels with no modern name, or no Bible or 1st-century name" }),
    ]),
    count,
    element("div", { className: "map-labels-scroll" }, [
      element("table", { className: "admin-table" }, [head, body]),
    ]),
  );
}

async function boot(main) {
  window.AdminLayout.injectSidebar(document.querySelector(".admin-shell"), "resources");
  if (!(await window.AdminAuth.requireSession())) {
    main.replaceChildren(
      element("div", { className: "admin-error", role: "alert", textContent: "Unable to verify session." }),
    );
    return;
  }
  try {
    renderMapLabels(main, await window.Admin.api.get("/map-labels/admin"));
  } catch (error) {
    main.replaceChildren(
      element("div", { className: "admin-error", role: "alert", textContent: `Failed to load map labels: ${error.message}` }),
    );
  }
}

const main = document.getElementById("map-labels-content");
if (main) boot(main);
