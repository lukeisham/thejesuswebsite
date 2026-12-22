/**
 * Shared script for admin resource topic pages.
 * Reads document.body.dataset.resourceCategory to determine which
 * resource list to load. Provides full CRUD with drag-to-reorder.
 *
 * A row with an evidence_id was made by the evidence editor. The API ignores
 * edits to its title and URL (api/models/resource.model.js) and refuses to
 * publish or unpublish it (api/routes/publish.js).
 *
 * Publish and Unpublish act at once through /publish/resources/:id. A save sends
 * published_draft only when it creates the row.
 *
 * Every page under admin/resources/ except index.html loads this file. It
 * saves through /resources and hosts the panel of admin-resources-pen.js.
 * AdminRanking (admin-ranking.js) does the drag order of the rows.
 *
 * @module admin-resources/topic
 */
(function () {
  const main = document.getElementById("resources-content");
  if (!main) return;

  const VALID_LIST_KEYS = [
    "sermons-and-sayings", "parables", "objects", "people", "sites",
    "ot-verses", "ot-predictions", "internal-witnesses", "external-witnesses", "places",
    "world-events", "miracles", "events", "apologetics", "manuscripts", "sources",
  ];

  const CATEGORY_LABELS = {
    "sermons-and-sayings": "Sermons & Sayings",
    "parables": "Parables",
    "objects": "Objects",
    "people": "People",
    "sites": "Sites",
    "ot-verses": "OT Verses",
    "ot-predictions": "OT Predictions",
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

  // The five live map keys. resource.model.js and frontend/assets/js/places.js
  // hold the same list; guide-resource-records.test.js checks all three against
  // MAP_VIEWBOXES in api/lib/map-geo.js.
  const PLACE_MAP_KEYS = [
    ["roman-empire", "Roman Empire"],
    ["levant", "Levant"],
    ["judea", "Judea"],
    ["galilee", "Galilee"],
    ["jerusalem", "Jerusalem"],
  ];

  const currentListKey = document.body.dataset.resourceCategory || null;
  let resources = [];
  let isDirty = false;
  let lastNewId = 0;

  // An unsaved row needs its own id, and it must be a number: AdminRanking
  // reads data-id with Number(), so text ids lose the dragged order.
  function newRow(fields) {
    lastNewId -= 1;
    return Object.assign({
      id: lastNewId,
      list_key: currentListKey,
      item_type: "item",
      resource_title: "",
      resource_url: "",
      resource_description: "",
      sort_order: resources.length,
      published_draft: 0,
      _isNew: true,
    }, fields);
  }

  // One row for each line: "Title | URL | description". Only the title is
  // required, and any further "|" belongs to the description.
  function parsePastedLines(text) {
    return text.split("\n").map(function (line) {
      const parts = line.split("|");
      return {
        resource_title: parts[0].trim(),
        resource_url: (parts[1] || "").trim(),
        resource_description: parts.slice(2).join("|").trim(),
      };
    }).filter(function (fields) { return fields.resource_title; });
  }

  // render() replaces the status line, so look it up at the time of use.
  function showPendingChange(message) {
    const statusEl = main.querySelector(".resource-status");
    statusEl.textContent = message + " \u2014 click Save All to persist.";
    statusEl.style.color = "var(--admin-warning)";
  }

  function buildPasteBox() {
    const box = document.createElement("details");
    box.className = "admin-resources-paste";
    const summary = document.createElement("summary");
    summary.textContent = "Paste many items";
    const hint = document.createElement("p");
    hint.className = "admin-text--muted";
    hint.textContent = "One item per line: Title | URL | description. " +
      "Only the title is required. For a description without a URL: Title || description.";
    const input = document.createElement("textarea");
    input.className = "admin-textarea";
    input.rows = 8;
    input.spellcheck = false;
    input.setAttribute("aria-label", "Items to add, one per line");
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "admin-btn admin-btn--sm admin-btn--primary btn-paste-add";
    addBtn.textContent = "Add Rows";
    addBtn.addEventListener("click", function () {
      const pasted = parsePastedLines(input.value);
      if (pasted.length === 0) {
        showError("Nothing to add. Put one title on each line.");
        return;
      }
      clearError();
      pasted.forEach(function (fields) { resources.push(newRow(fields)); });
      isDirty = true;
      render();
      showPendingChange(pasted.length + " draft rows added");
    });
    box.append(summary, hint, input, addBtn);
    return box;
  }

  function setPublished(res, publish) {
    return (publish ? Admin.publishItem : Admin.unpublishItem)("resources", res.id).then(function () {
      res.published_draft = publish ? 1 : 0;
    });
  }

  function showState(pubBtn, res) {
    pubBtn.textContent = res.published_draft ? "Unpublish" : "Publish";
    pubBtn.classList.toggle("admin-btn--ghost", Boolean(res.published_draft));
    pubBtn.classList.toggle("admin-btn--secondary", !res.published_draft);
    pubBtn.setAttribute("aria-label", res.published_draft ? "Unpublish resource" : "Publish resource");
  }

  // A linked row takes its publish state from its evidence record, and an
  // unsaved row has no id that /publish could name.
  async function publishAll() {
    const drafts = resources.filter(function (r) { return !r._isNew && !r.published_draft && !r.evidence_id; });
    if (drafts.length === 0) return;
    clearError();
    let published = 0;
    try {
      for (const res of drafts) {
        await setPublished(res, true);
        published++;
      }
    } catch (err) {
      showError("Publish All stopped: " + err.message);
    }
    render();
    const statusEl = main.querySelector(".resource-status");
    statusEl.textContent = published + " rows published.";
    statusEl.style.color = "var(--admin-success)";
  }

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

    const publishAllBtn = document.createElement("button");
    publishAllBtn.type = "button";
    publishAllBtn.className = "admin-btn admin-btn--sm admin-btn--secondary";
    publishAllBtn.textContent = "Publish All";
    publishAllBtn.id = "btn-publish-all";
    publishAllBtn.addEventListener("click", publishAll);
    header.appendChild(publishAllBtn);
    main.appendChild(header);
    main.appendChild(buildPasteBox());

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
      resources.push(newRow());
      isDirty = true;
      render();
    });

    document.getElementById("btn-add-subheading").addEventListener("click", function () {
      // Subheadings are created published (JS-2: an unpublished heading would
      // silently swallow its section's grouping on the public page).
      resources.push(newRow({ item_type: "subheading", published_draft: 1 }));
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

    document.getElementById("resource-list").addEventListener("click", async function (e) {
      const pubBtn = e.target.closest(".btn-toggle-publish");
      if (pubBtn) {
        e.preventDefault();
        const row = pubBtn.closest(".draggable-row");
        if (!row) return;
        const id = row.dataset.id;
        const res = resources.find(function (r) { return String(r.id) === id; });
        if (!res) return;
        clearError();
        pubBtn.disabled = true;
        try {
          await setPublished(res, !res.published_draft);
          showState(pubBtn, res);
        } catch (err) {
          showError("Failed to change “" + (res.resource_title || "untitled") + "”: " + err.message);
        }
        pubBtn.disabled = false;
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
        resources = resources.filter(function (r) { return r !== res; });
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
        if (currentListKey === "places" && res.item_type !== "subheading") {
          const pleiadesInput = row.querySelector(".res-pleiades-number");
          const mapCheckboxes = row.querySelectorAll(".res-map-key");
          res.pleiades_number = pleiadesInput ? pleiadesInput.value.trim() || null : null;
          const biblicalInput = row.querySelector(".res-biblical-name");
          res.biblical_name = biblicalInput ? biblicalInput.value.trim() || null : null;
          res.map_keys = Array.from(mapCheckboxes)
            .filter(function (checkbox) { return checkbox.checked; })
            .map(function (checkbox) { return checkbox.value; })
            .join(",");
        }
        res.sort_order = idx;
      });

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
        };
        if (currentListKey === "places" && r.item_type !== "subheading") {
          payload.biblical_name = r.biblical_name || null;
          payload.pleiades_number = r.pleiades_number || null;
          payload.map_keys = r.map_keys || "";
        }
        try {
          if (r._isNew) {
            const tempId = String(r.id);
            const created = await Admin.api.post("/resources", { ...payload, published_draft: r.published_draft });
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
        if (!rowEl) return;
        rowEl.dataset.id = tempIdMap[tempId];
        rowEl.querySelector(".btn-toggle-publish").disabled = false;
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
    const titleName = currentListKey === "places" ? "Popular / Modern name" : null;
    titleInput.placeholder = isSubheading ? "Subheading" : titleName || "Title";
    titleInput.setAttribute("aria-label", isSubheading ? "Subheading text" : titleName || "Resource title");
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

      if (currentListKey === "places") {
        const biblicalLabel = document.createElement("label");
        const biblicalInput = document.createElement("input");
        const biblicalInputId = "biblical-name-" + r.id;
        biblicalLabel.className = "res-field";
        biblicalLabel.setAttribute("for", biblicalInputId);
        biblicalLabel.textContent = "Biblical name";
        biblicalInput.id = biblicalInputId;
        biblicalInput.type = "text";
        biblicalInput.className = "admin-input res-biblical-name";
        biblicalInput.spellcheck = false;
        biblicalInput.value = r.biblical_name || "";
        biblicalLabel.appendChild(biblicalInput);
        fields.appendChild(biblicalLabel);

        const pleiadesLabel = document.createElement("label");
        const pleiadesInput = document.createElement("input");
        const pleiadesInputId = "pleiades-number-" + r.id;
        pleiadesLabel.className = "res-field";
        pleiadesLabel.setAttribute("for", pleiadesInputId);
        pleiadesLabel.textContent = "Pleiades number";
        pleiadesInput.id = pleiadesInputId;
        pleiadesInput.type = "text";
        pleiadesInput.spellcheck = false;
        pleiadesInput.className = "admin-input res-pleiades-number";
        pleiadesInput.value = r.pleiades_number || "";
        pleiadesLabel.appendChild(pleiadesInput);
        fields.appendChild(pleiadesLabel);

        const mapFieldset = document.createElement("fieldset");
        mapFieldset.className = "res-map-keys";
        const mapLegend = document.createElement("legend");
        mapLegend.textContent = "Maps";
        mapFieldset.appendChild(mapLegend);
        const selectedMapKeys = (r.map_keys || "").split(",").map(function (key) { return key.trim(); });
        PLACE_MAP_KEYS.forEach(function ([key, labelText]) {
          const label = document.createElement("label");
          const checkbox = document.createElement("input");
          const mapName = document.createElement("span");
          checkbox.type = "checkbox";
          checkbox.className = "res-map-key";
          checkbox.value = key;
          checkbox.checked = selectedMapKeys.includes(key);
          mapName.textContent = labelText;
          label.append(checkbox, mapName);
          mapFieldset.appendChild(label);
        });
        fields.appendChild(mapFieldset);
      }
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
    showState(pubBtn, r);
    if (r.evidence_id) {
      pubBtn.disabled = true;
      pubBtn.title = "Publish or unpublish the evidence record.";
    } else if (r._isNew) {
      pubBtn.disabled = true;
      pubBtn.title = "Save the row first.";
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

    // render() rebuilds every row from `resources`, so typed text must reach it
    // before the next add, paste, publish or holding-pen filing.
    [
      [titleInput, "resource_title"],
      [urlInput, "resource_url"],
      [descInput, "resource_description"],
    ].forEach(function ([input, field]) {
      if (!input) return;
      input.addEventListener("input", function () {
        r[field] = input.value;
        isDirty = true;
      });
    });

    if (currentListKey === "places" && !isSubheading) {
      const biblicalInput = row.querySelector(".res-biblical-name");
      biblicalInput.addEventListener("input", function () {
        r.biblical_name = biblicalInput.value.trim() || null;
        isDirty = true;
      });
      const pleiadesInput = row.querySelector(".res-pleiades-number");
      pleiadesInput.addEventListener("input", function () {
        r.pleiades_number = pleiadesInput.value.trim() || null;
        isDirty = true;
      });
      row.querySelectorAll(".res-map-key").forEach(function (checkbox) {
        checkbox.addEventListener("change", function () {
          r.map_keys = Array.from(row.querySelectorAll(".res-map-key"))
            .filter(function (mapCheckbox) { return mapCheckbox.checked; })
            .map(function (mapCheckbox) { return mapCheckbox.value; })
            .join(",");
          isDirty = true;
        });
      });
    }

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

  AdminLayout.injectSidebar(document.querySelector(".admin-shell"), "resources");
  boot();
})();
