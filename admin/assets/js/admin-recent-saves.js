// The "Recent saves" table on the Settings page. The page fires `settings:ready`
// with the element to fill. Reads the global Admin (admin.js). Server text goes
// in through textContent (JS-6).

const HEADINGS = ["Record", "Type", "Created by", "Last saved by", "Saved"];

function element(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

/**
 * The cell texts for one row of GET /record-saves/admin. The server sends
 * SQLite UTC time with no zone, so the zone is added before it is read.
 *
 * @param {{ record_type: string, record_id: number, title: string|null, created_by: string|null, updated_by: string, updated_at: string }} save
 * @returns {string[]}
 */
export function saveCells(save) {
  return [
    save.title || `#${save.record_id}`,
    save.record_type.replaceAll("-", " "),
    save.created_by || "Not recorded",
    save.updated_by,
    new Date(`${save.updated_at.replace(" ", "T")}Z`).toLocaleString(),
  ];
}

function tableRow(tag, texts) {
  const row = document.createElement("tr");
  for (const text of texts) row.appendChild(element(tag, "", text));
  return row;
}

/**
 * @param {HTMLElement} container
 * @returns {Promise<void>}
 */
export async function initRecentSaves(container) {
  container.appendChild(element("h2", "admin-section-heading", "Recent saves"));
  const status = element("p", "admin-section-desc", "Loading saves…");
  status.setAttribute("role", "status");
  container.appendChild(status);

  try {
    const saves = await Admin.api.get("/record-saves/admin");
    if (!saves.length) {
      status.textContent = "No saves yet.";
      return;
    }
    status.textContent = `The ${saves.length} records saved most recently.`;
    const table = element("table", "admin-table");
    const head = document.createElement("thead");
    head.appendChild(tableRow("th", HEADINGS));
    const body = document.createElement("tbody");
    for (const save of saves) body.appendChild(tableRow("td", saveCells(save)));
    table.appendChild(head);
    table.appendChild(body);
    container.appendChild(table);
  } catch (error) {
    status.textContent = `Failed to load saves: ${error.message}`;
  }
}

document.addEventListener("settings:ready", (event) => initRecentSaves(event.detail));
