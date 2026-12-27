// The Pictures admin page: every registered picture as a thumbnail grid,
// with search, filters and sort from the shared library component, a
// detail view for canonical alt, caption, credit, tags and the decorative
// flag, every usage with a link to its record, guarded delete, and replace
// as a new registry entry that leaves existing usages unchanged.
//
// Load order: admin-http.js, auth.js, admin.js, admin-layout.js,
// admin-picture-library.js, admin-figure-shortcodes.js, the toast bridge,
// then this script. It is an admin page behind passkey auth and is not in
// the public sitemap, which lists public pages only.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminPicturesPage = {};

var AdminPicturesPage = globalScope.AdminPicturesPage;

var RECORD_LINKS = {
  evidence: "evidence/edit-[id].html?id=",
  essays: "essays/edit-[id].html?id=",
  responses: "debate/edit-[id].html?id=",
  historiography: "historiography/edit-[id].html?id=",
  "blog-posts": "blog/edit-[id].html?id=",
  "news-articles": "news/index.html",
  "academic-challenges": "debate/academic-challenges/edit-[id].html?id=",
  "popular-challenges": "debate/popular-challenges/edit-[id].html?id=",
  challenges: "debate/index.html",
  "site-settings": "settings/index.html",
  maps: "diagrams/maps.html",
};

var FIELD_LABELS = {
  image: "main picture",
  thumbnail_path: "thumbnail copy",
  image_display_path: "display copy",
  challenge_picture: "picture",
  blog_thumbnail: "thumbnail",
  hero_image: "hero image (legacy)",
  news_article_thumbnail: "thumbnail",
  essay_thumbnail: "thumbnail",
  response_thumbnail: "thumbnail",
  historiography_thumbnail: "thumbnail",
  og_image: "OG image",
  image_path: "base image",
  description: "description",
  challenge_body: "body",
  challenge_summary: "summary",
  response_content: "body",
  essay_content: "body",
  blog_content: "body",
};

/**
 * The admin link for one usage, relative to the Pictures page folder.
 *
 * @param {object} usage  {record_type, record_id}
 * @param {string} [adminRoot]  prefix from this page to the admin folder
 * @returns {string|null}
 */
function usageRecordHref(usage, adminRoot) {
  var base = RECORD_LINKS[usage && usage.record_type];
  if (!base) return null;
  var root = adminRoot === undefined ? "../" : adminRoot;
  return root + base + (base.endsWith("=") ? usage.record_id : "");
}

AdminPicturesPage.usageRecordHref = usageRecordHref;

/** A readable label for one usage: record, field and title. */
function usageLabel(usage) {
  var type = String(usage.record_type || "record").replace(/-/g, " ");
  var field = FIELD_LABELS[usage.field] || usage.field || "picture";
  var title = usage.title || usage.slug || ("#" + usage.record_id);
  return type + " · " + field + " · " + title;
}

AdminPicturesPage.usageLabel = usageLabel;

// The public page reads only the figure, never the registry, so a copied
// figure carries the library text, as the insert flow does
// (admin-insert-image.js, placementResult).
function figureText(picture) {
  function text(value) {
    return String(value || "").trim() || null;
  }
  return {
    caption: text(picture.caption),
    alt: picture.is_decorative ? "" : text(picture.alt),
    credit: text(picture.credit),
  };
}

/**
 * The figure reference to copy for a picture: the JSON figure node fields.
 *
 * @param {object} picture
 * @returns {string}
 */
function figureReference(picture) {
  var text = figureText(picture);
  return JSON.stringify({
    type: "figure",
    pictureId: picture.id === undefined ? null : picture.id,
    src: picture.image_path || "",
    caption: text.caption,
    alt: text.alt,
    credit: text.credit,
    align: null,
    size:
      picture.width && picture.height
        ? picture.width + "x" + picture.height
        : null,
  });
}

AdminPicturesPage.figureReference = figureReference;

/** The [figure] shortcode to copy for a picture, through the one grammar. */
function figureShortcode(picture) {
  var grammar = globalScope.AdminFigureShortcodes;
  if (grammar && typeof grammar.buildFigureShortcode === "function") {
    var text = figureText(picture);
    return grammar.buildFigureShortcode({
      src: picture.image_path,
      caption: text.caption,
      alt: text.alt,
      credit: text.credit,
      align: null,
      width: picture.width,
      height: picture.height,
    });
  }
  var size =
    picture.width && picture.height
      ? ' size="' + picture.width + "x" + picture.height + '"'
      : "";
  return '[figure src="' + (picture.image_path || "") + '"' + size + "]";
}

AdminPicturesPage.figureShortcode = figureShortcode;

function toast(message, kind) {
  if (typeof globalScope.showToast === "function") {
    globalScope.showToast(message, kind);
  }
}

function el(tag, className, text) {
  var node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clearChildren(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

/**
 * Mount the Pictures page behaviour into the page shell: upload-new, the
 * library grid, and the detail panel.
 *
 * @param {{gridHost: Element, detailHost: Element, uploadHost?: Element,
 *   api?: object, library?: object, confirm?: function(string): boolean,
 *   copyText?: function(string): Promise<void>}} opts
 * @returns {{library: object, openDetail: function, refresh: function}}
 */
AdminPicturesPage.mount = function (opts) {
  opts = opts || {};
  var api = opts.api || (globalScope.Admin && globalScope.Admin.api);
  var library = opts.library || globalScope.AdminPictureLibrary;
  var confirmAction =
    opts.confirm ||
    function (message) {
      return globalScope.confirm ? globalScope.confirm(message) : false;
    };
  var copyText =
    opts.copyText ||
    function (text) {
      if (globalScope.navigator && globalScope.navigator.clipboard) {
        return globalScope.navigator.clipboard.writeText(text);
      }
      return Promise.reject(new Error("Copying is not available in this browser."));
    };

  if (!api || !library) {
    var missing = el(
      "p",
      "pictures-page__error",
      "Pictures are not available: a script is missing from this page. Reload the page.",
    );
    missing.setAttribute("role", "alert");
    opts.gridHost.appendChild(missing);
    toast(missing.textContent, "error");
    return { library: null, openDetail: function () {}, refresh: function () {} };
  }

  var current = null;
  var currentUsages = [];

  // ── Upload new ──────────────────────────────────────────────────────────
  if (opts.uploadHost) {
    var fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = library.ACCEPT || "image/jpeg,image/png,image/gif,image/webp";
    fileInput.className = "pictures-page__file";
    fileInput.setAttribute("aria-label", "Upload a new picture");
    var uploadBtn = el(
      "button",
      "admin-btn admin-btn--primary admin-btn--sm pictures-page__upload-btn",
      "Upload new picture",
    );
    uploadBtn.type = "button";
    var uploadStatus = el("span", "pictures-page__upload-status");
    uploadStatus.setAttribute("role", "status");
    uploadStatus.setAttribute("aria-live", "polite");
    opts.uploadHost.appendChild(fileInput);
    opts.uploadHost.appendChild(uploadBtn);
    opts.uploadHost.appendChild(uploadStatus);

    async function uploadNew(file) {
      if (!file) return;
      uploadBtn.disabled = true;
      uploadBtn.textContent = "Uploading…";
      uploadStatus.textContent = "Uploading…";
      try {
        var picture = await library.upload(file);
        uploadStatus.textContent = picture.deduped
          ? "That picture was already in the library."
          : "Picture uploaded.";
        toast(uploadStatus.textContent, "success");
        await grid.refresh();
        openDetail(picture);
      } catch (err) {
        uploadStatus.textContent = err.message || "Upload failed.";
        toast(uploadStatus.textContent, "error");
      } finally {
        uploadBtn.disabled = false;
        uploadBtn.textContent = "Upload new picture";
        fileInput.value = "";
      }
    }

    uploadBtn.addEventListener("click", function () {
      uploadStatus.textContent = "Choose a picture in the file window.";
      try {
        fileInput.click();
      } catch (err) {
        uploadStatus.textContent =
          "The file window could not be opened: " + (err.message || "unknown error");
      }
    });
    fileInput.addEventListener("cancel", function () {
      uploadStatus.textContent = "";
    });
    fileInput.addEventListener("change", function () {
      uploadNew(fileInput.files && fileInput.files[0]);
    });
    opts.uploadHost.addEventListener("dragover", function (event) {
      if (event && event.preventDefault) event.preventDefault();
    });
    opts.uploadHost.addEventListener("drop", function (event) {
      if (event && event.preventDefault) event.preventDefault();
      var files = event && event.dataTransfer && event.dataTransfer.files;
      if (files && files[0]) uploadNew(files[0]);
    });
  }

  // ── Detail ──────────────────────────────────────────────────────────────
  function detailField(labelText, id, value, spellcheck, hintText) {
    var group = el("div", "admin-form-group pictures-detail__field");
    var label = el("label", "admin-form-group__label", labelText);
    label.setAttribute("for", id);
    var input = document.createElement("input");
    input.type = "text";
    input.className = "admin-input";
    input.id = id;
    input.spellcheck = spellcheck;
    if (spellcheck) input.setAttribute("lang", "en-AU");
    input.value = value || "";
    group.appendChild(label);
    group.appendChild(input);
    if (hintText) {
      var hint = el("span", "admin-form-hint", hintText);
      hint.id = id + "-hint";
      input.setAttribute("aria-describedby", hint.id);
      group.appendChild(hint);
    }
    return { group: group, input: input };
  }

  // Keys are DETAIL_FIELDS in api/lib/picture-details.js: key, label, hint,
  // spellcheck.
  var DETAIL_INPUTS = [
    ["description", "Caption: description", "What the picture shows.", true],
    ["maker", "Caption: artist or maker", "", false],
    ["title", "Caption: title of work", "Shown in italics.", true],
    ["date", "Caption: date", "For example 1633, c. 200, or undated.", false],
    ["medium", "Caption: medium", "For example Oil on canvas.", true],
    ["holder", "Credit: holding collection", "Museum or library, and city.", false],
    ["photographer", "Credit: photographer", "", false],
    ["licence", "Credit: licence", "For example CC BY-SA 4.0 or Public domain.", false],
    ["source_url", "Credit: source link", "An https address.", false],
  ];

  function copyButton(label, text, statusEl) {
    var btn = el("button", "admin-btn admin-btn--secondary admin-btn--sm", label);
    btn.type = "button";
    btn.addEventListener("click", async function () {
      try {
        await copyText(text);
        statusEl.textContent = label.replace(/^Copy /, "") + " copied.";
        toast(statusEl.textContent, "success");
      } catch (err) {
        statusEl.textContent = "Copying failed: " + (err.message || "unknown error");
        toast(statusEl.textContent, "error");
      }
    });
    return btn;
  }

  function renderDetail(picture, usages) {
    current = picture;
    currentUsages = usages || [];
    clearChildren(opts.detailHost);

    var panel = el("section", "pictures-detail");
    panel.setAttribute("aria-label", "Picture details");

    var heading = el(
      "h2",
      "pictures-detail__title",
      library.pictureFileName
        ? library.pictureFileName(picture)
        : picture.image_path,
    );
    panel.appendChild(heading);

    var large = document.createElement("img");
    large.className = "pictures-detail__image";
    large.src = picture.display_path || picture.image_path;
    large.alt = picture.alt || "";
    large.loading = "lazy";
    if (picture.width && picture.height) {
      large.width = picture.width;
      large.height = picture.height;
    }
    panel.appendChild(large);

    var facts = el("dl", "pictures-detail__facts");
    [
      ["File", picture.image_path],
      ["Thumbnail copy", picture.thumb_path || "None (animated or not needed)"],
      ["Display copy", picture.display_path || "None (main copy is small enough)"],
      [
        "Dimensions",
        picture.width && picture.height
          ? picture.width + " × " + picture.height
          : "Unknown",
      ],
      ["Caption line", picture.caption || "None"],
      ["Credit line", picture.credit || "None"],
      ["Tags", picture.tags || "None"],
    ].forEach(function (pair) {
      facts.appendChild(el("dt", "pictures-detail__fact-label", pair[0]));
      facts.appendChild(el("dd", "pictures-detail__fact-value", pair[1]));
    });
    panel.appendChild(facts);

    var statusEl = el("p", "pictures-detail__status");
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    panel.appendChild(statusEl);

    var altField = detailField(
      "Alt Text",
      "pictures-detail-alt",
      picture.alt,
      true,
      "Required unless the picture is decorative.",
    );
    // Without details, the typed lines start the description and collection
    // boxes, and a save builds the same two lines back.
    var details = picture.details || { description: picture.caption, holder: picture.credit };
    var detailInputs = DETAIL_INPUTS.map(function (spec) {
      var key = spec[0];
      var field = detailField(
        spec[1],
        "pictures-detail-" + key.replace("_", "-"),
        details[key],
        spec[3],
        spec[2],
      );
      return { key: key, field: field };
    });
    var tagsField = detailField(
      "Tags",
      "pictures-detail-tags",
      picture.tags,
      false,
      "Comma-separated, for finding pictures again.",
    );
    panel.appendChild(altField.group);
    detailInputs.forEach(function (item) {
      panel.appendChild(item.field.group);
    });
    panel.appendChild(tagsField.group);

    var decorativeGroup = el("div", "admin-checkbox-group pictures-detail__decorative");
    var decorativeInput = document.createElement("input");
    decorativeInput.type = "checkbox";
    decorativeInput.id = "pictures-detail-decorative";
    decorativeInput.checked = Boolean(picture.is_decorative);
    var decorativeLabel = el("label", "", "Decorative (no alt text needed)");
    decorativeLabel.setAttribute("for", decorativeInput.id);
    decorativeGroup.appendChild(decorativeInput);
    decorativeGroup.appendChild(decorativeLabel);
    panel.appendChild(decorativeGroup);
    altField.input.disabled = decorativeInput.checked;
    decorativeInput.addEventListener("change", function () {
      altField.input.disabled = decorativeInput.checked;
      if (decorativeInput.checked) altField.input.value = "";
    });

    // The AI uses of the picture, washed on every page that shows it. The list
    // is a module export and this page is a classic script, so it is imported
    // here; a save before it arrives leaves ai_uses as stored.
    var aiGroup = el("fieldset", "admin-form-group");
    aiGroup.appendChild(el("legend", "admin-form-group__label", "Made or changed with AI"));
    panel.appendChild(aiGroup);
    var aiBoxes = [];
    import("./admin-ai-uses.js").then(function (module) {
      var stored = (picture.ai_uses || "").split(",");
      module.AI_USE_TYPES.forEach(function (type) {
        var row = el("div", "admin-checkbox-group");
        var box = document.createElement("input");
        box.type = "checkbox";
        box.id = "pictures-detail-ai-" + type[0];
        box.checked = stored.indexOf(type[0]) !== -1;
        var label = el("label", "", type[1]);
        label.setAttribute("for", box.id);
        row.appendChild(box);
        row.appendChild(label);
        aiGroup.appendChild(row);
        aiBoxes.push([type[0], box]);
      });
    }).catch(function (err) {
      console.error("admin-pictures-page: the AI use list did not load.", err);
      aiGroup.appendChild(el("p", "", "The AI ticks could not load. Reload the page."));
    });

    var actions = el("div", "pictures-detail__actions");
    var saveBtn = el("button", "admin-btn admin-btn--primary admin-btn--sm", "Save details");
    saveBtn.type = "button";
    saveBtn.addEventListener("click", async function () {
      var decorative = decorativeInput.checked;
      var body = {
        alt: decorative ? null : altField.input.value.trim() || null,
        details: detailInputs.reduce(function (values, item) {
          values[item.key] = item.field.input.value.trim();
          return values;
        }, {}),
        tags: tagsField.input.value.trim() || null,
        is_decorative: decorative,
      };
      if (aiBoxes.length) {
        body.ai_uses = aiBoxes.filter(function (item) { return item[1].checked; })
          .map(function (item) { return item[0]; }).join(",") || null;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      try {
        var updated = await api.put("/pictures/" + picture.id, body);
        statusEl.textContent =
          !decorative && !body.alt
            ? "Saved. This picture still has no alt text."
            : "Picture details saved.";
        toast(statusEl.textContent, "success");
        await grid.refresh();
        renderDetail(
          library.normalisePicture ? library.normalisePicture(updated) : updated,
          currentUsages,
        );
      } catch (err) {
        statusEl.textContent =
          "Picture details could not be saved: " + (err.message || "unknown error");
        statusEl.setAttribute("role", "alert");
        toast(statusEl.textContent, "error");
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save details";
      }
    });
    actions.appendChild(saveBtn);
    actions.appendChild(copyButton("Copy path", picture.image_path, statusEl));
    actions.appendChild(copyButton("Copy shortcode", figureShortcode(picture), statusEl));
    actions.appendChild(
      copyButton("Copy figure reference", figureReference(picture), statusEl),
    );
    panel.appendChild(actions);

    // Replace: a new registry entry; existing usages keep the old picture.
    var replaceGroup = el("div", "pictures-detail__replace");
    var replaceInput = document.createElement("input");
    replaceInput.type = "file";
    replaceInput.accept = library.ACCEPT || "image/jpeg,image/png,image/gif,image/webp";
    replaceInput.className = "pictures-page__file";
    replaceInput.setAttribute("aria-label", "Replace with a new picture file");
    var replaceBtn = el(
      "button",
      "admin-btn admin-btn--secondary admin-btn--sm",
      "Replace picture",
    );
    replaceBtn.type = "button";
    var replaceHint = el(
      "p",
      "admin-form-hint",
      "Replacing uploads a new picture as a new library entry. Every " +
        "existing usage keeps this picture; nothing is repointed.",
    );
    replaceGroup.appendChild(replaceInput);
    replaceGroup.appendChild(replaceBtn);
    replaceGroup.appendChild(replaceHint);
    panel.appendChild(replaceGroup);

    replaceBtn.addEventListener("click", function () {
      statusEl.textContent = "Choose the replacement picture in the file window.";
      try {
        replaceInput.click();
      } catch (err) {
        statusEl.textContent =
          "The file window could not be opened: " + (err.message || "unknown error");
      }
    });
    replaceInput.addEventListener("cancel", function () {
      statusEl.textContent = "";
    });
    replaceInput.addEventListener("change", async function () {
      var file = replaceInput.files && replaceInput.files[0];
      if (!file) return;
      replaceBtn.disabled = true;
      replaceBtn.textContent = "Uploading replacement…";
      try {
        var replacement = await library.upload(file);
        toast(
          "Replacement uploaded as a new picture. Existing usages still " +
            "use the old picture.",
          "success",
        );
        await grid.refresh();
        openDetail(replacement);
      } catch (err) {
        statusEl.textContent = err.message || "Replacement upload failed.";
        statusEl.setAttribute("role", "alert");
        toast(statusEl.textContent, "error");
      } finally {
        replaceBtn.disabled = false;
        replaceBtn.textContent = "Replace picture";
        replaceInput.value = "";
      }
    });

    // Usages, with a link to each record.
    var usagesHeading = el(
      "h3",
      "pictures-detail__usages-title",
      currentUsages.length
        ? "Used in " + currentUsages.length +
            (currentUsages.length === 1 ? " place" : " places")
        : "Not used anywhere",
    );
    panel.appendChild(usagesHeading);
    if (currentUsages.length) {
      var list = el("ul", "pictures-detail__usages");
      currentUsages.forEach(function (usage) {
        var item = el("li", "pictures-detail__usage");
        if (usage.unreadable) {
          item.textContent =
            usageLabel(usage) +
            " — this body could not be read, so it may hold this picture.";
        } else {
          var href = usageRecordHref(usage, opts.adminRoot);
          if (href) {
            var link = el("a", "pictures-detail__usage-link", usageLabel(usage));
            link.href = href;
            item.appendChild(link);
          } else {
            item.textContent = usageLabel(usage);
          }
        }
        list.appendChild(item);
      });
      panel.appendChild(list);
    }

    // Guarded delete: only an unused picture can go, and the server
    // refuses again if a usage appeared since the detail was opened.
    var deleteBtn = el(
      "button",
      "admin-btn admin-btn--danger admin-btn--sm pictures-detail__delete-btn",
      "Delete picture",
    );
    deleteBtn.type = "button";
    if (currentUsages.length) {
      deleteBtn.disabled = true;
      deleteBtn.title =
        "This picture is used, so it cannot be deleted. Remove every usage first.";
      panel.appendChild(
        el(
          "p",
          "admin-form-hint",
          "This picture is used, so it cannot be deleted. Remove every usage first.",
        ),
      );
    }
    deleteBtn.addEventListener("click", async function () {
      // The disabled attribute is the visible guard; this is the same
      // guard in the handler, so a used picture cannot be deleted even
      // if a click reaches it.
      if (currentUsages.length) return;
      if (
        !confirmAction(
          "Delete this picture from the library and remove its files? " +
            "This cannot be undone.",
        )
      ) {
        return;
      }
      deleteBtn.disabled = true;
      deleteBtn.textContent = "Deleting…";
      try {
        await api.del("/pictures/" + picture.id);
        toast("Picture deleted.", "success");
        current = null;
        currentUsages = [];
        clearChildren(opts.detailHost);
        opts.detailHost.appendChild(
          el("p", "pictures-detail__empty", "Choose a picture to see its details."),
        );
        await grid.refresh();
      } catch (err) {
        statusEl.textContent =
          "This picture could not be deleted: " + (err.message || "unknown error");
        statusEl.setAttribute("role", "alert");
        toast(statusEl.textContent, "error");
        deleteBtn.disabled = false;
        deleteBtn.textContent = "Delete picture";
      }
    });
    panel.appendChild(deleteBtn);

    opts.detailHost.appendChild(panel);
    return panel;
  }

  async function openDetail(picture) {
    clearChildren(opts.detailHost);
    var loading = el("p", "pictures-detail__empty", "Loading picture details…");
    loading.setAttribute("role", "status");
    opts.detailHost.appendChild(loading);
    try {
      var detail = await api.get("/pictures/" + picture.id);
      renderDetail(
        library.normalisePicture ? library.normalisePicture(detail) : detail,
        detail.usages || [],
      );
    } catch (err) {
      clearChildren(opts.detailHost);
      var error = el(
        "p",
        "pictures-page__error",
        "Picture details could not be loaded: " + (err.message || "unknown error"),
      );
      error.setAttribute("role", "alert");
      opts.detailHost.appendChild(error);
      toast(error.textContent, "error");
    }
  }

  var grid = library.mount(opts.gridHost, {
    mode: "detail",
    loadPage: opts.loadPage,
    onDetail: openDetail,
  });

  if (!current) {
    opts.detailHost.appendChild(
      el("p", "pictures-detail__empty", "Choose a picture to see its details."),
    );
  }

  return {
    library: grid,
    openDetail: openDetail,
    refresh: function () {
      return grid.refresh();
    },
  };
};

// Page boot, only in the browser shell that holds the mount points.
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("DOMContentLoaded", async function () {
    var shell = document.querySelector(".admin-shell");
    var gridHost = document.getElementById("pictures-grid");
    if (!shell || !gridHost) return;
    if (globalScope.AdminLayout) {
      globalScope.AdminLayout.injectSidebar(shell, "pictures");
      globalScope.AdminLayout.injectTopbar(shell, "Pictures");
    }
    var loading = document.getElementById("pictures-loading");
    var ok = true;
    if (globalScope.AdminAuth && globalScope.AdminAuth.requireSession) {
      ok = await globalScope.AdminAuth.requireSession();
    }
    if (loading) loading.hidden = true;
    if (!ok) {
      var error = el(
        "p",
        "pictures-page__error",
        "Unable to verify session. Please check your connection and try again.",
      );
      error.setAttribute("role", "alert");
      gridHost.appendChild(error);
      return;
    }
    AdminPicturesPage.mount({
      gridHost: gridHost,
      detailHost: document.getElementById("pictures-detail"),
      uploadHost: document.getElementById("pictures-upload"),
    });
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminPicturesPage;
}
