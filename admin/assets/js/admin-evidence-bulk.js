/**
 * The bulk evidence screen (admin/evidence/bulk.html): find records with gaps
 * and change many at once.
 *
 * A change of record fields goes to POST /evidence/batch as a preview first,
 * and is saved only on Apply. A map pin is outside that transaction and is
 * saved one by one through PUT /maps/places/:id. Publish, Unpublish and Delete
 * act at once, after a confirm dialog.
 *
 * It reads the classic-script globals `Admin`, `AdminHttp` and
 * `Admin.timelineTaxonomy`, so the page loads those scripts first.
 *
 * @module admin-evidence-bulk
 */

import { LIST_LABELS } from "./admin-resource-lists-field.js";

// The most changes that the batch route takes in one call.
const MAX_BATCH = 100;

// The gospel categories of the two evidence editors.
const CATEGORIES = {
  theme: "Theme",
  events: "Events",
  parables: "Parables",
  sermons: "Sermons",
  aphorisms: "Aphorisms",
  discourses: "Discourses",
  people: "People",
  objects: "Objects",
  places: "Places",
  miracles: "Miracles",
  "ot-predictions": "Old Testament Predictions",
  "spiritual-entities": "Spiritual Entities",
};

// The fields of an export. The description is left out, and so are the picture's
// alt text and caption: the list holds the picture's own values where the record
// has none, so an import would copy them into the record.
const EXPORT_FIELDS = [
  "title", "slug", "gospel_category", "timeline_era", "timeline_period",
  "map_location", "primary_verse", "secondary_verse", "metadata_keywords",
];

export const GAPS = {
  all: { label: "All", test: () => true },
  category: { label: "No category", test: (record) => !record.gospel_category },
  era: { label: "No era", test: (record) => !record.timeline_era },
  verse: { label: "No verse", test: (record) => !record.primary_verse },
  pin: { label: "No pin", test: (record, pinnable) => pinnable.includes(record.gospel_category) && !record.has_pin },
  source: { label: "No source", test: (record) => !record.source_count },
  alt: { label: "No alt text", test: (record) => Boolean(record.image) && !record.image_alt },
  draft: { label: "Drafts", test: (record) => !record.published_draft },
};

/**
 * @param {object[]} records - Rows of GET /evidence/admin.
 * @returns {{changes: object[]}} A file that "Import changes" takes back.
 */
export function buildExport(records) {
  return {
    changes: records.map((record) => ({
      id: record.id,
      version_update: record.version_update,
      set: Object.fromEntries(EXPORT_FIELDS.map((field) => [field, record[field]])),
    })),
  };
}

/**
 * @param {string} text - A JSON file with `changes`, `pins` or both.
 * @returns {{changes: object[], pins: object[]}}
 * @throws {Error} With a message for the admin.
 */
export function parseImport(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  const { changes = [], pins = [] } = file ?? {};
  if (!Array.isArray(changes) || !Array.isArray(pins) || changes.length + pins.length === 0) {
    throw new Error('The file needs a "changes" or a "pins" list.');
  }
  return { changes, pins };
}

/** The change that sets an era, which also clears a period of another era. */
export function eraChange(record, era, periodsOfEra) {
  const set = { timeline_era: era };
  if (record.timeline_period && !periodsOfEra.some((period) => period.value === record.timeline_period)) {
    set.timeline_period = null;
  }
  return { id: record.id, version_update: record.version_update, set };
}

/**
 * Ask the server what the changes would do. It saves nothing.
 *
 * @param {{changes: object[], pins: object[]}} request
 * @param {function(object): Promise<object>} postBatch
 * @returns {Promise<{records: object[], changes: object[], pins: object[]}>}
 *   `changes` holds only those that change something.
 */
export async function preview({ changes, pins }, postBatch) {
  if (changes.length > MAX_BATCH) throw new Error(`Choose ${MAX_BATCH} records or fewer at a time.`);
  const answer = changes.length ? await postBatch({ dry_run: true, changes }) : { records: [] };
  const records = answer.records.filter((record) => Object.keys(record.changes).length);
  const changed = new Set(records.map((record) => record.id));
  return { records, changes: changes.filter((change) => changed.has(change.id)), pins };
}

/**
 * Save a previewed change: the record fields all together, then each pin.
 *
 * @param {{changes: object[], pins: object[]}} review - From `preview`.
 * @param {function(object): Promise<object>} postBatch
 * @param {function(string, object): Promise<object>} put
 * @returns {Promise<{saved: number, pinsSaved: number, pinFailures: string[]}>}
 */
export async function apply({ changes, pins }, postBatch, put) {
  const saved = changes.length ? (await postBatch({ dry_run: false, changes })).saved.length : 0;
  const pinFailures = [];
  for (const { id, ...pin } of pins) {
    try {
      await put(`/maps/places/${id}`, pin);
    } catch (error) {
      console.warn(`admin-evidence-bulk: the pin of record ${id} was not saved`, error);
      pinFailures.push(`Record ${id}: ${error.message}`);
    }
  }
  return { saved, pinsSaved: pins.length - pinFailures.length, pinFailures };
}

// Admin.api drops the record id of an error, and a batch refusal is no use
// without it.
async function postBatch(body) {
  const response = await AdminHttp.postJson(`${Admin.api.BASE}/evidence/batch`, body);
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    const { message = `Request failed (${response.status})`, context = {} } = answer.error ?? {};
    const where = [context.id && `record ${context.id}`, context.field && `field ${context.field}`].filter(Boolean);
    throw new Error(where.length ? `${message} (${where.join(", ")})` : message);
  }
  if (response.headers.get("X-Public-Page") === "failed") {
    window.showToast?.("The change is saved, but a public page was not updated.", "error");
  }
  return answer;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, onClick, variant = "secondary") {
  const node = element("button", `admin-btn admin-btn--sm admin-btn--${variant}`, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

function select(label, options) {
  const node = element("select", "admin-select evidence-bulk__select");
  node.setAttribute("aria-label", label);
  for (const [value, text] of [["", label], ...options]) {
    const option = element("option", "", text);
    option.value = value;
    node.append(option);
  }
  return node;
}

const shown = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  return Array.isArray(value) ? value.join(", ") || "—" : String(value);
};

/**
 * Draw the screen into `main`.
 *
 * @param {HTMLElement} main
 * @returns {Promise<void>}
 */
export async function mountEvidenceBulk(main) {
  let records = [];
  let pinnable = [];
  let gap = "all";
  const selected = new Set();

  const chips = element("div", "admin-bulk-actions");
  const actions = element("div", "admin-bulk-actions");
  const status = element("div", "evidence-bulk__status");
  status.setAttribute("role", "status");
  const review = element("div");
  const table = element("table", "admin-table");
  const wrapper = element("div", "admin-table-wrapper");
  wrapper.append(table);
  main.replaceChildren(chips, actions, status, review, wrapper);

  const say = (message) => {
    status.textContent = message;
  };
  const fail = (message) => {
    say(message);
    window.showToast?.(message, "error");
  };
  const visible = () => records.filter((record) => GAPS[gap].test(record, pinnable));
  const chosen = () => records.filter((record) => selected.has(record.id));

  async function load() {
    records = await Admin.api.get("/evidence/admin");
    if (records.length) {
      // The server says which categories take a pin.
      pinnable = (await Admin.api.get(`/maps/places/${records[0].id}`)).pinnable_categories;
    }
    selected.clear();
    draw();
  }

  // After a save, a failed reload must not read as a failed save.
  async function reload() {
    try {
      await load();
    } catch (error) {
      console.warn("admin-evidence-bulk: reload failed", error);
      window.showToast?.(`The list is out of date. Reload the page. ${error.message}`, "error");
    }
  }

  function draw() {
    chips.replaceChildren(...Object.entries(GAPS).map(([key, { label, test }]) => {
      const count = records.filter((record) => test(record, pinnable)).length;
      const chip = button(`${label} (${count})`, () => {
        gap = key;
        // A hidden row must never stay selected for Delete.
        selected.clear();
        draw();
      }, key === gap ? "primary" : "ghost");
      chip.setAttribute("aria-pressed", String(key === gap));
      return chip;
    }));

    const head = element("tr");
    const all = element("input");
    all.type = "checkbox";
    all.setAttribute("aria-label", "Select all shown");
    all.addEventListener("change", () => {
      for (const record of visible()) {
        if (all.checked) selected.add(record.id);
        else selected.delete(record.id);
      }
      draw();
    });
    all.checked = visible().length > 0 && visible().every((record) => selected.has(record.id));
    const first = element("th", "admin-check-cell");
    first.append(all);
    head.append(first);
    for (const label of ["Title", "Category", "Era", "Verse", "Pin", "Sources", "Status"]) {
      head.append(element("th", "", label));
    }
    const body = element("tbody");
    for (const record of visible()) {
      const row = element("tr");
      const box = element("input");
      box.type = "checkbox";
      box.checked = selected.has(record.id);
      box.setAttribute("aria-label", `Select ${record.title}`);
      box.addEventListener("change", () => {
        if (box.checked) selected.add(record.id);
        else selected.delete(record.id);
        say(`${selected.size} selected`);
      });
      const cell = element("td", "admin-check-cell");
      cell.append(box);
      const link = element("a", "", record.title || record.slug);
      link.href = `edit-[id].html?id=${record.id}`;
      const title = element("td");
      title.append(link);
      const badge = element("td");
      badge.append(Admin.statusBadge(record.published_draft));
      const pin = record.has_pin ? "Set" : pinnable.includes(record.gospel_category) ? "None" : "—";
      row.append(
        cell,
        title,
        element("td", "", CATEGORIES[record.gospel_category] ?? "—"),
        element("td", "", shown(Admin.timelineTaxonomy.ERAS.find((era) => era.value === record.timeline_era)?.label)),
        element("td", "", shown(record.primary_verse)),
        element("td", "", pin),
        element("td", "", String(record.source_count)),
        badge,
      );
      body.append(row);
    }
    const header = element("thead");
    header.append(head);
    table.replaceChildren(header, body);
    say(`${selected.size} selected`);
  }

  function closeReview() {
    review.replaceChildren();
  }

  async function showReview(request) {
    closeReview();
    say("Checking…");
    let result;
    try {
      result = await preview(request, postBatch);
    } catch (error) {
      console.warn("admin-evidence-bulk: preview failed", error);
      return fail(error.message);
    }
    if (!result.records.length && !result.pins.length) return say("Nothing would change.");
    say("Nothing is saved yet. Check the changes, then choose Apply.");

    const card = element("div", "evidence-bulk__review");
    card.append(element("h2", "evidence-bulk__review-title", "Review changes"));
    const list = element("table", "admin-table");
    const rowOf = (tag, cells) => {
      const row = element("tr");
      row.append(...cells.map((text) => element(tag, "", text)));
      return row;
    };
    const header = element("thead");
    header.append(rowOf("th", ["Record", "Field", "Old", "New"]));
    const body = element("tbody");
    list.append(header, body);
    const add = (...cells) => body.append(rowOf("td", cells));
    for (const record of result.records) {
      for (const [field, { from, to }] of Object.entries(record.changes)) {
        add(record.title, field.replaceAll("_", " "), shown(from), shown(to));
      }
    }
    for (const pin of result.pins) {
      const title = records.find((record) => record.id === pin.id)?.title ?? `Record ${pin.id}`;
      add(title, "map pin (saved one by one)", "—", `${pin.lat}, ${pin.lng}`);
    }

    const applyButton = button("Apply", async () => {
      applyButton.disabled = true;
      let done;
      try {
        done = await apply(result, postBatch, (path, body) => Admin.api.put(path, body));
      } catch (error) {
        console.warn("admin-evidence-bulk: apply failed", error);
        applyButton.disabled = false;
        return fail(`Nothing was saved. ${error.message}`);
      }
      closeReview();
      await reload();
      const pins = result.pins.length ? ` ${done.pinsSaved} pin(s) saved.` : "";
      if (done.pinFailures.length) return fail(`${done.saved} record(s) saved.${pins} ${done.pinFailures.join(" ")}`);
      say(`${done.saved} record(s) saved.${pins}`);
    }, "primary");
    const bar = element("div", "admin-bulk-actions");
    bar.append(applyButton, button("Cancel", () => {
      closeReview();
      say("Cancelled. Nothing was saved.");
    }, "ghost"));
    card.append(list, bar);
    review.replaceChildren(card);
  }

  // Preview the change that `make` builds for each selected record.
  function change(make) {
    if (!selected.size) return fail("No records are selected.");
    return showReview({ changes: chosen().map(make), pins: [] });
  }

  async function act(verb, run, question) {
    const list = chosen();
    if (!list.length) return fail("No records are selected.");
    if (!confirm(question.replace("{n}", list.length))) return;
    closeReview();
    const failures = [];
    for (const [index, record] of list.entries()) {
      say(`${verb}… ${index + 1} of ${list.length}`);
      try {
        await run(record.id);
      } catch (error) {
        console.warn(`admin-evidence-bulk: ${verb} failed for record ${record.id}`, error);
        failures.push(`${record.title}: ${error.message}`);
      }
    }
    await reload();
    if (failures.length) return fail(`${failures.length} of ${list.length} failed. ${failures.join(" ")}`);
    say(`Done: ${list.length} record(s).`);
  }

  const base = (record) => ({ id: record.id, version_update: record.version_update });

  const category = select("Set category…", Object.entries(CATEGORIES));
  category.addEventListener("change", () => {
    const value = category.value;
    category.value = "";
    if (value) change((record) => ({ ...base(record), set: { gospel_category: value } }));
  });
  const era = select("Set era…", Admin.timelineTaxonomy.ERAS.map(({ value, label }) => [value, label]));
  era.addEventListener("change", () => {
    const value = era.value;
    era.value = "";
    if (value) change((record) => eraChange(record, value, Admin.timelineTaxonomy.getPeriodsForEra(value)));
  });
  const list = select("Add to list…", Object.entries(LIST_LABELS));
  list.addEventListener("change", () => {
    const value = list.value;
    list.value = "";
    if (value) change((record) => ({ ...base(record), add: { resource_list_keys: [value] } }));
  });

  const picker = element("input");
  picker.type = "file";
  picker.accept = "application/json,.json";
  picker.hidden = true;
  picker.addEventListener("change", async () => {
    const [file] = picker.files;
    picker.value = "";
    if (!file) return;
    try {
      await showReview(parseImport(await file.text()));
    } catch (error) {
      console.warn("admin-evidence-bulk: import failed", error);
      fail(error.message);
    }
  });

  function exportSelected() {
    if (!selected.size) return fail("No records are selected.");
    const blob = new Blob([JSON.stringify(buildExport(chosen()), null, 2)], { type: "application/json" });
    const link = element("a");
    link.href = URL.createObjectURL(blob);
    link.download = "evidence-changes.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  actions.append(
    category,
    era,
    list,
    button("Publish", () => act("Publishing", (id) => Admin.publishItem("evidence", id), "Publish {n} selected records?")),
    button("Unpublish", () => act("Unpublishing", (id) => Admin.unpublishItem("evidence", id), "Unpublish {n} selected records?")),
    button("Export selected (JSON)", exportSelected),
    button("Import changes", () => picker.click()),
    picker,
    button("Delete", () => act("Deleting", (id) => Admin.api.del(`/evidence/${id}`), "PERMANENTLY DELETE {n} evidence records? This cannot be undone!"), "danger"),
  );

  try {
    await load();
  } catch (error) {
    console.warn("admin-evidence-bulk: load failed", error);
    const box = element("div", "admin-error", `Failed to load evidence: ${error.message}`);
    box.setAttribute("role", "alert");
    main.replaceChildren(box);
  }
}
