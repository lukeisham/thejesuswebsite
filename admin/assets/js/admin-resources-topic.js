/**
 * Shared script for admin resource topic pages.
 * Reads document.body.dataset.resourceCategory to determine which
 * resource list to load. Provides full CRUD with drag-to-reorder.
 *
 * A row with an evidence_id was made by the evidence editor. The API ignores
 * edits to its title, URL and publish state (api/models/resource.model.js).
 *
 * Every page under admin/resources/ except index.html loads this file. It
 * saves through /resources and hosts the panel of admin-resources-pen.js.
 *
 * @module admin-resources/topic
 */
(function () {
  const main = document.getElementById("resources-content");
  if (!main) return;

  const VALID_LIST_KEYS = [
    "sermons-and-sayings", "parables", "objects", "people", "sites",
    "ot-verses", "internal-witnesses", "external-witnesses", "places",
    "world-events", "miracles", "events", "apologetics", "manuscripts", "sources",
  ];

  const CATEGORY_LABELS = {
    "sermons-and-sayings": "Sermons & Sayings",
    "parables": "Parables",
    "objects": "Objects",
    "people": "People",
    "sites": "Sites",
    "ot-verses": "OT Verses",
    "internal-witnesses": "Internal Witnesses",
    "external-witnesses": "External Witnesses",
    "places": "Places",
    "world-events": "World Events",
    "miracles": "Miracles",
    "events": "Events",
    "apologetics": "Apologetics",
    "manuscripts": "Manuscripts",
    "sources": "Sources",
  };

  const currentListKey = document.body.dataset.resourceCategory || null;
  let resources = [];
  let isDirty = false;

  function showError(msg) {
    let el = document.getElementById("global-error");
    if (!el) {
      el = document.createElement("div");
      el.className = "admin-error";
      el.id = "global-error";
      el.setAttribute("role", "alert");
      el.setAttribute("aria-live", "assertive");
      el.style.marginBottom = "var(--space-md)";
      main.insertBefore(el, main.firstChild);
    }
    el.textContent = msg;
    el.style.display = "block";
  }

  function clearError() {
    const el = document.getElementById("global-error");
    if (el) { el.style.display = "none"; el.textContent = ""; }
  }

  function render() {
    main.innerHTML = "";
    if (!currentListKey) {
      const hint = document.createElement("p");
      hint.className = "admin-text--muted";
      hint.style.cssText = "font-size:var(--admin-text-caption);margin-top:var(--space-sm);";
      hint.textContent = "No resource category selected.";
      main.appendChild(hint);
      return;
    }

    const header = document.createElement("div");
    header.className = "admin-resources-header";

    const backLink = document.createElement("a");
    backLink.href = "index.html";
    backLink.className = "admin-btn admin-btn--sm admin-btn--ghost";
    backLink.textContent = "\u2190 All Resources";
    header.appendChild(backLink);

    const keyGroup = document.createElement("div");
    keyGroup.className = "admin-form-group";
    keyGroup.innerHTML =
      '<label class="admin-form-group__label" for="list-key-select">Switch List</label>' +
      '<select class="admin-select" id="list-key-select">' +
      VALID_LIST_KEYS.map(function (k) {
        const label = CATEGORY_LABELS[k] || k;
        return '<option value="' + k + '.html"' + (currentListKey === k ? " selected" : "") + ">" + label + "</option>";
      }).join("") +
      "</select>";
    header.appendChild(keyGroup);

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "admin-btn admin-btn--sm admin-btn--primary";
    addBtn.textContent = "+ Add Item";
    addBtn.id = "btn-add-item";
    header.appendChild(addBtn);

    const addSubheadingBtn = document.createElement("button");
    addSubheadingBtn.type = "button";
    addSubheadingBtn.className = "admin-btn admin-btn--sm admin-btn--secondary";
    addSubheadingBtn.textContent = "+ Add Subheading";
    addSubheadingBtn.id = "btn-add-subheading";
    header.appendChild(addSubheadingBtn);
    main.appendChild(header);

    const statusBar = document.createElement("div");
    statusBar.className = "admin-save-bar";
    statusBar.style.marginBottom = "var(--space-md)";
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "admin-btn admin-btn--sm admin-btn--secondary";
    saveBtn.id = "btn-save-all";
    saveBtn.textContent = "Save All Changes";
    const statusEl = document.createElement("span");
    statusEl.className = "resource-status";
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    statusBar.appendChild(saveBtn);
    statusBar.appendChild(statusEl);
    main.appendChild(statusBar);

    const listContainer = document.createElement("div");
    listContainer.id = "resource-list";
    listContainer.setAttribute("role", "list");
    listContainer.setAttribute("aria-label", "Resources for " + currentListKey);

    if (resources.length === 0) {
      const emptyEl = document.createElement("div");
      emptyEl.className = "admin-empty";
      emptyEl.setAttribute("role", "status");
      emptyEl.textContent = 'No resources in this list. Click "+ Add Item" to create one.';
      listContainer.appendChild(emptyEl);
    } else {
      resources.forEach(function (r) {
        listContainer.appendChild(buildRow(r));
      });
    }
    main.appendChild(listContainer);

    const penContainer = document.createElement("div");
    penContainer.id = "resources-holding-pen";
    main.appendChild(penContainer);
    if (window.AdminResourcesPen) {
      window.AdminResourcesPen.mount(penContainer);
    }

    AdminRanking.init("#resource-list", {
      itemSelector: ".draggable-row",
      handleSelector: ".drag-handle",
      save: async function (orders) {
        isDirty = true;
        for (let i = 0; i < orders.length; i++) {
          const res = resources.find(function (r) { return r.id === orders[i].id; });
          if (res) res.sort_order = orders[i].sort_order;
        }
        resources.sort(function (a, b) {
          const aIdx = orders.findIndex(function (o) { return o.id === a.id; });
          const bIdx = orders.findIndex(function (o) { return o.id === b.id; });
          return aIdx - bIdx;
        });
        statusEl.textContent = "Order changed \u2014 click Save All to persist.";
        statusEl.style.color = "var(--admin-warning)";
      },
    });

    document.getElementById("list-key-select").addEventListener("change", function () {
      window.location.href = this.value;
    });

    document.getElementById("btn-add-item").addEventListener("click", function () {
      resources.push({
        id: "new_" + Date.now(),
        list_key: currentListKey,
        item_type: "item",
        resource_title: "",
        resource_url: "",
        resource_description: "",
        sort_order: resources.length,
        published_draft: 0,
        _isNew: true,
      });
      isDirty = true;
      render();
    });

    document.getElementById("btn-add-subheading").addEventListener("click", function () {
      // Subheadings are created published (JS-2: an unpublished heading would
      // silently swallow its section's grouping on the public page).
      resources.push({
        id: "new_" + Date.now(),
        list_key: currentListKey,
        item_type: "subheading",
        resource_title: "",
        resource_url: "",
        resource_description: "",
        sort_order: resources.length,
        published_draft: 1,
        _isNew: true,
      });
      isDirty = true;
      render();
    });

    document.getElementById("btn-save-all").addEventListener("click", function () {
      saveAllChanges();
    });

    document.getElementById("resource-list").addEventListener("change", function (e) {
      const moveSelect = e.target.closest(".res-move-select");
      if (!moveSelect) return;
      const value = moveSelect.value;
      if (!value) return;
      const row = moveSelect.closest(".draggable-row");
      if (!row) return;
      const id = row.dataset.id;
      const res = resources.find(function (r) { return String(r.id) === id; });
      if (!res) return;
      moveResource(res, row, value, moveSelect);
    });

    async function moveResource(res, rowEl, target, selectEl) {
      clearError();
      selectEl.disabled = true;
      const payload = target === "__pen__"
        ? { in_holding_pen: 1 }
        : { list_key: target, in_holding_pen: 0 };
      try {
        await Admin.api.put("/resources/" + res.id, payload);
        resources = resources.filter(function (r) { return r.id !== res.id; });
        if (rowEl) rowEl.remove();
        statusEl.textContent = target === "__pen__"
          ? "Moved to the holding pen."
          : "Moved to " + (CATEGORY_LABELS[target] || target) + ".";
        statusEl.style.color = "var(--admin-success)";
        if (window.AdminResourcesPen) window.AdminResourcesPen.reload();
      } catch (err) {
        selectEl.disabled = false;
        selectEl.value = "";
        showError("Failed to move “" + (res.resource_title || "untitled") + "”: " + err.message);
      }
    }

    document.getElementById("resource-list").addEventListener("click", function (e) {
      const pubBtn = e.target.closest(".btn-toggle-publish");
      if (pubBtn) {
        e.preventDefault();
        const row = pubBtn.closest(".draggable-row");
        if (!row) return;
        const id = row.dataset.id;
        const res = resources.find(function (r) { return String(r.id) === id; });
        if (!res) return;
        res.published_draft = res.published_draft ? 0 : 1;
        pubBtn.textContent = res.published_draft ? "Published" : "Draft";
        pubBtn.dataset.pubState = res.published_draft ? "1" : "0";
        pubBtn.style.background = res.published_draft ? "var(--admin-success)" : "var(--admin-text-muted)";
        pubBtn.setAttribute("aria-label", res.published_draft ? "Unpublish resource" : "Publish resource");
        isDirty = true;
        statusEl.textContent = "Publish state changed \u2014 click Save All to persist.";
        statusEl.style.color = "var(--admin-warning)";
        return;
      }

      const delBtn = e.target.closest(".btn-delete-resource");
      if (!delBtn) return;
      e.preventDefault();
      const row = delBtn.closest(".draggable-row");
      if (!row) return;
      const id = row.dataset.id;
      const res = resources.find(function (r) { return String(r.id) === id; });
      if (!res) return;
      if (res._isNew) {
        resources = resources.filter(function (r) { return r.id !== id; });
        row.remove();
        isDirty = true;
      } else {
        const name = '"' + (res.resource_title || "untitled") + '"';
        const question = res.evidence_id
          ? "Remove " + name + " from this list? The evidence record stays."
          : "Delete resource " + name + "?";
        if (!confirm(question)) return;
        deleteResource(res.id, row);
      }
    });

    async function deleteResource(id, rowEl) {
      try {
        await Admin.api.del("/resources/" + id);
        resources = resources.filter(function (r) { return r.id !== id; });
        if (rowEl) rowEl.remove();
        statusEl.textContent = "Resource deleted.";
        statusEl.style.color = "var(--admin-success)";
      } catch (err) {
        showError("Failed to delete: " + err.message);
      }
    }

    async function saveAllChanges() {
      clearError();
      const saveBtn = document.getElementById("btn-save-all");
      saveBtn.disabled = true;
      statusEl.textContent = "Saving\u2026";
      statusEl.style.color = "var(--admin-text-secondary)";

      let successCount = 0;
      let failCount = 0;
      const rows = document.querySelectorAll(".draggable-row");
      rows.forEach(function (row, idx) {
        const id = row.dataset.id;
        const res = resources.find(function (r) { return String(r.id) === id; });
        if (!res) return;
        const titleInput = row.querySelector(".res-title");
        const urlInput = row.querySelector(".res-url");
        const descInput = row.querySelector(".res-desc");
        if (titleInput) res.resource_title = titleInput.value.trim();
        if (urlInput) res.resource_url = urlInput.value.trim();
        if (descInput) res.resource_description = descInput.value.trim();
        res.sort_order = idx;
      });

      // Bulk-reorder existing rows in one call before per-row field saves.
      const reorderItems = [];
      for (let i = 0; i < resources.length; i++) {
        const r = resources[i];
        if (!r._isNew && typeof r.id === "number") {
          reorderItems.push({ id: r.id, sort_order: r.sort_order });
        }
      }
      if (reorderItems.length > 0) {
        try {
          await Admin.api.post("/resources/reorder", { items: reorderItems });
        } catch (err) {
          // Bulk reorder failed — do not block per-row saves, but surface the
          // error on the status line so the user knows order wasn't persisted.
          statusEl.textContent = "Reorder failed: " + err.message;
          statusEl.style.color = "var(--admin-danger)";
          // Continue with per-row saves — title/URL/description changes are
          // independent of sort_order and should still persist.
        }
      }

      const tempIdMap = {};
      for (let i = 0; i < resources.length; i++) {
        const r = resources[i];
        // Emptied fields send null so the column clears (pickWritable skips undefined).
        // A subheading keeps undefined: it has no url or description to clear.
        const payload = {
          list_key: r.list_key,
          item_type: r.item_type || "item",
          resource_title: r.resource_title || "Untitled",
          resource_url: r.item_type === "subheading" ? undefined : r.resource_url || null,
          resource_description: r.item_type === "subheading" ? undefined : r.resource_description || null,
          sort_order: r.sort_order,
          published_draft: r.published_draft,
        };
        try {
          if (r._isNew) {
            const tempId = String(r.id);
            const created = await Admin.api.post("/resources", payload);
            tempIdMap[tempId] = created.id;
            r.id = created.id;
            r._isNew = false;
          } else {
            await Admin.api.put("/resources/" + r.id, payload);
          }
          successCount++;
        } catch (err) {
          failCount++;
          const label = r.resource_title || "untitled row " + (i + 1);
          showError("Failed to save \u201c" + label + "\u201d: " + err.message);
        }
      }

      Object.keys(tempIdMap).forEach(function (tempId) {
        const rowEl = document.querySelector('.draggable-row[data-id="' + tempId + '"]');
        if (rowEl) rowEl.dataset.id = tempIdMap[tempId];
      });

      isDirty = false;
      saveBtn.disabled = false;
      statusEl.textContent = "Saved: " + successCount + " succeeded" + (failCount > 0 ? ", " + failCount + " failed" : "") + ".";
      statusEl.style.color = failCount > 0 ? "var(--admin-danger)" : "var(--admin-success)";
    }
  }

  function buildRow(r) {
    const isSubheading = r.item_type === "subheading";

    const row = document.createElement("div");
    row.className = "draggable-row " + (isSubheading ? "draggable-row--subheading" : "draggable-row--item");
    row.dataset.id = r.id;
    row.setAttribute("role", "listitem");

    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "drag-handle";
    handle.setAttribute("aria-label", "Drag to reorder");
    handle.setAttribute("tabindex", "0");
    handle.textContent = "\u283F";
    row.appendChild(handle);

    const fields = document.createElement("div");
    fields.className = "resource-fields";

    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.className = "admin-input res-title";
    titleInput.spellcheck = true;
    titleInput.value = r.resource_title || "";
    titleInput.placeholder = isSubheading ? "Subheading" : "Title";
    titleInput.setAttribute("aria-label", isSubheading ? "Subheading text" : "Resource title");
    fields.appendChild(titleInput);

    let urlInput = null;
    let descInput = null;
    if (!isSubheading) {
      urlInput = document.createElement("input");
      urlInput.type = "url";
      urlInput.className = "admin-input res-url";
      urlInput.spellcheck = false;
      urlInput.value = r.resource_url || "";
      urlInput.placeholder = "URL (optional)";
      urlInput.setAttribute("aria-label", "Resource URL");
      fields.appendChild(urlInput);

      descInput = document.createElement("input");
      descInput.type = "text";
      descInput.className = "admin-input res-desc";
      descInput.spellcheck = true;
      descInput.value = r.resource_description || "";
      descInput.placeholder = "Description (optional)";
      descInput.setAttribute("aria-label", "Resource description");
      fields.appendChild(descInput);
    }

    if (r.evidence_id) {
      titleInput.readOnly = true;
      if (urlInput) urlInput.readOnly = true;
      const source = document.createElement("a");
      source.className = "admin-text--muted";
      source.href = "../evidence/edit-[id].html?id=" + encodeURIComponent(r.evidence_id);
      source.textContent = "From evidence";
      fields.appendChild(source);
    }

    row.appendChild(fields);

    const actions = document.createElement("div");
    actions.className = "resource-actions";

    const pubBtn = document.createElement("button");
    pubBtn.type = "button";
    pubBtn.className = "admin-btn admin-btn--sm btn-toggle-publish";
    pubBtn.dataset.pubState = r.published_draft ? "1" : "0";
    pubBtn.textContent = r.published_draft ? "Published" : "Draft";
    pubBtn.setAttribute("aria-label", r.published_draft ? "Unpublish resource" : "Publish resource");
    pubBtn.style.background = r.published_draft ? "var(--admin-success)" : "var(--admin-text-muted)";
    pubBtn.style.color = "#fff";
    if (r.evidence_id) {
      pubBtn.disabled = true;
      pubBtn.title = "Publish or unpublish the evidence record.";
    }
    actions.appendChild(pubBtn);

    if (!r._isNew) {
      const moveSelect = document.createElement("select");
      moveSelect.className = "admin-select res-move-select";
      moveSelect.setAttribute("aria-label", "Move \u201c" + (r.resource_title || "untitled") + "\u201d to list");
      let optionsHtml = '<option value="">Move to\u2026</option>';
      VALID_LIST_KEYS.forEach(function (k) {
        if (k === currentListKey) return;
        optionsHtml += '<option value="' + k + '">' + (CATEGORY_LABELS[k] || k) + "</option>";
      });
      optionsHtml += '<option value="__pen__">Holding pen</option>';
      moveSelect.innerHTML = optionsHtml;
      actions.appendChild(moveSelect);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "admin-btn admin-btn--sm admin-btn--danger btn-delete-resource";
    delBtn.textContent = "\u2715";
    delBtn.setAttribute("aria-label", "Delete resource");
    actions.appendChild(delBtn);
    row.appendChild(actions);

    [titleInput, urlInput, descInput].forEach(function (inp) {
      if (!inp) return;
      inp.addEventListener("input", function () { isDirty = true; });
    });

    return row;
  }

  async function loadResources(listKey) {
    try {
      resources = await Admin.api.get("/resources/admin?list_key=" + encodeURIComponent(listKey));
      if (!Array.isArray(resources)) resources = [];
      resources.sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
      return true;
    } catch (err) {
      showError("Failed to load resources: " + err.message);
      resources = [];
      return false;
    }
  }

  async function boot() {
    const ok = await AdminAuth.requireSession();
    if (!ok) {
      main.innerHTML = '<div class="admin-error" role="alert">Unable to verify session.</div>';
      return;
    }
    main.innerHTML = "";
    if (currentListKey) {
      await loadResources(currentListKey);
    }
    render();
    if (currentListKey && window.AdminResourcesPen) {
      window.AdminResourcesPen.init({
        containerId: "resources-holding-pen",
        listKey: currentListKey,
        getNextSortOrder: function () { return resources.length; },
        onFiled: function (resource) {
          resources.push(resource);
          render();
        },
      });
    }
    window.addEventListener("beforeunload", function (e) {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "You have unsaved changes.";
      }
    });
  }

  boot();
})();
