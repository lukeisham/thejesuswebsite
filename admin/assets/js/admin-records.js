/**
 * The record list pages: admin/witnesses, admin/apologetics and
 * admin/world-events, over GET /<kind>/admin. data-record-kind on <body> names
 * the kind, and admin-record-kinds.js, loaded first, describes it. State changes
 * go through /publish/<kind>/:id. Editing is in admin-record-form.js. The DOM is built with element factories, never
 * innerHTML with API data (JS-6).
 */

"use strict";

(function () {
  const byId = (id) => document.getElementById(id);

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function showError(message) {
    const box = byId("records-error");
    box.textContent = message;
    box.hidden = false;
    window.showToast?.(message, "error");
  }

  async function change(action, failure, key, kind) {
    byId("records-error").hidden = true;
    try {
      await action();
      await load(key, kind);
    } catch (err) {
      showError(`${failure}: ${err.message}`);
    }
  }

  function row(key, kind, record) {
    const href = `edit-[id].html?id=${record.id}`;
    const button = (textContent, style, onclick) =>
      el("button", { type: "button", className: `admin-btn admin-btn--sm admin-btn--${style}`, textContent, onclick });
    const published = Boolean(record.published_draft);
    const code = record[kind.codeColumn];
    const type = kind.types?.find((option) => option.value === record.witness_type);
    return el("tr", {},
      el("td", { textContent: code }),
      ...(kind.types ? [el("td", { textContent: type?.label ?? "" })] : []),
      el("td", {}, el("a", { className: "admin-list-link", href, textContent: record.title })),
      el("td", {}, Admin.statusBadge(record.published_draft)),
      el("td", {},
        el("a", { className: "admin-btn admin-btn--sm admin-btn--secondary", href, textContent: "Edit" }),
        button(published ? "Unpublish" : "Publish", "secondary", () => change(
          () => Admin[published ? "unpublishItem" : "publishItem"](key, record.id),
          published ? `Failed to unpublish the ${kind.noun}` : `Failed to publish the ${kind.noun}`, key, kind)),
        button("Delete", "danger", () => {
          if (!confirm(`Delete ${code} "${record.title}"? Its code is not used again. This cannot be undone.`)) return;
          change(() => Admin.api.del(`/${key}/${record.id}`), `Failed to delete the ${kind.noun}`, key, kind);
        })));
  }

  async function load(key, kind) {
    const records = await Admin.api.get(`/${key}/admin`);
    byId("records-empty").hidden = records.length > 0;
    byId("records-table-wrapper").hidden = records.length === 0;
    byId("records-tbody").replaceChildren(...records.map((record) => row(key, kind, record)));
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const key = document.body.dataset.recordKind;
    const kind = window.RECORD_KINDS[key];
    const shell = document.querySelector(".admin-shell");
    AdminLayout.injectSidebar(shell, key);
    AdminLayout.injectTopbar(shell, kind.plural, null, null, [
      { label: `+ New ${kind.title}`, href: "new.html", variant: "primary" },
    ]);
    try {
      if (!(await AdminAuth.requireSession())) return showError("Unable to verify session.");
      await load(key, kind);
    } catch (err) {
      showError(`Failed to load ${kind.plural.toLowerCase()}: ${err.message}`);
    } finally {
      byId("records-loading").remove();
    }
  });
})();
