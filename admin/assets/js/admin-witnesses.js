/**
 * The witness list page (admin/witnesses/index.html) over GET /witnesses/admin.
 * State changes go through /publish/witnesses/:id. Editing is in
 * admin-witness-form.js. The DOM is built with element factories, never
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
    const box = byId("witnesses-error");
    box.textContent = message;
    box.hidden = false;
    window.showToast?.(message, "error");
  }

  async function change(action, failure) {
    byId("witnesses-error").hidden = true;
    try {
      await action();
      await load();
    } catch (err) {
      showError(`${failure}: ${err.message}`);
    }
  }

  function row(witness) {
    const href = `edit-[id].html?id=${witness.id}`;
    const button = (textContent, style, onclick) =>
      el("button", { type: "button", className: `admin-btn admin-btn--sm admin-btn--${style}`, textContent, onclick });
    const published = Boolean(witness.published_draft);
    return el("tr", {},
      el("td", { textContent: witness.witness_code }),
      el("td", { textContent: witness.witness_type === "internal" ? "Internal" : "External" }),
      el("td", {}, el("a", { className: "admin-list-link", href, textContent: witness.title })),
      el("td", {}, Admin.statusBadge(witness.published_draft)),
      el("td", {},
        el("a", { className: "admin-btn admin-btn--sm admin-btn--secondary", href, textContent: "Edit" }),
        button(published ? "Unpublish" : "Publish", "secondary", () => change(
          () => Admin[published ? "unpublishItem" : "publishItem"]("witnesses", witness.id),
          published ? "Failed to unpublish the witness" : "Failed to publish the witness")),
        button("Delete", "danger", () => {
          if (!confirm(`Delete ${witness.witness_code} "${witness.title}"? Its code is not used again. This cannot be undone.`)) return;
          change(() => Admin.api.del(`/witnesses/${witness.id}`), "Failed to delete the witness");
        })));
  }

  async function load() {
    const witnesses = await Admin.api.get("/witnesses/admin");
    byId("witnesses-empty").hidden = witnesses.length > 0;
    byId("witnesses-table-wrapper").hidden = witnesses.length === 0;
    byId("witnesses-tbody").replaceChildren(...witnesses.map(row));
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const shell = document.querySelector(".admin-shell");
    AdminLayout.injectSidebar(shell, "witnesses");
    AdminLayout.injectTopbar(shell, "Witnesses", null, null, [
      { label: "+ New Witness", href: "new.html", variant: "primary" },
    ]);
    try {
      if (!(await AdminAuth.requireSession())) return showError("Unable to verify session.");
      await load();
    } catch (err) {
      showError(`Failed to load witnesses: ${err.message}`);
    } finally {
      byId("witnesses-loading").remove();
    }
  });
})();
