// Shared editor scaffold. Edit pages: the session-check / id-param / data-load
// boundary and the save/publish/delete/Ctrl+Enter wiring. New pages: the
// session check and the create/publish/Ctrl+Enter wiring. Per-type form
// assembly and payload building stay in each editor file via callbacks (JS-5:
// only goes through Admin.api.*, never fetch() directly).
//
// Called by the record editor pages and admin-record-form.js, which must load
// admin.js (Admin.api, Admin.publishItem, Admin.statusBadge), the auth script
// (AdminAuth.requireSession) and admin-layout.js before this file. Both wire
// functions move the buttons to the top bar (AdminLayout.pinEditorActions).

window.AdminEditorScaffold = {};

var AdminEditorScaffold = window.AdminEditorScaffold;

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// JS-6: message text (which may carry err.message) goes in via textContent,
// never innerHTML. The optional back link is appended after the message.
function renderBoundaryError(main, message, backHref) {
  var box = document.createElement("div");
  box.className = "admin-error";
  box.setAttribute("role", "alert");
  box.append(message);
  if (backHref) {
    var link = document.createElement("a");
    link.href = backHref;
    link.textContent = "Go back";
    box.append(" ", link, ".");
  }
  main.replaceChildren(box);
}

/**
 * Session check + id param extraction + data load, with the loading/error
 * boundary each editor renders into `config.main` while that's happening.
 *
 * @param {{
 *   main: HTMLElement,
 *   apiPath: string,            e.g. "/evidence/admin/" (id is appended)
 *   entityLabel: string,        lowercase noun, e.g. "evidence" | "essay" | "blog post"
 *   onDataLoaded: function(data, ctx: {id, main}): void,
 *   backHref?: string,          default "index.html"
 *   idParamName?: string,       default "id"
 * }} config
 */
AdminEditorScaffold.initializeEditor = async function (config) {
  config = config || {};
  if (!config.main || !config.apiPath || !config.entityLabel) {
    console.warn(
      "AdminEditorScaffold.initializeEditor: main, apiPath, and entityLabel are required.",
    );
    return;
  }

  var main = config.main;
  var entityLabel = config.entityLabel;
  var backHref = config.backHref || "index.html";
  var idParamName = config.idParamName || "id";

  var ok = await AdminAuth.requireSession();
  if (!ok) {
    renderBoundaryError(main, "Unable to verify session.");
    return;
  }

  var params = new URLSearchParams(window.location.search);
  var id = params.get(idParamName);

  if (!id) {
    renderBoundaryError(main, "No " + entityLabel + " ID specified.", backHref);
    return;
  }

  var data;
  try {
    data = await Admin.api.get(config.apiPath + id);
  } catch (err) {
    renderBoundaryError(main, "Failed to load " + entityLabel + ": " + err.message);
    return;
  }

  if (!data) {
    renderBoundaryError(main, capitalize(entityLabel) + " not found.", backHref);
    return;
  }

  main.innerHTML = "";

  if (typeof config.onDataLoaded === "function") {
    config.onDataLoaded(data, { id: id, main: main });
  } else {
    console.warn(
      "AdminEditorScaffold.initializeEditor: config.onDataLoaded callback missing.",
    );
  }
};

/**
 * Wire the save button, publish/unpublish toggle with its status badge, delete
 * button (optional), and the Ctrl+Enter shortcut. A save never changes the
 * state, and Unpublish saves nothing. Per-type validation and payload assembly
 * stay in the caller via the `validateForm`/`buildPayload` callbacks so this
 * stays a scaffold, not a generic config-driven editor.
 *
 * @param {{
 *   formError: HTMLElement,
 *   submitStatus: HTMLElement,
 *   saveBtn: HTMLElement,
 *   publishBtn: HTMLElement,
 *   validateForm: function(): boolean,   responsible for its own field-level
 *                                         error display + focusing the first
 *                                         invalid field
 *   buildPayload: function(): object,
 *   putPath: string,
 *   publishType: string,          e.g. "evidence" | "essays" | "blog-posts"
 *   recordId: string|number,
 *   data: {published_draft: number},   mutated in place as it toggles
 *   onSaveSuccess?: function(): (void|boolean|Promise<boolean>),
 *                                  runs after each record save; false means
 *                                  that something else on the page did not save
 *   statusSlot?: HTMLElement,      holds the status badge; without it the badge
 *                                  follows the publish button
 *   delete?: {
 *     btn: HTMLElement,
 *     path: string,
 *     confirmMessage: string,
 *     idleLabel: string,
 *     redirectHref?: string,      default "index.html"
 *   },
 * }} config
 */
AdminEditorScaffold.wireFormHandlers = function (config) {
  config = config || {};
  var required = [
    "formError",
    "submitStatus",
    "saveBtn",
    "publishBtn",
    "validateForm",
    "buildPayload",
    "putPath",
    "publishType",
    "recordId",
    "data",
  ];
  var missing = required.filter(function (key) {
    return config[key] === undefined || config[key] === null;
  });
  if (missing.length) {
    console.warn(
      "AdminEditorScaffold.wireFormHandlers: missing required config keys: " +
        missing.join(", "),
    );
    return;
  }

  var formError = config.formError;
  var submitStatus = config.submitStatus;
  var saveBtn = config.saveBtn;
  var publishBtn = config.publishBtn;

  function showError(message) {
    formError.textContent = message;
    formError.style.display = "block";
  }

  function clearFormError() {
    formError.style.display = "none";
    formError.textContent = "";
  }

  // PUT /evidence/:id refuses a version older than the stored one, so the next
  // save from this page must send the version that this save made.
  async function save() {
    var saved = await Admin.api.put(config.putPath, config.buildPayload());
    if (saved && saved.version_update !== undefined) {
      config.data.version_update = saved.version_update;
    }
    if (typeof config.onSaveSuccess !== "function") return true;
    return (await config.onSaveSuccess()) !== false;
  }

  var PARTLY_SAVED = "The record is saved, but another part of the page is not. See the message in its card.";

  var badgeSlot = config.statusSlot || document.createElement("span");
  if (!config.statusSlot) publishBtn.after(badgeSlot);

  function showState(published) {
    config.data.published_draft = published;
    publishBtn.textContent = published ? "Unpublish" : "Publish";
    badgeSlot.replaceChildren(Admin.statusBadge(published));
  }
  showState(config.data.published_draft ? 1 : 0);
  window.AdminLayout?.pinEditorActions(saveBtn, [formError, submitStatus]);

  saveBtn.addEventListener("click", async function () {
    clearFormError();
    submitStatus.textContent = "";
    if (!config.validateForm()) {
      return;
    }
    saveBtn.disabled = true;
    publishBtn.disabled = true;
    submitStatus.textContent = "Saving…";
    try {
      if (await save()) {
        submitStatus.innerHTML =
          '<span style="color:var(--admin-success)">Saved successfully.</span>';
      } else {
        submitStatus.textContent = "";
        showError(PARTLY_SAVED);
      }
    } catch (err) {
      showError("Failed to save: " + err.message);
    } finally {
      saveBtn.disabled = false;
      publishBtn.disabled = false;
    }
  });

  publishBtn.addEventListener("click", async function () {
    clearFormError();
    submitStatus.textContent = "";
    var unpublishing = Boolean(config.data.published_draft);
    // Unpublish sends no form, so an invalid field cannot keep a page online.
    if (!unpublishing && !config.validateForm()) {
      return;
    }
    publishBtn.disabled = true;
    saveBtn.disabled = true;

    var step = "Publish action failed: ";
    try {
      if (unpublishing) {
        await Admin.unpublishItem(config.publishType, config.recordId);
      } else {
        step = "Failed to save before publish: ";
        // A record with a part missing does not go live.
        if (!(await save())) {
          showError(PARTLY_SAVED + " It is not published.");
          return;
        }
        step = "Publish action failed: ";
        await Admin.publishItem(config.publishType, config.recordId);
      }
      showState(unpublishing ? 0 : 1);
      submitStatus.innerHTML =
        '<span style="color:var(--admin-success)">' +
        (unpublishing ? "Unpublished." : "Published!") +
        "</span>";
    } catch (err) {
      showError(step + err.message);
    } finally {
      publishBtn.disabled = false;
      saveBtn.disabled = false;
    }
  });

  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      saveBtn.click();
    }
  });

  if (config.delete && config.delete.btn) {
    var del = config.delete;
    del.btn.addEventListener("click", async function () {
      if (!confirm(del.confirmMessage)) return;
      del.btn.disabled = true;
      del.btn.textContent = "Deleting…";
      try {
        await Admin.api.del(del.path);
        window.location.href = del.redirectHref || "index.html";
      } catch (err) {
        showError("Failed to delete: " + err.message);
        del.btn.disabled = false;
        del.btn.textContent = del.idleLabel;
      }
    });
  }
};

/**
 * Session check for a new-record page, whose form is already in the markup.
 *
 * @param {HTMLElement} formError  banner that shows the failure
 * @returns {Promise<boolean>} false when the page must not wire its form
 */
AdminEditorScaffold.requireNewRecordSession = async function (formError) {
  var ok = await AdminAuth.requireSession();
  if (!ok) {
    console.warn(
      "AdminEditorScaffold.requireNewRecordSession: session check failed; form not initialised",
    );
    formError.textContent =
      "Unable to verify session. Please check your connection and try again.";
    formError.style.display = "block";
  }
  return ok;
};

/**
 * Wire the draft button, the publish button, Ctrl+Enter (draft) and
 * Ctrl+Shift+Enter (publish) of a new-record page. On success it opens
 * edit-[id].html beside that page.
 *
 * @param {{
 *   formError: HTMLElement,
 *   submitStatus: HTMLElement,
 *   saveBtn: HTMLElement,
 *   publishBtn: HTMLElement,
 *   validateForm: function(): boolean,   shows field errors and focuses
 *   buildPayload: function(boolean): object,  argument is true to publish
 *   postPath: string,             e.g. "/essays"
 *   entityLabel: string,          lowercase noun, e.g. "essay"
 * }} config
 * @returns {void}
 */
AdminEditorScaffold.wireCreateHandlers = function (config) {
  config = config || {};
  var required = [
    "formError",
    "submitStatus",
    "saveBtn",
    "publishBtn",
    "validateForm",
    "buildPayload",
    "postPath",
    "entityLabel",
  ];
  var missing = required.filter(function (key) {
    return config[key] === undefined || config[key] === null;
  });
  if (missing.length) {
    console.warn(
      "AdminEditorScaffold.wireCreateHandlers: missing required config keys: " +
        missing.join(", "),
    );
    return;
  }

  var formError = config.formError;
  var submitStatus = config.submitStatus;
  var saveBtn = config.saveBtn;
  var publishBtn = config.publishBtn;
  window.AdminLayout?.pinEditorActions(saveBtn, [formError, submitStatus]);

  async function submit(publish) {
    // Ctrl+Enter ignores the disabled state of a button, and a second POST
    // makes a second record.
    if (saveBtn.disabled) return;
    submitStatus.textContent = "";
    submitStatus.classList.remove("admin-submit-status--success");
    if (!config.validateForm()) {
      return;
    }

    var payload = config.buildPayload(publish);
    saveBtn.disabled = true;
    publishBtn.disabled = true;
    submitStatus.textContent = "Saving…";

    try {
      var result = await Admin.api.post(config.postPath, payload);
      submitStatus.textContent =
        capitalize(config.entityLabel) + " created successfully!";
      submitStatus.classList.add("admin-submit-status--success");
      setTimeout(function () {
        window.location.href = "edit-[id].html?id=" + result.id;
      }, 800);
    } catch (err) {
      formError.textContent =
        "Failed to save " + config.entityLabel + ": " + err.message;
      formError.style.display = "block";
      submitStatus.textContent = "";
      saveBtn.disabled = false;
      publishBtn.disabled = false;
    }
  }

  saveBtn.addEventListener("click", function () {
    submit(false);
  });
  publishBtn.addEventListener("click", function () {
    submit(true);
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      submit(e.shiftKey);
    }
  });
};
