/**
 * Admin timeline unplaced records.
 *
 * A record with no period is not on either timeline. This lists those records
 * (GET /timeline/admin?unplaced=1, api/routes/timeline.js) behind the toolbar
 * button, and opens the edit panel for the one chosen. timeline-events.js
 * reads `getById` so that the panel can show such a record, and calls `remove`
 * after a save gives it a period.
 *
 * Markup: #timeline-unplaced-panel in admin/diagrams/timeline.html, which calls
 * `init` and, once signed in, `load`. Needs `Admin.api`, `AdminTimelineEvents`
 * and `showToast` (admin-toasts.js).
 *
 * @module admin-timeline/timeline-unplaced
 */

window.AdminTimelineUnplaced = {};

(function () {
  var Unplaced = window.AdminTimelineUnplaced;

  /** The most rows drawn at once; the search narrows the rest. */
  var ROW_LIMIT = 50;

  /** @type {Array<Object>} */
  var records = [];

  function byId(id) {
    return document.getElementById(id);
  }

  /**
   * The records that match the chosen category and title text. An empty choice
   * matches every record.
   *
   * @param {Array<{title: string, gospel_category: ?string}>} list
   * @param {{category: string, text: string}} filter
   * @returns {Array<Object>}
   */
  Unplaced.filterRecords = function (list, filter) {
    var wanted = filter.text.trim().toLowerCase();
    return list.filter(function (record) {
      return (
        (!filter.category || record.gospel_category === filter.category) &&
        (record.title || "").toLowerCase().indexOf(wanted) !== -1
      );
    });
  };

  /**
   * Wire the button and the two filters.
   *
   * @returns {void}
   */
  Unplaced.init = function () {
    var button = byId("timeline-unplaced-btn");
    var panel = byId("timeline-unplaced-panel");
    if (!button || !panel) {
      console.warn("AdminTimelineUnplaced.init: the button or the panel is missing");
      return;
    }
    button.addEventListener("click", function () {
      setOpen(panel.hidden);
    });
    byId("timeline-unplaced-close").addEventListener("click", function () {
      setOpen(false);
    });
    byId("timeline-unplaced-search").addEventListener("input", Unplaced.render);
    byId("timeline-unplaced-category").addEventListener("change", Unplaced.render);
  };

  function setOpen(open) {
    byId("timeline-unplaced-panel").hidden = !open;
    byId("timeline-unplaced-btn").setAttribute("aria-expanded", String(open));
  }

  /**
   * Fetch the records with no period and show their number on the button.
   *
   * @returns {Promise<void>}
   */
  Unplaced.load = async function () {
    try {
      records = await Admin.api.get("/timeline/admin?unplaced=1");
    } catch (err) {
      console.error("Failed to load unplaced records:", err);
      records = [];
      if (typeof window.showToast === "function") {
        window.showToast("Failed to load the unplaced records.", "error", { details: err.message });
      }
      byId("timeline-unplaced-btn").textContent = "Unplaced (?)";
      byId("timeline-unplaced-status").textContent = "Failed to load. Refresh the page.";
      return;
    }
    fillCategories();
    Unplaced.render();
  };

  function fillCategories() {
    var select = byId("timeline-unplaced-category");
    var categories = records
      .map(function (record) { return record.gospel_category; })
      .filter(function (category, i, all) { return category && all.indexOf(category) === i; })
      .sort();
    categories.forEach(function (category) {
      var option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      select.appendChild(option);
    });
  }

  /**
   * Draw the rows that match the filters, and the count on the button.
   *
   * @returns {void}
   */
  Unplaced.render = function () {
    byId("timeline-unplaced-btn").textContent = "Unplaced (" + records.length + ")";

    var matched = Unplaced.filterRecords(records, {
      category: byId("timeline-unplaced-category").value,
      text: byId("timeline-unplaced-search").value,
    });
    var status = matched.length + " of " + records.length + " records";
    if (matched.length > ROW_LIMIT) status += ". First " + ROW_LIMIT + " shown; type to narrow.";
    byId("timeline-unplaced-status").textContent = status;

    byId("timeline-unplaced-list").replaceChildren.apply(
      byId("timeline-unplaced-list"),
      matched.slice(0, ROW_LIMIT).map(createRow),
    );
  };

  function createRow(record) {
    var item = document.createElement("li");
    var button = document.createElement("button");
    button.type = "button";
    button.className = "admin-timeline-unplaced__row";
    button.textContent = record.title + (record.published_draft === 0 ? " (draft)" : "");
    button.addEventListener("click", function () {
      setOpen(false);
      window.AdminTimelineEvents.selectEvent(record.id);
    });
    item.appendChild(button);
    return item;
  }

  /**
   * @param {number} id - evidence id
   * @returns {Object|undefined} the unplaced record
   */
  Unplaced.getById = function (id) {
    return records.find(function (record) { return record.id === id; });
  };

  /**
   * Drop a record that now has a period.
   *
   * @param {number} id - evidence id
   * @returns {void}
   */
  Unplaced.remove = function (id) {
    records = records.filter(function (record) { return record.id !== id; });
    Unplaced.render();
  };
})();
