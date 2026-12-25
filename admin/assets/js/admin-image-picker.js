// The single-picture picker every dedicated picture field uses: thumbnail
// fields, the evidence and challenge picture, the maps base image and the
// settings OG image. It chooses from the library or uploads, drags or
// pastes through the one pipeline in admin-picture-library.js, and
// getValue() always returns the whole contract picture reference, so no
// editor can silently discard the id, derivatives or metadata.
//
// Alt text has three homes, named by opts.altMode: "override" (thumbnail
// fields) keeps a per-use value where null inherits the registry alt and
// "" is explicitly blank; "snapshot" (evidence, challenge) returns the
// effective alt for the record column; "canonical" (maps, settings) edits
// the registry alt itself. Caption, credit and the decorative flag are
// canonical: editing them saves the registry row.
//
// Load order: admin-http.js, admin.js, admin-picture-library.js, then this
// script. A missing library script is a visible error with the picture
// controls disabled, never a dead button.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminImagePicker = {};

var AdminImagePicker = globalScope.AdminImagePicker;

var pickerCounter = 0;

function library() {
  var lib = globalScope.AdminPictureLibrary;
  return lib && typeof lib.upload === "function" && typeof lib.choose === "function"
    ? lib
    : null;
}

function isLegacyPath(path) {
  return /^https?:\/\//i.test(path || "") || (path || "").indexOf("/assets/") === 0;
}

/**
 * Build a picker and mount it into `container`.
 *
 * @param {Element} container
 * @param {{initialPicture?: object, initialId?: number,
 *   initialPath?: string, initialAlt?: string|null, inheritedAlt?: string|null,
 *   initialThumb?: string, initialCaption?: string, initialCredit?: string,
 *   initialWidth?: number, initialHeight?: number, initialDisplay?: string,
 *   initialDecorative?: boolean, altMode?: string, removeLabel?: string,
 *   chooseLabel?: string, onChange?: function(object),
 *   choosePicture?: function(): Promise<object|null>,
 *   uploadPicture?: function(object): Promise<object>,
 *   saveMetadata?: function(number, object): Promise<object>,
 *   lookupPicture?: function(string): Promise<object|null>}} [opts]
 * @returns {{getValue: function, setValue: function, clear: function}}
 */
AdminImagePicker.mount = function (container, opts) {
  if (!container || typeof container.appendChild !== "function") {
    throw new Error("AdminImagePicker.mount requires a DOM element container.");
  }
  opts = opts || {};
  pickerCounter += 1;
  var uid = "aimg-picker-" + pickerCounter;
  var altMode = opts.altMode || "override";

  var initial = opts.initialPicture || {};
  var picture = {
    id: initial.id !== undefined ? initial.id : opts.initialId ?? null,
    image_path: initial.image_path || opts.initialPath || "",
    thumb_path:
      initial.thumb_path !== undefined
        ? initial.thumb_path
        : opts.initialThumb || null,
    display_path:
      initial.display_path !== undefined
        ? initial.display_path
        : opts.initialDisplay ?? null,
    width: initial.width !== undefined ? initial.width : opts.initialWidth ?? null,
    height:
      initial.height !== undefined ? initial.height : opts.initialHeight ?? null,
    alt: initial.alt !== undefined ? initial.alt : null,
    caption:
      initial.caption !== undefined ? initial.caption : opts.initialCaption ?? null,
    credit:
      initial.credit !== undefined ? initial.credit : opts.initialCredit ?? null,
    is_decorative: Boolean(
      initial.is_decorative !== undefined
        ? initial.is_decorative
        : opts.initialDecorative,
    ),
    tags: initial.tags !== undefined ? initial.tags : null,
    content_hash: initial.content_hash !== undefined ? initial.content_hash : null,
    deduped: Boolean(initial.deduped),
  };
  // The per-use alt override: undefined in opts means inherit (null); a
  // string, including "", is the stored per-use value.
  var altOverride =
    opts.initialAlt !== undefined ? opts.initialAlt : initial.alt ?? null;
  if (altMode === "canonical") {
    picture.alt = altOverride;
    altOverride = null;
  }
  var inheritedAlt =
    opts.inheritedAlt !== undefined ? opts.inheritedAlt : picture.alt;
  var legacy = Boolean(picture.image_path) && isLegacyPath(picture.image_path);

  var root = document.createElement("div");
  root.className = "aimg-picker";

  var fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/jpeg,image/png,image/gif,image/webp";
  fileInput.className = "aimg-picker__input";
  fileInput.setAttribute("aria-label", "Upload a picture file");

  var chooseBtn = document.createElement("button");
  chooseBtn.type = "button";
  chooseBtn.className =
    "admin-btn admin-btn--secondary admin-btn--sm aimg-picker__choose-btn";
  chooseBtn.textContent = opts.chooseLabel || "Choose Image";

  var uploadBtn = document.createElement("button");
  uploadBtn.type = "button";
  uploadBtn.className =
    "admin-btn admin-btn--secondary admin-btn--sm aimg-picker__upload-btn";
  uploadBtn.textContent = "Upload";

  var thumbnail = document.createElement("img");
  thumbnail.className = "aimg-picker__thumbnail";
  thumbnail.alt = "";
  thumbnail.loading = "lazy";

  var removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className =
    "admin-btn admin-btn--danger admin-btn--sm aimg-picker__remove-btn";
  removeBtn.textContent = opts.removeLabel || "Remove";

  var statusEl = document.createElement("span");
  statusEl.className = "aimg-picker__status";
  statusEl.setAttribute("role", "status");
  statusEl.setAttribute("aria-live", "polite");

  function textField(labelText, id, value, spellcheck, hintText) {
    var group = document.createElement("div");
    group.className = "admin-form-group aimg-picker__field";
    var label = document.createElement("label");
    label.className = "admin-form-group__label";
    label.setAttribute("for", id);
    label.textContent = labelText;
    var input = document.createElement("input");
    input.type = "text";
    input.className = "admin-input";
    input.id = id;
    input.spellcheck = spellcheck;
    if (spellcheck) input.setAttribute("lang", "en-AU");
    input.value = value || "";
    var hint = document.createElement("span");
    hint.className = "admin-form-hint";
    hint.id = id + "-hint";
    hint.textContent = hintText;
    input.setAttribute("aria-describedby", hint.id);
    group.appendChild(label);
    group.appendChild(input);
    group.appendChild(hint);
    return { group: group, input: input, hint: hint };
  }

  var altField = textField(
    "Alt Text",
    uid + "-alt",
    altMode === "canonical" ? picture.alt : altOverride,
    true,
    "A short description of the picture for screen readers.",
  );
  altField.input.placeholder = "Describe the picture for screen readers";
  var captionField = textField(
    "Caption",
    uid + "-caption",
    picture.caption,
    true,
    "Shown beneath the picture where captions are shown. Leave blank for none.",
  );
  var creditField = textField(
    "Credit",
    uid + "-credit",
    picture.credit,
    false,
    "Who made or owns the picture, where a credit is shown.",
  );

  var decorativeGroup = document.createElement("div");
  decorativeGroup.className = "admin-checkbox-group aimg-picker__decorative";
  var decorativeInput = document.createElement("input");
  decorativeInput.type = "checkbox";
  decorativeInput.id = uid + "-decorative";
  decorativeInput.checked = picture.is_decorative;
  var decorativeLabel = document.createElement("label");
  decorativeLabel.setAttribute("for", decorativeInput.id);
  decorativeLabel.textContent = "Decorative (no alt text needed)";
  decorativeGroup.appendChild(decorativeInput);
  decorativeGroup.appendChild(decorativeLabel);

  var inheritBtn = document.createElement("button");
  inheritBtn.type = "button";
  inheritBtn.className = "admin-btn admin-btn--ghost admin-btn--sm aimg-picker__inherit-btn";
  inheritBtn.textContent = "Use the picture's own alt text";

  root.appendChild(fileInput);
  root.appendChild(chooseBtn);
  root.appendChild(uploadBtn);
  root.appendChild(thumbnail);
  root.appendChild(removeBtn);
  root.appendChild(statusEl);
  root.appendChild(altField.group);
  root.appendChild(inheritBtn);
  root.appendChild(captionField.group);
  root.appendChild(creditField.group);
  root.appendChild(decorativeGroup);
  container.appendChild(root);

  function effectiveAlt() {
    if (picture.is_decorative) return "";
    if (altMode === "canonical") return picture.alt || "";
    if (altOverride !== null && altOverride !== undefined) return altOverride;
    return inheritedAlt || picture.alt || "";
  }

  function getValue() {
    var alt;
    if (altMode === "override") {
      alt = altOverride === undefined ? null : altOverride;
    } else {
      alt = effectiveAlt();
    }
    return {
      id: picture.id,
      image_path: picture.image_path || "",
      thumb_path: picture.thumb_path,
      display_path: picture.display_path,
      width: picture.width,
      height: picture.height,
      alt: alt,
      caption: captionField.input.value,
      credit: creditField.input.value,
      is_decorative: picture.is_decorative,
      tags: picture.tags,
      content_hash: picture.content_hash,
      deduped: picture.deduped,
    };
  }

  function fireChange() {
    if (typeof opts.onChange === "function") opts.onChange(getValue());
  }

  function setStatus(message, isError) {
    statusEl.textContent = message || "";
    statusEl.className =
      "aimg-picker__status" + (isError ? " aimg-picker__status--error" : "");
    statusEl.setAttribute("role", isError ? "alert" : "status");
  }

  function render() {
    var hasPicture = Boolean(picture.image_path);
    thumbnail.hidden = !hasPicture;
    if (hasPicture) thumbnail.src = picture.thumb_path || picture.image_path;
    else thumbnail.src = "";
    removeBtn.hidden = !hasPicture;
    var fieldsDisabled = !hasPicture || legacy;
    altField.input.disabled = fieldsDisabled || picture.is_decorative;
    // A picture with detail fields builds both lines from them, so an edit
    // here would be lost at the next save on the Pictures page.
    var builtFromDetails = Boolean(picture.details);
    captionField.input.disabled = fieldsDisabled || builtFromDetails;
    creditField.input.disabled = fieldsDisabled || builtFromDetails;
    captionField.hint.textContent = builtFromDetails
      ? "Edit on the Pictures page."
      : "Shown beneath the picture where captions are shown. Leave blank for none.";
    creditField.hint.textContent = builtFromDetails
      ? "Edit on the Pictures page."
      : "Who made or owns the picture, where a credit is shown.";
    decorativeInput.disabled = fieldsDisabled;
    inheritBtn.hidden = !(
      altMode === "override" &&
      hasPicture &&
      !legacy &&
      altOverride !== null &&
      altOverride !== undefined
    );
    if (legacy) {
      setStatus(
        "This picture is a legacy address, not in the picture library. " +
          "Choose or upload a library picture to replace it.",
        false,
      );
    }
    altField.hint.textContent = picture.is_decorative
      ? "Decorative pictures carry no alt text."
      : altMode === "override" &&
          (altOverride === null || altOverride === undefined)
        ? inheritedAlt
          ? "Inheriting the picture's own alt text: " + inheritedAlt
          : "No alt text yet. Add one here, or mark the picture decorative."
        : "A short description of the picture for screen readers.";
  }

  function applyPicture(next, keepAltOverride) {
    var lib = library();
    picture = lib ? lib.normalisePicture(next) : Object.assign({}, picture, next);
    legacy = Boolean(picture.image_path) && isLegacyPath(picture.image_path);
    inheritedAlt = picture.alt;
    if (!keepAltOverride) {
      altOverride = altMode === "snapshot" ? picture.alt : null;
    }
    altField.input.value =
      altMode === "canonical" ? picture.alt || "" : altOverride || "";
    captionField.input.value = picture.caption || "";
    creditField.input.value = picture.credit || "";
    decorativeInput.checked = picture.is_decorative;
    render();
  }

  function clearPicture() {
    picture = {
      id: null,
      image_path: "",
      thumb_path: null,
      display_path: null,
      width: null,
      height: null,
      alt: null,
      caption: null,
      credit: null,
      is_decorative: false,
      tags: null,
      content_hash: null,
      deduped: false,
    };
    altOverride = null;
    inheritedAlt = null;
    legacy = false;
    altField.input.value = "";
    captionField.input.value = "";
    creditField.input.value = "";
    decorativeInput.checked = false;
    setStatus("");
    render();
    fireChange();
  }

  function saveMetadata(fields) {
    if (!picture.id || legacy) return Promise.resolve(null);
    var save = opts.saveMetadata;
    if (!save) {
      var admin = globalScope.Admin;
      if (!admin || !admin.api || typeof admin.api.put !== "function") {
        return Promise.reject(
          new Error("Picture details could not be saved: a script is missing."),
        );
      }
      save = function (id, body) {
        return admin.api.put("/pictures/" + id, body);
      };
    }
    return Promise.resolve(save(picture.id, fields)).then(function (updated) {
      if (updated && typeof updated === "object") {
        var lib = library();
        var normalised = lib ? lib.normalisePicture(updated) : updated;
        picture.alt = normalised.alt;
        picture.caption = normalised.caption;
        picture.credit = normalised.credit;
        picture.is_decorative = normalised.is_decorative;
        picture.tags = normalised.tags;
        inheritedAlt = picture.alt;
        render();
      }
      return updated;
    });
  }

  function metadataChanged(field, value) {
    var body = {};
    body[field] = value === "" ? null : value;
    setStatus("Saving picture details…", false);
    saveMetadata(body)
      .then(function () {
        setStatus("Picture details saved.", false);
        fireChange();
      })
      .catch(function (err) {
        setStatus(
          "Picture details could not be saved: " + (err.message || "unknown error"),
          true,
        );
      });
  }

  var lib = library();
  if (!lib && !opts.choosePicture && !opts.uploadPicture) {
    chooseBtn.disabled = true;
    uploadBtn.disabled = true;
    setStatus(
      "Pictures are not available on this page: the picture library script " +
        "is missing. Reload the page; do not save until it loads.",
      true,
    );
    if (typeof globalScope.showToast === "function") {
      globalScope.showToast(statusEl.textContent, "error");
    }
  }

  function setBusy(busy, label) {
    chooseBtn.disabled = busy;
    uploadBtn.disabled = busy;
    chooseBtn.textContent = busy ? label || "Working…" : opts.chooseLabel || "Choose Image";
    uploadBtn.textContent = busy ? label || "Uploading…" : "Upload";
  }

  async function uploadFile(file) {
    if (!file) return;
    var upload = opts.uploadPicture || (lib && lib.upload);
    if (!upload) {
      setStatus("Picture upload is not available on this page.", true);
      return;
    }
    setBusy(true, "Uploading…");
    setStatus("Uploading…", false);
    try {
      applyPicture(await upload(file), false);
      setStatus(
        picture.deduped
          ? "That picture was already in the library, so the existing one is used."
          : "Picture uploaded.",
        false,
      );
      fireChange();
    } catch (err) {
      setStatus(err.message || "Upload failed.", true);
    } finally {
      setBusy(false);
      fileInput.value = "";
    }
  }

  chooseBtn.addEventListener("click", async function () {
    var choose = opts.choosePicture || (lib && lib.choose);
    if (!choose) {
      setStatus("The picture library is not available on this page.", true);
      return;
    }
    setBusy(true, "Choosing…");
    setStatus("Choose a picture from the library, or upload a new one.", false);
    try {
      var chosen = await choose();
      if (chosen) {
        applyPicture(chosen, false);
        setStatus("Picture chosen.", false);
        fireChange();
      } else {
        setStatus("");
      }
    } catch (err) {
      setStatus(
        "The picture library could not be opened: " + (err.message || "unknown error"),
        true,
      );
    } finally {
      setBusy(false);
    }
  });

  uploadBtn.addEventListener("click", function () {
    setStatus("Choose a picture in the file window.", false);
    try {
      fileInput.click();
    } catch (err) {
      setStatus(
        "The file window could not be opened: " + (err.message || "unknown error"),
        true,
      );
    }
  });
  fileInput.addEventListener("cancel", function () {
    setStatus("");
    setBusy(false);
  });
  fileInput.addEventListener("change", function () {
    uploadFile(fileInput.files && fileInput.files[0]);
  });

  root.addEventListener("dragover", function (event) {
    if (event && event.preventDefault) event.preventDefault();
    root.className = "aimg-picker aimg-picker--drag";
  });
  root.addEventListener("dragleave", function () {
    root.className = "aimg-picker";
  });
  root.addEventListener("drop", function (event) {
    if (event && event.preventDefault) event.preventDefault();
    root.className = "aimg-picker";
    var files = event && event.dataTransfer && event.dataTransfer.files;
    if (files && files[0]) uploadFile(files[0]);
  });
  root.addEventListener("paste", function (event) {
    var files = event && event.clipboardData && event.clipboardData.files;
    if (files && files[0]) {
      if (event.preventDefault) event.preventDefault();
      uploadFile(files[0]);
    }
  });

  removeBtn.addEventListener("click", clearPicture);

  inheritBtn.addEventListener("click", function () {
    altOverride = null;
    altField.input.value = "";
    render();
    fireChange();
  });

  altField.input.addEventListener("input", function () {
    if (altMode === "canonical") {
      picture.alt = altField.input.value;
    } else {
      altOverride = altField.input.value;
    }
    render();
    fireChange();
  });
  altField.input.addEventListener("change", function () {
    if (altMode === "canonical" && !picture.is_decorative) {
      metadataChanged("alt", altField.input.value.trim());
    }
  });
  captionField.input.addEventListener("input", function () {
    picture.caption = captionField.input.value;
    fireChange();
  });
  captionField.input.addEventListener("change", function () {
    metadataChanged("caption", captionField.input.value.trim());
  });
  creditField.input.addEventListener("input", function () {
    picture.credit = creditField.input.value;
    fireChange();
  });
  creditField.input.addEventListener("change", function () {
    metadataChanged("credit", creditField.input.value.trim());
  });
  decorativeInput.addEventListener("change", function () {
    picture.is_decorative = decorativeInput.checked;
    if (picture.is_decorative) {
      picture.alt = null;
      inheritedAlt = null;
      if (altMode !== "override") altOverride = "";
      altField.input.value = "";
    }
    render();
    var body = { is_decorative: picture.is_decorative };
    if (picture.is_decorative) body.alt = null;
    setStatus("Saving picture details…", false);
    saveMetadata(body)
      .then(function () {
        setStatus("Picture details saved.", false);
        fireChange();
      })
      .catch(function (err) {
        setStatus(
          "Picture details could not be saved: " + (err.message || "unknown error"),
          true,
        );
      });
  });

  render();

  // A stored path without a registry id (a thumbnail column, a map image)
  // is looked up once, so caption, credit and the inherited alt are the
  // registry values rather than blanks that would overwrite them.
  function lookupStoredPicture() {
    if (!picture.image_path || picture.id || legacy) return;
    var lookup = opts.lookupPicture;
    if (!lookup) {
      if (!lib || typeof lib.fetchPage !== "function") return;
      lookup = function (path) {
        return lib
          .fetchPage({ search: path, limit: 60 })
          .then(function (result) {
            var items = (result && result.items) || [];
            return (
              items.find(function (item) {
                return (
                  item.image_path === path ||
                  item.thumb_path === path ||
                  item.display_path === path
                );
              }) || null
            );
          });
      };
    }
    Promise.resolve(lookup(picture.image_path))
      .then(function (found) {
        if (!found || !found.id) return;
        var keepOverride = altOverride;
        var keepCaption = captionField.input.value;
        var keepCredit = creditField.input.value;
        applyPicture(found, true);
        altOverride = keepOverride;
        if (opts.initialCaption !== undefined) captionField.input.value = keepCaption;
        if (opts.initialCredit !== undefined) creditField.input.value = keepCredit;
        altField.input.value =
          altMode === "canonical" ? picture.alt || "" : altOverride || "";
        render();
      })
      .catch(function (err) {
        setStatus(
          "This picture's library details could not be loaded: " +
            (err.message || "unknown error"),
          true,
        );
      });
  }
  lookupStoredPicture();

  return {
    getValue: getValue,
    clear: clearPicture,
    setValue: function (pathOrPicture, alt, thumb, caption, size) {
      if (pathOrPicture && typeof pathOrPicture === "object") {
        applyPicture(pathOrPicture, false);
        if (alt !== undefined) {
          altOverride = alt;
          altField.input.value = alt || "";
          render();
        }
        lookupStoredPicture();
        fireChange();
        return;
      }
      applyPicture(
        {
          id: null,
          image_path: pathOrPicture || "",
          thumb_path: thumb || null,
          display_path: size && size.display !== undefined ? size.display : null,
          width: size && size.width !== undefined ? size.width : null,
          height: size && size.height !== undefined ? size.height : null,
          alt: null,
          caption: caption || null,
          credit: null,
          is_decorative: false,
          tags: null,
          content_hash: null,
          deduped: false,
        },
        true,
      );
      altOverride = alt === undefined ? null : alt;
      altField.input.value = alt || "";
      render();
      lookupStoredPicture();
      fireChange();
    },
  };
};

/**
 * Mount a picker inside a titled card, the shape thumbnail fields use in
 * an editor sidebar.
 *
 * @param {Element} container
 * @param {object} opts  picker options, plus {title}
 * @returns {{getValue: function, setValue: function, clear: function}|null}
 */
AdminImagePicker.mountCard = function (container, opts) {
  opts = opts || {};
  if (!container || typeof container.appendChild !== "function") return null;
  var card = document.createElement("div");
  card.className = "admin-form-card admin-form-card--stacked";
  var title = document.createElement("div");
  title.className = "admin-form-card__title";
  title.textContent = opts.title || "Thumbnail";
  card.appendChild(title);
  var mount = document.createElement("div");
  card.appendChild(mount);
  container.appendChild(card);
  return AdminImagePicker.mount(mount, opts);
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminImagePicker;
}
