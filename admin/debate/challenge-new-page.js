// The new-challenge form of popular-challenges/new.html and academic-challenges/new.html.
// The element IDs come from those pages' HTML, and the Admin* globals from the
// scripts that each page loads before this module.

import { readChallengeType } from "./challenge-types.js";

const type = readChallengeType();
const noun = `${type.adjective.toLowerCase()} challenge`;

// A document field is JSON text in its column plus a format marker.
// The shared mount fills a host element with the editor; a missing
// editor is a visible error and blocks saving, never a silent
// plain-text field.
function documentHasContent(node) {
  if (!node || typeof node !== "object") return false;
  if (typeof node.text === "string" && node.text.trim()) return true;
  if (["figure", "video", "table", "pullQuote"].includes(node.type)) return true;
  return Object.values(node).some(documentHasContent);
}

function editorIsEmpty(editor) {
  if (!editor) return true;
  if (typeof editor.isEmpty === "function") return editor.isEmpty();
  return !documentHasContent(editor.getValue());
}

function mountDocumentEditor(element, value, features, onChange, formError) {
  if (typeof AdminEditorUtils.mountRichTextEditor !== "function") {
    formError.textContent =
      "The rich-text editor failed to load. Reload the page before writing.";
    formError.style.display = "block";
    return null;
  }
  // The editor mounts into a container, so the textarea gives up its
  // place and id to a host element.
  let host = element;
  if (element.tagName === "TEXTAREA" && element.replaceWith) {
    host = document.createElement("div");
    host.className = "admin-rich-text-field";
    host.id = element.id;
    element.replaceWith(host);
  }
  const editor = AdminEditorUtils.mountRichTextEditor(host, {
    value, features, onChange,
    onInsertPicture: function (handle) {
      if (typeof AdminInsertImage !== "undefined") {
        AdminInsertImage.insertIntoEditor(handle);
      } else {
        formError.textContent =
          "Insert Image is not available: its script is missing from this page. Reload the page.";
        formError.style.display = "block";
      }
    },
    uploadPicture: function (file) { return AdminPictureLibrary.upload(file); },
  });
  host.richTextEditor = editor;
  return editor;
}

function guardUnsavedChanges(isDirty) {
  if (!window.addEventListener) return;
  window.addEventListener("beforeunload", function (event) {
    if (isDirty()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
}


async function showPage() {
  AdminLayout.injectSidebar(document.querySelector(".admin-shell"), type.resource);
  const ok = await AdminAuth.requireSession();
  if (!ok) return;

  const titleInput = document.getElementById('challenge-title');
  const slugInput = document.getElementById('challenge-slug');
  const formError = document.getElementById('form-error');
  const submitStatus = document.getElementById('submit-status');
  const titleError = document.getElementById('title-error');
  const slugError = document.getElementById('slug-error');
  const challengePicker = AdminImagePicker.mount(document.getElementById('challenge-picker'), { initialPath: '', altMode: 'snapshot' });

  let bodyDirty = false;
  const markDirty = function () { bodyDirty = true; };
  guardUnsavedChanges(function () { return bodyDirty; });

  // A new summary and body are structured documents.
  const summaryEditor = mountDocumentEditor(
    document.getElementById('challenge-summary'),
    { version: 1, blocks: [] },
    { table: false, picture: false, pullQuote: false, cite: false, footnote: false, identifier: false, video: false }, markDirty, formError,
  );
  const bodyEditor = mountDocumentEditor(
    document.getElementById('challenge-body'),
    { version: 1, blocks: [] }, { pullQuote: false, footnote: false, identifier: false, video: false }, markDirty, formError,
  );
  document.getElementById('summary-hint').textContent =
    'A short overview of the challenge. Write in the editor: headings, bold, italic, highlight, links, lists and block quotes.';
  document.getElementById('body-hint').textContent =
    "The full challenge shown on the challenge's own page. Write in the editor: headings, bold, italic, highlight, links, lists, block quotes and tables, with citations and figures inserted from the panels.";

  function editorsReady() {
    if (summaryEditor && !summaryEditor.error && bodyEditor && !bodyEditor.error) return true;
    formError.textContent =
      'The rich-text editor failed to load. Reload the page before saving.';
    formError.style.display = 'block';
    return false;
  }

  // An empty new document posts neither the field nor its marker.
  function documentValue(editor) {
    return editorIsEmpty(editor) ? undefined : JSON.stringify(editor.getValue());
  }
  function documentFormat(editor) {
    return editorIsEmpty(editor) ? undefined : 'document';
  }

  AdminInsertImage.wireRichText('#insert-image-btn', function () { return bodyEditor; });

  // Images panel — mounted after the insert flow so inserts and the
  // panel share the body field
  if (typeof AdminFigureCaptions !== "undefined") {
    AdminFigureCaptions.mount(
      document.getElementById('challenge-images-mount'),
      { editor: function () { return bodyEditor; } },
    );
  } else {
    const imagesMount = document.getElementById('challenge-images-mount');
    imagesMount.textContent =
      'The Images panel could not load: its script is missing from this page. Reload the page.';
    imagesMount.setAttribute('role', 'alert');
  }

  const mlaSourcesPanel = AdminMlaSources.mount(
    document.getElementById('mla-sources-mount'),
    { initialSourceIds: [], editor: function () { return bodyEditor; } }
  );

  const formattingRefMount = document.createElement('div');
  const sidebarEl = document.querySelector('.admin-form-grid__sidebar');
  sidebarEl.appendChild(formattingRefMount);
  AdminShortcodeHelp.mountFormattingReference(formattingRefMount);

  AdminEditorUtils.wireAutoSlug(titleInput, slugInput);

  function clearErrors() {
    formError.style.display = 'none';
    formError.textContent = '';
    titleError.style.display = 'none';
    titleError.textContent = '';
    slugError.style.display = 'none';
    slugError.textContent = '';
    titleInput.classList.remove('admin-input--error');
    slugInput.classList.remove('admin-input--error');
  }

  function showFieldError(input, errorEl, message) {
    input.classList.add('admin-input--error');
    errorEl.textContent = message;
    errorEl.style.display = 'block';
  }

  function validate() {
    clearErrors();
    if (!editorsReady()) return false;
    let valid = true;
    if (!titleInput.value.trim()) {
      showFieldError(titleInput, titleError, 'Title is required.');
      valid = false;
    }
    if (!slugInput.value.trim()) {
      showFieldError(slugInput, slugError, 'Slug is required.');
      valid = false;
    } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugInput.value.trim())) {
      showFieldError(slugInput, slugError, 'Slug must be lowercase letters, numbers, and hyphens.');
      valid = false;
    }
    return valid;
  }

  function buildPayload(publish) {
    const rankVal = document.getElementById('challenge-rank').value.trim();
    return {
      challenge_title: titleInput.value.trim(),
      slug: slugInput.value.trim(),
      challenge_summary: documentValue(summaryEditor),
      challenge_summary_format: documentFormat(summaryEditor),
      challenge_body: documentValue(bodyEditor),
      challenge_body_format: documentFormat(bodyEditor),
      challenge_picture: challengePicker ? challengePicker.getValue().image_path || undefined : undefined,
      challenge_picture_alt: challengePicker ? challengePicker.getValue().alt || undefined : undefined,
      challenge_picture_caption: challengePicker ? challengePicker.getValue().caption || undefined : undefined,
      challenge_rank_number: rankVal ? parseInt(rankVal, 10) : undefined,
      metadata_keywords: document.getElementById('challenge-keywords').value.trim() || undefined,
      published_draft: publish ? 1 : 0,
      mla_source_ids: mlaSourcesPanel.getSelectedIds()
    };
  }

  async function submit(publish) {
    // Ctrl+Enter ignores the disabled state of a button, and a
    // second POST makes a second record.
    if (document.getElementById("btn-save-draft").disabled) return;
    clearErrors();
    submitStatus.textContent = '';
    if (!validate()) { titleInput.focus(); return; }
    bodyDirty = false;

    const payload = buildPayload(publish);
    const btnSave = document.getElementById('btn-save-draft');
    const btnPublish = document.getElementById('btn-publish');
    btnSave.disabled = true;
    btnPublish.disabled = true;
    submitStatus.textContent = 'Saving…';

    try {
      const result = await Admin.api.post(`/${type.resource}`, payload);
      submitStatus.innerHTML = `<span style="color:var(--admin-success)">${type.adjective} challenge created successfully!</span>`;
      setTimeout(function () {
        window.location.href = 'edit-[id].html?id=' + result.id;
      }, 800);
    } catch (err) {
      formError.textContent = `Failed to save ${noun}: ${err.message}`;
      formError.style.display = 'block';
      submitStatus.textContent = '';
      btnSave.disabled = false;
      btnPublish.disabled = false;
    }
  }

  document.getElementById('btn-save-draft').addEventListener('click', function () { submit(false); });
  document.getElementById('btn-publish').addEventListener('click', function () { submit(true); });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submit(e.shiftKey);
    }
  });
}

document.addEventListener("DOMContentLoaded", showPage);
