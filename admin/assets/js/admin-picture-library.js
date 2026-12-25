// The Pictures library: the one admin upload client and the thumbnail grid
// every picture door shares. Editors, thumbnail fields, maps, settings and
// the Pictures page upload only through AdminPictureLibrary.upload, choose
// existing pictures only through this grid, and never invent an upload path,
// so a picture is registered once and reused everywhere.
//
// Load order: admin-http.js and admin.js first (the binary upload goes
// through AdminHttp.request, the grid reads through Admin.api), then this
// script, then admin-image-picker.js and admin-insert-image.js.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminPictureLibrary = {};

var AdminPictureLibrary = globalScope.AdminPictureLibrary;

var MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
var ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
var ACCEPT_ATTRIBUTE = ACCEPTED_TYPES.join(",");
var SEARCH_DEBOUNCE_MS = 250;

AdminPictureLibrary.ACCEPT = ACCEPT_ATTRIBUTE;
AdminPictureLibrary.MAX_BYTES = MAX_UPLOAD_BYTES;

/**
 * The contract picture reference for a registry row or upload response:
 * absent metadata stays null, so a caller can tell "no value
 * of its own" apart from an explicitly blank one.
 *
 * @param {object} picture
 * @returns {object} {id, image_path, thumb_path, display_path, width,
 *   height, alt, caption, credit, is_decorative, tags, content_hash,
 *   deduped}
 */
function normalisePicture(picture) {
  picture = picture || {};
  return {
    id: picture.id === undefined ? null : picture.id,
    image_path: picture.image_path || "",
    thumb_path: picture.thumb_path === undefined ? null : picture.thumb_path,
    display_path:
      picture.display_path === undefined ? null : picture.display_path,
    width: picture.width === undefined ? null : picture.width,
    height: picture.height === undefined ? null : picture.height,
    alt: picture.alt === undefined ? null : picture.alt,
    caption: picture.caption === undefined ? null : picture.caption,
    credit: picture.credit === undefined ? null : picture.credit,
    details: picture.details === undefined ? null : picture.details,
    is_decorative: Boolean(picture.is_decorative),
    tags: picture.tags === undefined ? null : picture.tags,
    content_hash:
      picture.content_hash === undefined ? null : picture.content_hash,
    deduped: Boolean(picture.deduped),
  };
}

AdminPictureLibrary.normalisePicture = normalisePicture;

/** The file name part of a stored path, for grid labels. */
function pictureFileName(picture) {
  var path = (picture && picture.image_path) || "";
  var slash = path.lastIndexOf("/");
  return slash === -1 ? path : path.slice(slash + 1);
}

AdminPictureLibrary.pictureFileName = pictureFileName;

/**
 * Why a file cannot be uploaded, or null when it can. The server types the
 * bytes itself; this only refuses what the standard never accepts (SVG,
 * AVIF, anything over the size cap) before a round trip.
 *
 * @param {object} file  a File or Blob
 * @returns {string|null}
 */
function uploadProblem(file) {
  if (!file || typeof file.size !== "number") {
    return "Choose a picture file first.";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return (
      "That picture is too large (" +
      (file.size / (1024 * 1024)).toFixed(1) +
      " MB). The maximum is 5 MB."
    );
  }
  if (file.type && ACCEPTED_TYPES.indexOf(file.type) === -1) {
    return "That file type is not accepted. Use a JPEG, PNG, GIF or WebP picture.";
  }
  return null;
}

AdminPictureLibrary.uploadProblem = uploadProblem;

/** A human-readable message from an upload error response body. */
function uploadErrorMessage(body, status) {
  var err = body && body.error;
  if (typeof err === "string" && err) return err;
  if (err && typeof err.message === "string" && err.message) return err.message;
  return "Upload failed (" + status + ").";
}

/**
 * Upload one picture file as a raw binary body and resolve the registered
 * picture reference. A refusal rejects with the server's message, so every
 * door can show it instead of failing silently.
 *
 * @param {object} file  a File or Blob (JPEG, PNG, GIF or WebP, 5 MB max)
 * @returns {Promise<object>} the contract picture reference
 */
AdminPictureLibrary.upload = async function (file) {
  var problem = uploadProblem(file);
  if (problem) throw new Error(problem);
  var http = globalScope.AdminHttp;
  if (!http || typeof http.request !== "function") {
    throw new Error(
      "Picture upload is not available on this page: the upload script " +
        "is missing. Reload the page.",
    );
  }
  // The server names the stored files after this, so a saved picture has a
  // readable name.
  var query = file.name ? "?name=" + encodeURIComponent(file.name) : "";
  var response = await http.request("/api/uploads" + query, {
    method: "POST",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  var body = await response.json().catch(function () {
    return {};
  });
  if (!response.ok) {
    throw new Error(uploadErrorMessage(body, response.status));
  }
  return normalisePicture(body);
};

/**
 * One page of the registry grid through the admin API client.
 *
 * @param {object} params  {page, limit, search, mode, filter, sort, tag,
 *   contentType}
 * @returns {Promise<object>} {items, total, page, limit, totalPages}
 */
function fetchPicturePage(params) {
  var admin = globalScope.Admin;
  if (!admin || !admin.api || typeof admin.api.get !== "function") {
    return Promise.reject(
      new Error(
        "The picture library is not available on this page: a script is " +
          "missing. Reload the page.",
      ),
    );
  }
  var query = [];
  ["page", "limit", "search", "mode", "filter", "sort", "tag", "contentType"].forEach(
    function (key) {
      var value = params[key];
      if (value !== undefined && value !== null && value !== "") {
        query.push(key + "=" + encodeURIComponent(value));
      }
    },
  );
  return admin.api.get("/pictures" + (query.length ? "?" + query.join("&") : ""));
}

AdminPictureLibrary.fetchPage = fetchPicturePage;

function labelledControl(labelText, control) {
  var wrap = document.createElement("div");
  wrap.className = "admin-form-group pictures-library__control";
  var label = document.createElement("label");
  label.className = "admin-form-group__label";
  label.textContent = labelText;
  if (control.id) label.setAttribute("for", control.id);
  wrap.appendChild(label);
  wrap.appendChild(control);
  return wrap;
}

function selectControl(id, options, value) {
  var select = document.createElement("select");
  select.className = "admin-input";
  select.id = id;
  options.forEach(function (option) {
    var el = document.createElement("option");
    el.value = option.value;
    el.textContent = option.label;
    if (option.value === value) el.selected = true;
    select.appendChild(el);
  });
  select.value = value;
  return select;
}

var libraryCounter = 0;

/**
 * Mount the picture grid into a container: search, filter, sort, tag and
 * record-type controls, a paged thumbnail grid, and a visible status line.
 * In select mode a click chooses the picture; in detail mode a click opens
 * its detail. The two never share a handler, so choosing can never open an
 * editor by accident.
 *
 * @param {Element} container
 * `opts.mode` is what a click does; `opts.match` is how the search matches.
 *
 * @param {{mode?: string, limit?: number, search?: string, match?: string, filter?: string,
 *   sort?: string, tag?: string, contentType?: string,
 *   onSelect?: function(object), onDetail?: function(object),
 *   loadPage?: function(object): Promise<object>}} [opts]
 * @returns {{refresh: function, getState: function, setQuery: function}}
 */
AdminPictureLibrary.mount = function (container, opts) {
  opts = opts || {};
  if (!container || typeof container.appendChild !== "function") {
    throw new Error("AdminPictureLibrary.mount requires a DOM element container.");
  }
  libraryCounter += 1;
  var uid = "pictures-library-" + libraryCounter;
  var mode = opts.mode === "select" ? "select" : "detail";
  var loadPage = opts.loadPage || fetchPicturePage;

  var state = {
    page: 1,
    limit: opts.limit || 60,
    search: opts.search || "",
    match: opts.match || "fuzzy",
    filter: opts.filter || "all",
    sort: opts.sort || "newest",
    tag: opts.tag || "",
    contentType: opts.contentType || "",
    total: 0,
    totalPages: 1,
    items: [],
  };

  var root = document.createElement("div");
  root.className = "pictures-library";

  var controls = document.createElement("div");
  controls.className = "pictures-library__controls";

  var searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "admin-input";
  searchInput.id = uid + "-search";
  searchInput.spellcheck = false;
  searchInput.setAttribute("lang", "en-AU");
  searchInput.placeholder = "Name, alt text, caption, credit or tag";
  searchInput.value = state.search;
  controls.appendChild(labelledControl("Search pictures", searchInput));

  var matchSelect = selectControl(
    uid + "-match",
    [
      { value: "fuzzy", label: "Fuzzy" },
      { value: "exact", label: "Exact" },
    ],
    state.match,
  );
  controls.appendChild(labelledControl("Match", matchSelect));

  var filterSelect = selectControl(
    uid + "-filter",
    [
      { value: "all", label: "All pictures" },
      { value: "used", label: "Used" },
      { value: "unused", label: "Unused" },
      { value: "missing-alt", label: "Missing alt text" },
      { value: "missing-caption", label: "Missing caption" },
      { value: "missing-credit", label: "Missing credit" },
    ],
    state.filter,
  );
  controls.appendChild(labelledControl("Show", filterSelect));

  var sortSelect = selectControl(
    uid + "-sort",
    [
      { value: "newest", label: "Newest first" },
      { value: "oldest", label: "Oldest first" },
      { value: "name", label: "Name" },
    ],
    state.sort,
  );
  controls.appendChild(labelledControl("Sort", sortSelect));

  var tagInput = document.createElement("input");
  tagInput.type = "text";
  tagInput.className = "admin-input";
  tagInput.id = uid + "-tag";
  tagInput.spellcheck = false;
  tagInput.placeholder = "One tag";
  tagInput.value = state.tag;
  controls.appendChild(labelledControl("Tag", tagInput));

  var typeSelect = selectControl(
    uid + "-type",
    [
      { value: "", label: "Any record" },
      { value: "evidence", label: "Evidence" },
      { value: "essays", label: "Essays" },
      { value: "responses", label: "Responses" },
      { value: "historiography", label: "Historiography" },
      { value: "blog-posts", label: "Blog posts" },
      { value: "news-articles", label: "News articles" },
      { value: "academic-challenges", label: "Academic challenges" },
      { value: "popular-challenges", label: "Popular challenges" },
      { value: "site-settings", label: "Site settings" },
      { value: "maps", label: "Maps" },
    ],
    state.contentType,
  );
  controls.appendChild(labelledControl("Used in", typeSelect));

  var statusEl = document.createElement("p");
  statusEl.className = "pictures-library__status";
  statusEl.setAttribute("role", "status");
  statusEl.setAttribute("aria-live", "polite");

  var grid = document.createElement("div");
  grid.className = "pictures-library__grid";
  grid.setAttribute("role", "list");

  var pager = document.createElement("div");
  pager.className = "pictures-library__pager";
  var prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "admin-btn admin-btn--secondary admin-btn--sm";
  prevBtn.textContent = "Previous";
  var pageInfo = document.createElement("span");
  pageInfo.className = "pictures-library__page-info";
  var nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "admin-btn admin-btn--secondary admin-btn--sm";
  nextBtn.textContent = "Next";
  pager.appendChild(prevBtn);
  pager.appendChild(pageInfo);
  pager.appendChild(nextBtn);

  root.appendChild(controls);
  root.appendChild(statusEl);
  root.appendChild(grid);
  root.appendChild(pager);
  container.appendChild(root);

  function setStatus(message, isError) {
    statusEl.textContent = message || "";
    statusEl.className =
      "pictures-library__status" +
      (isError ? " pictures-library__status--error" : "");
    if (isError) statusEl.setAttribute("role", "alert");
    else statusEl.setAttribute("role", "status");
  }

  function clearGrid() {
    while (grid.firstChild) grid.removeChild(grid.firstChild);
  }

  function renderItems() {
    clearGrid();
    if (!state.items.length) {
      var empty = document.createElement("p");
      empty.className = "pictures-library__empty";
      empty.textContent = "No pictures match. Upload one or clear the search.";
      grid.appendChild(empty);
    }
    state.items.forEach(function (item) {
      var picture = normalisePicture(item);
      var cell = document.createElement("button");
      cell.type = "button";
      cell.className = "pictures-library__cell";
      cell.setAttribute("role", "listitem");
      var name = pictureFileName(picture) || "Picture " + picture.id;
      cell.setAttribute(
        "aria-label",
        (mode === "select" ? "Choose " : "Open ") + name,
      );
      var img = document.createElement("img");
      img.className = "pictures-library__thumb";
      img.src = picture.thumb_path || picture.image_path;
      // A list thumbnail is decorative beside its name label.
      img.alt = "";
      img.loading = "lazy";
      if (picture.width && picture.height) {
        img.width = picture.width;
        img.height = picture.height;
      }
      cell.appendChild(img);
      var label = document.createElement("span");
      label.className = "pictures-library__name";
      label.textContent = name;
      cell.appendChild(label);
      var meta = document.createElement("span");
      meta.className = "pictures-library__meta";
      meta.textContent = picture.is_decorative
        ? "Decorative"
        : picture.alt
          ? picture.alt
          : "No alt text yet";
      cell.appendChild(meta);
      cell.addEventListener("click", function () {
        if (mode === "select") {
          if (typeof opts.onSelect === "function") opts.onSelect(picture);
        } else if (typeof opts.onDetail === "function") {
          opts.onDetail(picture);
        }
      });
      grid.appendChild(cell);
    });
    pageInfo.textContent =
      "Page " + state.page + " of " + state.totalPages +
      " · " + state.total + (state.total === 1 ? " picture" : " pictures");
    prevBtn.disabled = state.page <= 1;
    nextBtn.disabled = state.page >= state.totalPages;
  }

  var requestCount = 0;
  function refresh() {
    requestCount += 1;
    var request = requestCount;
    setStatus("Loading pictures…", false);
    var params = {
      page: state.page,
      limit: state.limit,
      search: state.search,
      mode: state.match,
      filter: state.filter,
      sort: state.sort,
      tag: state.tag,
      contentType: state.contentType,
    };
    return Promise.resolve()
      .then(function () {
        return loadPage(params);
      })
      .then(function (result) {
        if (request !== requestCount) return state;
        result = result || {};
        state.items = result.items || [];
        state.total = result.total || 0;
        state.page = result.page || state.page;
        state.limit = result.limit || state.limit;
        state.totalPages = result.totalPages || 1;
        setStatus("", false);
        renderItems();
        return state;
      })
      .catch(function (err) {
        if (request !== requestCount) return state;
        state.items = [];
        renderItems();
        setStatus(
          "Pictures could not be loaded: " + (err.message || "unknown error"),
          true,
        );
        if (typeof globalScope.showToast === "function") {
          globalScope.showToast(statusEl.textContent, "error");
        }
        return state;
      });
  }

  var searchTimer = null;
  function queueRefresh() {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.page = 1;
      refresh();
    }, SEARCH_DEBOUNCE_MS);
  }

  searchInput.addEventListener("input", function () {
    state.search = searchInput.value.trim();
    queueRefresh();
  });
  matchSelect.addEventListener("change", function () {
    state.match = matchSelect.value;
    state.page = 1;
    refresh();
  });
  tagInput.addEventListener("input", function () {
    state.tag = tagInput.value.trim();
    queueRefresh();
  });
  filterSelect.addEventListener("change", function () {
    state.filter = filterSelect.value;
    state.page = 1;
    refresh();
  });
  sortSelect.addEventListener("change", function () {
    state.sort = sortSelect.value;
    state.page = 1;
    refresh();
  });
  typeSelect.addEventListener("change", function () {
    state.contentType = typeSelect.value;
    state.page = 1;
    refresh();
  });
  prevBtn.addEventListener("click", function () {
    if (state.page > 1) {
      state.page -= 1;
      refresh();
    }
  });
  nextBtn.addEventListener("click", function () {
    if (state.page < state.totalPages) {
      state.page += 1;
      refresh();
    }
  });

  renderItems();
  refresh();

  return {
    refresh: refresh,
    getState: function () {
      return {
        page: state.page,
        limit: state.limit,
        search: state.search,
        filter: state.filter,
        sort: state.sort,
        tag: state.tag,
        contentType: state.contentType,
        total: state.total,
        totalPages: state.totalPages,
        items: state.items.slice(),
      };
    },
    setQuery: function (query) {
      query = query || {};
      ["search", "filter", "sort", "tag", "contentType"].forEach(function (key) {
        if (query[key] !== undefined) state[key] = query[key];
      });
      if (query.page !== undefined) state.page = query.page;
      searchInput.value = state.search;
      filterSelect.value = state.filter;
      sortSelect.value = state.sort;
      tagInput.value = state.tag;
      typeSelect.value = state.contentType;
      return refresh();
    },
  };
};

/**
 * Choose one picture from the library or by uploading, in a dialog over the
 * page. Resolves the contract picture reference, or null on cancel.
 * Choosing from the library uploads nothing; cancelling after an upload
 * leaves that picture registered and unused, where the grid can see it.
 *
 * @param {{title?: string, upload?: function(object): Promise<object>,
 *   loadPage?: function(object): Promise<object>}} [opts]
 * @returns {Promise<object|null>}
 */
AdminPictureLibrary.choose = function (opts) {
  opts = opts || {};
  var upload = opts.upload || AdminPictureLibrary.upload;
  return new Promise(function (resolve) {
    var overlay = document.createElement("div");
    overlay.className = "pictures-dialog-overlay";
    var dialog = document.createElement("div");
    dialog.className = "pictures-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", opts.title || "Choose a picture");

    var heading = document.createElement("h2");
    heading.className = "pictures-dialog__title";
    heading.textContent = opts.title || "Choose a picture";
    dialog.appendChild(heading);

    var statusEl = document.createElement("p");
    statusEl.className = "pictures-dialog__status";
    statusEl.setAttribute("role", "alert");
    dialog.appendChild(statusEl);

    var actions = document.createElement("div");
    actions.className = "pictures-dialog__actions";

    var fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ACCEPT_ATTRIBUTE;
    fileInput.className = "pictures-dialog__file";
    fileInput.setAttribute("aria-label", "Upload a new picture");

    var uploadBtn = document.createElement("button");
    uploadBtn.type = "button";
    uploadBtn.className = "admin-btn admin-btn--secondary admin-btn--sm";
    uploadBtn.textContent = "Upload new picture";

    var cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "admin-btn admin-btn--ghost admin-btn--sm";
    cancelBtn.textContent = "Cancel";

    actions.appendChild(fileInput);
    actions.appendChild(uploadBtn);
    actions.appendChild(cancelBtn);
    dialog.appendChild(actions);

    var gridHost = document.createElement("div");
    dialog.appendChild(gridHost);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    var settled = false;
    function finish(picture) {
      if (settled) return;
      settled = true;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      resolve(picture);
    }

    AdminPictureLibrary.mount(gridHost, {
      mode: "select",
      loadPage: opts.loadPage,
      onSelect: function (picture) {
        finish(normalisePicture(picture));
      },
    });

    function setBusy(busy, label) {
      uploadBtn.disabled = busy;
      cancelBtn.disabled = busy;
      uploadBtn.textContent = busy ? label || "Uploading…" : "Upload new picture";
    }

    uploadBtn.addEventListener("click", function () {
      statusEl.textContent = "Choose a picture in the file window.";
      try {
        fileInput.click();
      } catch (err) {
        statusEl.textContent =
          "The file window could not be opened: " + (err.message || "unknown error");
      }
    });
    fileInput.addEventListener("cancel", function () {
      statusEl.textContent = "";
      setBusy(false);
    });
    fileInput.addEventListener("change", async function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) {
        statusEl.textContent = "";
        return;
      }
      setBusy(true);
      statusEl.textContent = "Uploading…";
      try {
        finish(normalisePicture(await upload(file)));
      } catch (err) {
        statusEl.textContent = err.message || "Upload failed.";
        setBusy(false);
      } finally {
        fileInput.value = "";
      }
    });
    cancelBtn.addEventListener("click", function () {
      finish(null);
    });
    overlay.addEventListener("click", function (event) {
      if (event && event.target === overlay) finish(null);
    });
    dialog.addEventListener("keydown", function (event) {
      if (event && event.key === "Escape") finish(null);
    });
    // Drag and paste are doors into the same upload, never a second path.
    dialog.addEventListener("dragover", function (event) {
      if (event && event.preventDefault) event.preventDefault();
    });
    dialog.addEventListener("drop", async function (event) {
      if (event && event.preventDefault) event.preventDefault();
      var files = event && event.dataTransfer && event.dataTransfer.files;
      var file = files && files[0];
      if (!file) return;
      setBusy(true);
      try {
        finish(normalisePicture(await upload(file)));
      } catch (err) {
        statusEl.textContent = err.message || "Upload failed.";
        setBusy(false);
      }
    });
    dialog.addEventListener("paste", async function (event) {
      var items = event && event.clipboardData && event.clipboardData.files;
      var file = items && items[0];
      if (!file) return;
      if (event.preventDefault) event.preventDefault();
      setBusy(true);
      try {
        finish(normalisePicture(await upload(file)));
      } catch (err) {
        statusEl.textContent = err.message || "Upload failed.";
        setBusy(false);
      }
    });

    if (typeof uploadBtn.focus === "function") uploadBtn.focus();
  });
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminPictureLibrary;
}
