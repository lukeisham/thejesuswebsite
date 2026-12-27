// Draws admin/performance.html from GET /performance (api/routes/performance.js),
// which names the keys read here. A classic script, so it publishes one global,
// and node --test loads it through module.exports.

var AdminPerformance = {};

// LCP reads best in seconds, INP in milliseconds, CLS has no unit.
AdminPerformance.format = function (key, value) {
  if (value === null || value === undefined) return "—";
  if (key === "lcp") return (value / 1000).toFixed(2) + " s";
  if (key === "inp") return Math.round(value) + " ms";
  return value.toFixed(3);
};

function verdict(pass) {
  if (pass === null) return "No data";
  return pass ? "Pass" : "Fail";
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function summary(metrics) {
  const grid = element("div", "admin-card-grid");
  for (const metric of metrics) {
    const card = element("div", "admin-card admin-card--stat");
    card.appendChild(element("div", "admin-card__stat-value", AdminPerformance.format(metric.key, metric.value)));
    card.appendChild(element("div", "admin-card__stat-label", metric.label));
    const limit = AdminPerformance.format(metric.key, metric.limit);
    card.appendChild(element("p", "admin-text--muted", verdict(metric.pass) + " · limit " + limit + " · " + metric.samples + " samples"));
    grid.appendChild(card);
  }
  return grid;
}

function pageTable(metrics, pages) {
  const wrapper = element("div", "admin-table-wrapper");
  const table = element("table", "admin-table");
  const head = element("tr");
  for (const label of ["Page", "Loads", ...metrics.map((metric) => metric.label)]) {
    head.appendChild(element("th", "", label));
  }
  const thead = element("thead");
  thead.appendChild(head);
  table.appendChild(thead);
  const body = element("tbody");
  for (const page of pages) {
    const row = element("tr");
    row.appendChild(element("td", "", page.page));
    row.appendChild(element("td", "", String(page.loads)));
    for (const { key } of metrics) {
      const text = AdminPerformance.format(key, page[key].value);
      row.appendChild(element("td", "", page[key].pass === false ? text + " (fail)" : text));
    }
    body.appendChild(row);
  }
  table.appendChild(body);
  wrapper.appendChild(table);
  return wrapper;
}

/**
 * Fetch the report and draw it, or its empty or error state.
 * @param {HTMLElement} container
 * @returns {Promise<void>}
 */
AdminPerformance.render = async function (container) {
  try {
    const report = await Admin.api.get("/performance");
    container.textContent = "";
    if (report.pages.length === 0) {
      container.appendChild(element("p", "admin-text--muted", "No speed measurements in the last " + report.days + " days."));
      return;
    }
    container.appendChild(element("p", "admin-text--muted", "Last " + report.days + " days. 75% of page loads were at or below each value."));
    container.appendChild(summary(report.metrics));
    container.appendChild(pageTable(report.metrics, report.pages));
  } catch (error) {
    container.textContent = "";
    const message = element("div", "admin-error", error.message);
    message.setAttribute("role", "alert");
    container.appendChild(message);
  }
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminPerformance;
} else {
  document.addEventListener("DOMContentLoaded", async function () {
    AdminLayout.injectSidebar(document.querySelector(".admin-shell"), "performance");
    const container = document.getElementById("performance-content");
    if (!(await AdminAuth.requireSession())) {
      container.textContent = "Unable to verify session. Please check your connection and try again.";
      return;
    }
    AdminPerformance.render(container);
  });
}
