/**
 * The one record list of the admin: search, status and field filters, Edit,
 * Publish and Delete. A page supplies only data-list on <body>; its row in
 * admin-list-kinds.js, loaded first, describes the list. Search goes through
 * GET /content, so it forgives the same typos as the dashboard. State changes
 * go through /publish/<key>/:id. The DOM is built with element factories,
 * never innerHTML with API data (JS-6).
 */

"use strict";

(function () {
  const SEARCH_DELAY_MS = 200;

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  const button = (textContent, style, onclick) =>
    el("button", { type: "button", className: `admin-btn admin-btn--sm admin-btn--${style}`, textContent, onclick });

  const group = (label, control) =>
    el("div", { className: "admin-form-group" },
      el("label", { className: "admin-form-group__label", htmlFor: control.id, textContent: label }),
      control);

  const option = (value, textContent) => el("option", { value, textContent });

  function createList(key, kind, main) {
    let records = [];
    let found = new Map();
    let matches = null;
    let latestSearch = 0;
    let timer;

    const error = el("div", { className: "admin-error", role: "alert", hidden: true });
    const loading = el("div", { className: "admin-loading", role: "status", textContent: `Loading ${kind.plural.toLowerCase()}…` });
    const search = el("input", {
      type: "search", id: "list-search", className: "admin-input", spellcheck: false,
      placeholder: "Search by title…", oninput: () => { clearTimeout(timer); timer = setTimeout(runSearch, SEARCH_DELAY_MS); },
    });
    const status = el("select", { id: "list-status", className: "admin-select", onchange: draw },
      option("", "All"), option("1", "Published"), option("0", "Draft"));
    const filters = (kind.filters ?? []).map((filter) => ({
      ...filter,
      select: el("select", { id: `list-filter-${filter.field}`, className: "admin-select", onchange: draw },
        option("", "All")),
    }));
    const clear = button("Clear", "ghost", () => {
      for (const control of [search, status, ...filters.map((f) => f.select)]) control.value = "";
      latestSearch += 1;
      matches = null;
      draw();
    });
    const bar = el("div", { className: "admin-record-filters" },
      group("Search", search), group("Status", status),
      ...filters.map((f) => group(f.label, f.select)), clear);
    const results = el("div", {});
    main.replaceChildren(error, loading, bar, results);

    function fail(message) {
      error.textContent = message;
      error.hidden = false;
      window.showToast?.(message, "error");
    }

    async function change(action, failure) {
      error.hidden = true;
      try {
        await action();
        await load();
      } catch (err) {
        fail(`${failure}: ${err.message}`);
      }
    }

    function cell(column, record) {
      const value = column.value(record, found);
      if (value == null || value === "") return el("td", { textContent: "—" });
      if (value.href) return el("td", {}, el("a", { className: "admin-list-link", href: value.href, textContent: value.text }));
      if (column.badge) return el("td", {}, Admin.typeBadge(value));
      return el("td", { textContent: String(value) });
    }

    function row(record) {
      const href = `edit-[id].html?id=${record.id}`;
      const title = record[kind.title] || record.slug || "(untitled)";
      const published = Boolean(record.published_draft);
      return el("tr", {},
        el("td", {}, el("a", { className: "admin-list-link", href, textContent: title })),
        ...kind.columns.map((column) => cell(column, record)),
        el("td", {}, Admin.statusBadge(record.published_draft)),
        el("td", { className: "admin-row-actions" },
          el("a", { className: "admin-btn admin-btn--sm admin-btn--secondary", href, textContent: "Edit" }),
          button(published ? "Unpublish" : "Publish", "secondary", () => change(
            () => Admin[published ? "unpublishItem" : "publishItem"](key, record.id),
            published ? `Failed to unpublish the ${kind.noun}` : `Failed to publish the ${kind.noun}`)),
          button("Delete", "danger", () => {
            if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
            change(() => Admin.api.del(`/${key}/${record.id}`), `Failed to delete the ${kind.noun}`);
          })));
    }

    function draw() {
      const shown = records.filter((record) =>
        (!matches || matches.has(record.id)) &&
        (status.value === "" || Number(Boolean(record.published_draft)) === Number(status.value)) &&
        filters.every((f) => !f.select.value || record[f.field] === f.select.value));
      if (!shown.length) {
        const textContent = records.length ? "No records match." : `No ${kind.plural.toLowerCase()} yet.`;
        results.replaceChildren(el("div", { className: "admin-empty", role: "status", textContent }));
        return;
      }
      const headings = ["Title", ...kind.columns.map((c) => c.label), "Status", "Actions"];
      results.replaceChildren(el("div", { className: "admin-table-wrapper" },
        el("table", { className: "admin-table" },
          el("thead", {}, el("tr", {}, ...headings.map((textContent) => el("th", { scope: "col", textContent })))),
          el("tbody", {}, ...shown.map(row)))));
    }

    async function runSearch() {
      const request = ++latestSearch;
      const term = search.value.trim();
      try {
        const hits = term
          ? await Admin.api.get(`/content?search=${encodeURIComponent(term)}&mode=fuzzy`)
          : null;
        // A slower, older answer must not replace the newer one.
        if (request !== latestSearch) return;
        matches = hits && new Set(hits.filter((hit) => hit.type === key).map((hit) => hit.id));
        draw();
      } catch (err) {
        if (request === latestSearch) fail(`Search failed: ${err.message}`);
      }
    }

    // A missing lookup leaves a dash in its column and does not stop the list.
    async function loadLookups() {
      for (const source of kind.lookups ?? []) {
        try {
          for (const item of await Admin.api.get(`/${source}/admin`)) {
            found.set(item.id, { text: item.challenge_title || item.slug, href: `${source}/edit-[id].html?id=${item.id}` });
          }
        } catch (err) {
          console.warn(`record list: GET /${source}/admin failed:`, err);
        }
      }
    }

    function fillFilters() {
      for (const f of filters) {
        const chosen = f.select.value;
        const values = [...new Set(records.map((r) => r[f.field]).filter(Boolean))].sort();
        f.select.replaceChildren(option("", "All"), ...values.map((v) => option(v, f.text?.(v) ?? v)));
        f.select.value = chosen;
      }
    }

    async function load() {
      records = await Admin.api.get(`/${key}/admin`);
      if (kind.sort) records.sort(kind.sort);
      fillFilters();
      draw();
    }

    return {
      load,
      async start() {
        try {
          if (!(await AdminAuth.requireSession())) return fail("Unable to verify session.");
          await loadLookups();
          await load();
        } catch (err) {
          fail(`Failed to load ${kind.plural.toLowerCase()}: ${err.message}`);
        } finally {
          loading.remove();
        }
      },
    };
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const key = document.body.dataset.list;
    const kind = window.LIST_KINDS[key];
    if (!kind) {
      console.warn(`record list: unknown data-list on <body>: ${key}`);
      return;
    }
    const shell = document.querySelector(".admin-shell");
    AdminLayout.injectSidebar(shell, kind.nav);
    AdminLayout.injectTopbar(shell, kind.plural, null, null, [
      { label: kind.newLabel, href: "new.html", variant: "primary" },
      ...(kind.actions ?? []),
    ]);
    const list = createList(key, kind, shell.querySelector("main"));
    // A page with its own way to add records reloads the list after it.
    window.AdminRecordList = { reload: list.load };
    await list.start();
  });
})();
