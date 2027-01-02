// The content overview of admin/index.html: recent changes, then all content with
// drafts first, under search, type and status filters. TYPE_LABELS,
// contentItemUrl and dashboardSections are on window.AdminDashboard for
// admin/tests/dashboard.test.js.

window.AdminDashboard = {};

// The keys are the `type` values of CONTENT_ENTITIES in
// api/models/content.model.js. A missing one shows raw and links nowhere.
var TYPE_LABELS = {
    evidence: "Evidence",
    essays: "Essay",
    responses: "Response",
    historiography: "Historiography",
    "blog-posts": "Blog Post",
    collections: "Collection",
    sites: "Site",
    witnesses: "Witness",
    apologetics: "Apologetics",
    "world-events": "World Event",
    "timeline-data": "Timeline Data",
    resources: "Resource",
    "popular-challenges": "Popular Challenge",
    "academic-challenges": "Academic Challenge",
};

function contentItemUrl(item) {
    switch (item.type) {
        case "evidence":
            return "evidence/edit-[id].html?id=" + item.id;
        case "essays":
            return "essays/edit-[id].html?id=" + item.id;
        case "responses":
            return "debate/edit-[id].html?id=" + item.id;
        case "historiography":
            return "historiography/edit-[id].html?id=" + item.id;
        case "blog-posts":
            return "blog/edit-[id].html?id=" + item.id;
        case "popular-challenges":
            return (
                "debate/popular-challenges/edit-[id].html?id=" + item.id
            );
        case "academic-challenges":
            return (
                "debate/academic-challenges/edit-[id].html?id=" + item.id
            );
        case "witnesses":
        case "apologetics":
        case "world-events":
        case "timeline-data":
            return item.type + "/edit-[id].html?id=" + item.id;
        case "sites":
            return "sites/index.html";
        case "collections":
            return "collections/index.html";
        case "resources":
            return "resources/" + (item.list_key || "") + ".html";
        default:
            return "#";
    }
}

var RECENT_COUNT = 10;

/**
 * The titled tables of the unfiltered Dashboard, and the one table of a
 * filtered one. `items` arrive newest change first from GET /content, and both
 * keep that order within drafts and within published rows.
 *
 * @param {Array<{published_draft: number, updated_at: ?string}>} items
 * @param {boolean} filtered
 * @returns {Array<{title: ?string, items: Array<object>}>}
 */
function dashboardSections(items, filtered) {
    // The sort is stable, so it moves drafts up and leaves the dates in order.
    var draftsFirst = items.slice().sort(function (a, b) {
        return Number(a.published_draft) - Number(b.published_draft);
    });
    if (filtered) return [{ title: null, items: draftsFirst }];
    // Some record types store no change date, so they are never "recent".
    var recent = items.filter(function (item) {
        return item.updated_at;
    }).slice(0, RECENT_COUNT);
    var sections = [{ title: "All content, drafts first", items: draftsFirst }];
    if (recent.length) sections.unshift({ title: "Recent changes", items: recent });
    return sections;
}

window.AdminDashboard.dashboardSections = dashboardSections;
window.AdminDashboard.TYPE_LABELS = TYPE_LABELS;
window.AdminDashboard.contentItemUrl = contentItemUrl;

document.addEventListener("DOMContentLoaded", async function () {
    AdminLayout.injectSidebar(document.querySelector(".admin-shell"), "dashboard");
    var main = document.getElementById("dashboard-content");

    var ok = await AdminAuth.requireSession();
    if (!ok) {
        main.innerHTML =
            '<div class="admin-error" role="alert">Unable to verify session. Please check your connection and try again.</div>';
        return;
    }

    try {
        var data = await Admin.api.get("/content");
        main.innerHTML = "";

        if (!Array.isArray(data) || data.length === 0) {
            var emptyEl = document.createElement("div");
            emptyEl.className = "admin-empty";
            emptyEl.setAttribute("role", "status");
            emptyEl.textContent = "No content records found.";
            main.appendChild(emptyEl);
            return;
        }


        var filterBar = document.createElement("div");
        filterBar.className = "admin-dashboard-filters";

        var searchDiv = document.createElement("div");
        searchDiv.className = "admin-form-group";
        var searchLabel = document.createElement("label");
        searchLabel.className = "admin-form-group__label";
        searchLabel.setAttribute("for", "filter-search");
        searchLabel.textContent = "Search";
        var searchInput = document.createElement("input");
        searchInput.type = "text";
        searchInput.className = "admin-input";
        searchInput.id = "filter-search";
        searchInput.spellcheck = false;
        searchInput.placeholder = "Title or unique ID…";
        searchDiv.appendChild(searchLabel);
        searchDiv.appendChild(searchInput);
        filterBar.appendChild(searchDiv);

        var modeDiv = document.createElement("div");
        modeDiv.className = "admin-form-group";
        var modeLabel = document.createElement("label");
        modeLabel.className = "admin-form-group__label";
        modeLabel.setAttribute("for", "filter-mode");
        modeLabel.textContent = "Match";
        var modeSelect = document.createElement("select");
        modeSelect.className = "admin-select";
        modeSelect.id = "filter-mode";
        modeSelect.innerHTML =
            '<option value="fuzzy">Fuzzy</option>' +
            '<option value="exact">Exact</option>';
        modeSelect.value = "fuzzy";
        modeDiv.appendChild(modeLabel);
        modeDiv.appendChild(modeSelect);
        filterBar.appendChild(modeDiv);

        var types = [];
        var seenTypes = {};
        data.forEach(function (item) {
            if (!seenTypes[item.type]) {
                seenTypes[item.type] = true;
                types.push(item.type);
            }
        });
        types.sort();

        var typeDiv = document.createElement("div");
        typeDiv.className = "admin-form-group";
        var typeLabel = document.createElement("label");
        typeLabel.className = "admin-form-group__label";
        typeLabel.setAttribute("for", "filter-type");
        typeLabel.textContent = "Type";
        var typeSelect = document.createElement("select");
        typeSelect.className = "admin-select";
        typeSelect.id = "filter-type";
        var allTypesOption = document.createElement("option");
        allTypesOption.value = "";
        allTypesOption.textContent = "All Types";
        typeSelect.appendChild(allTypesOption);
        types.forEach(function (t) {
            var typeOption = document.createElement("option");
            typeOption.value = t;
            typeOption.textContent = TYPE_LABELS[t] || t;
            typeSelect.appendChild(typeOption);
        });
        typeDiv.appendChild(typeLabel);
        typeDiv.appendChild(typeSelect);
        filterBar.appendChild(typeDiv);

        var statusDiv = document.createElement("div");
        statusDiv.className = "admin-form-group";
        var statusLabel = document.createElement("label");
        statusLabel.className = "admin-form-group__label";
        statusLabel.setAttribute("for", "filter-status");
        statusLabel.textContent = "Status";
        var statusSelect = document.createElement("select");
        statusSelect.className = "admin-select";
        statusSelect.id = "filter-status";
        statusSelect.innerHTML =
            '<option value="">All</option>' +
            '<option value="1">Published</option>' +
            '<option value="0">Draft</option>';
        statusDiv.appendChild(statusLabel);
        statusDiv.appendChild(statusSelect);
        filterBar.appendChild(statusDiv);

        main.appendChild(filterBar);


        var wrapper = document.createElement("div");

        function buildTable(items) {
            var table = document.createElement("table");
            table.className = "admin-table";

            var thead = document.createElement("thead");
            var hRow = document.createElement("tr");
            ["ID", "Type", "Title", "Status", "Updated"].forEach(function (
                label,
            ) {
                var th = document.createElement("th");
                th.textContent = label;
                hRow.appendChild(th);
            });
            thead.appendChild(hRow);
            table.appendChild(thead);

            var tbody = document.createElement("tbody");

            items.forEach(function (item) {
                var tr = document.createElement("tr");

                // Each record type numbers from 1, so an ID names a record only
                // with the Type beside it.
                var tdId = document.createElement("td");
                tdId.textContent = item.id;
                tr.appendChild(tdId);

                var tdType = document.createElement("td");
                var label = TYPE_LABELS[item.type] || item.type;
                tdType.appendChild(Admin.typeBadge(label));
                tr.appendChild(tdType);

                var tdTitle = document.createElement("td");
                var link = document.createElement("a");
                link.href = contentItemUrl(item);
                link.textContent =
                    item.title || item.slug || "(untitled)";
                link.className = "admin-list-link";
                tdTitle.appendChild(link);
                tr.appendChild(tdTitle);

                var tdStatus = document.createElement("td");
                tdStatus.appendChild(
                    Admin.statusBadge(item.published_draft),
                );
                tr.appendChild(tdStatus);

                var tdUpdated = document.createElement("td");
                tdUpdated.textContent = Admin.formatDate(
                    item.updated_at,
                );
                tr.appendChild(tdUpdated);

                tbody.appendChild(tr);
            });

            table.appendChild(tbody);
            var scroller = document.createElement("div");
            scroller.className = "admin-table-wrapper";
            scroller.appendChild(table);
            return scroller;
        }

        function render(items, filtered) {
            wrapper.innerHTML = "";

            if (items.length === 0) {
                var emptyMsg = document.createElement("div");
                emptyMsg.className = "admin-empty";
                emptyMsg.setAttribute("role", "status");
                emptyMsg.textContent =
                    "No records match the current filters.";
                wrapper.appendChild(emptyMsg);
                return;
            }

            dashboardSections(items, filtered).forEach(function (section) {
                var block = document.createElement("section");
                block.className = "admin-dashboard-section";
                if (section.title) {
                    var heading = document.createElement("h2");
                    heading.className = "admin-section-title";
                    heading.textContent = section.title;
                    block.appendChild(heading);
                }
                block.appendChild(buildTable(section.items));
                wrapper.appendChild(block);
            });
        }

        render(data, false);
        main.appendChild(wrapper);


        // The "type:id" of each record that the server matched; null shows all.
        // The API does the matching, so titles here forgive the same typos as the
        // site search.
        var matches = null;
        var latestSearch = 0;
        var searchTimer = null;

        async function runSearch() {
            var request = ++latestSearch;
            var term = searchInput.value.trim();
            if (!term) {
                matches = null;
                applyFilters();
                return;
            }
            try {
                var found = await Admin.api.get(
                    "/content?search=" + encodeURIComponent(term) +
                        "&mode=" + encodeURIComponent(modeSelect.value),
                );
                if (request !== latestSearch) return;
                matches = new Set(
                    found.map(function (item) {
                        return item.type + ":" + item.id;
                    }),
                );
                applyFilters();
            } catch (err) {
                if (request !== latestSearch) return;
                console.warn("dashboard: GET /content search failed:", err);
                wrapper.textContent = "Search failed: " + err.message;
            }
        }

        function applyFilters() {
            var typeVal = typeSelect.value;
            var statusVal = statusSelect.value;

            var shown = data.filter(function (item) {
                if (matches && !matches.has(item.type + ":" + item.id)) {
                    return false;
                }
                if (typeVal && item.type !== typeVal) {
                    return false;
                }
                if (statusVal !== "") {
                    if (
                        Number(item.published_draft) !==
                        Number(statusVal)
                    ) {
                        return false;
                    }
                }
                return true;
            });

            render(shown, Boolean(matches || typeVal || statusVal !== ""));
        }

        searchInput.addEventListener("input", function () {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(runSearch, 200);
        });
        modeSelect.addEventListener("change", runSearch);
        typeSelect.addEventListener("change", applyFilters);
        statusSelect.addEventListener("change", applyFilters);
    } catch (err) {
        // textContent, not innerHTML: err.message can carry markup from the server (JS-6).
        var errorEl = document.createElement("div");
        errorEl.className = "admin-error";
        errorEl.setAttribute("role", "alert");
        errorEl.textContent = err.message;
        main.innerHTML = "";
        main.appendChild(errorEl);
    }
});
