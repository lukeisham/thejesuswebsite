// The edit form of popular-challenges/edit-[id].html and academic-challenges/edit-[id].html.
// Needs the Admin* globals that each page loads before this module.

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

// A body that is not yet converted stays Markdown in its textarea
// under a banner, and saving keeps its format marker unchanged: no
// lossy conversion happens by opening the editor. A document that
// cannot be read is shown as stored text the same way.
function parseDocument(raw) {
  try {
    return { ok: true, value: JSON.parse(raw || "{}") };
  } catch (err) {
    return { ok: false, value: null };
  }
}

function notConvertedBanner(unreadable) {
  const banner = document.createElement('div');
  banner.className = 'admin-form-hint';
  banner.setAttribute('role', 'note');
  banner.textContent = unreadable
    ? 'Not yet converted: this field could not be read as a document, so it is shown as stored text below. Saving keeps its format unchanged.'
    : 'Not yet converted: this field is still Markdown. Edit it as Markdown below; saving keeps its format unchanged until conversion.';
  return banner;
}


async function showPage() {
  AdminLayout.injectSidebar(document.querySelector(".admin-shell"), type.resource);
  const main = document.getElementById('edit-content');

  const ok = await AdminAuth.requireSession();
  if (!ok) {
    main.innerHTML = '<div class="admin-error" role="alert">Unable to verify session.</div>';
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const challengeId = params.get('id');

  if (!challengeId) {
    main.innerHTML = '<div class="admin-error" role="alert">No challenge ID specified. <a href="index.html">Go back</a>.</div>';
    return;
  }

  let data;
  try {
    data = await Admin.api.get(`/${type.resource}/admin/${challengeId}`);
  } catch (err) {
    const loadError = document.createElement('div');
    loadError.className = 'admin-error';
    loadError.setAttribute('role', 'alert');
    loadError.textContent = `Failed to load ${noun}: ${err.message}`;
    main.textContent = '';
    main.appendChild(loadError);
    return;
  }

  if (!data) {
    main.innerHTML = `<div class="admin-error" role="alert">${type.adjective} challenge not found. <a href="index.html">Go back</a>.</div>`;
    return;
  }

  main.innerHTML = '';

  const formError = document.createElement('div');
  formError.className = 'admin-error';
  formError.style.display = 'none';
  formError.setAttribute('role', 'alert');
  formError.setAttribute('aria-live', 'assertive');
  formError.id = 'form-error';
  main.appendChild(formError);

  const form = document.createElement('form');
  form.className = 'admin-form-grid';
  form.setAttribute('novalidate', '');
  main.appendChild(form);

  const mainCol = document.createElement('div');
  mainCol.className = 'admin-form-grid__main';
  form.appendChild(mainCol);

  const contentCard = document.createElement('div');
  contentCard.className = 'admin-form-card';
  mainCol.appendChild(contentCard);

  const cardTitle = document.createElement('div');
  cardTitle.className = 'admin-form-card__title';
  cardTitle.textContent = 'Content';
  contentCard.appendChild(cardTitle);

  function formGroup(label, id, inputType, placeholder, hint, isTextarea, value, spellcheck) {
    const div = document.createElement('div');
    div.className = 'admin-form-group';

    const lbl = document.createElement('label');
    lbl.className = 'admin-form-group__label';
    lbl.setAttribute('for', id);
    lbl.textContent = label;
    div.appendChild(lbl);

    const hintId = id + '-hint';
    const errId = id + '-error';

    let input;
    if (isTextarea) {
      input = document.createElement('textarea');
      input.className = 'admin-textarea';
      input.rows = 8;
      input.spellcheck = true;
    } else {
      input = document.createElement('input');
      input.className = 'admin-input';
      input.type = inputType || 'text';
      input.spellcheck = spellcheck === true;
    }
    input.id = id;
    input.placeholder = placeholder || '';
    input.setAttribute('aria-describedby', hintId + ' ' + errId);
    if (value !== undefined && value !== null) input.value = value;
    div.appendChild(input);

    if (hint) {
      const hintEl = document.createElement('span');
      hintEl.className = 'admin-form-hint';
      hintEl.id = hintId;
      hintEl.textContent = hint;
      div.appendChild(hintEl);
    }

    const errEl = document.createElement('span');
    errEl.className = 'admin-form-hint';
    errEl.id = errId;
    errEl.style.display = 'none';
    errEl.style.color = 'var(--admin-danger)';
    errEl.setAttribute('role', 'alert');
    div.appendChild(errEl);

    return div;
  }

  contentCard.appendChild(formGroup('Title *', 'challenge-title', 'required', type.titleExample, 'The challenge title shown in headings and search results.', false, data.challenge_title || '', true));
  contentCard.appendChild(formGroup('Slug *', 'challenge-slug', 'required', type.slugExample, 'URL-friendly identifier.', false, data.slug || ''));
  const summaryDocument = data.challenge_summary_format === 'document'
    ? parseDocument(data.challenge_summary) : { ok: false, value: null };
  const bodyDocument = data.challenge_body_format === 'document'
    ? parseDocument(data.challenge_body) : { ok: false, value: null };
  const summaryHint = summaryDocument.ok
    ? 'A short overview of the challenge. Write in the editor: headings, bold, italic, highlight, links, lists and block quotes.'
    : 'A short overview of the challenge.';
  const bodyHint = bodyDocument.ok
    ? 'The full challenge shown on the challenge’s own page. Write in the editor: headings, bold, italic, highlight, links, lists, block quotes and tables, with citations and figures inserted from the panels.'
    : 'The full challenge shown on the challenge’s own page. Supports [figure] images and [mla:N] inline citations.';
  const summaryGroup = formGroup('Summary', 'challenge-summary', '', 'Write a brief summary…', summaryHint, true, summaryDocument.ok ? '' : data.challenge_summary || '');
  if (!summaryDocument.ok) {
    summaryGroup.appendChild(notConvertedBanner(data.challenge_summary_format === 'document'));
  }
  contentCard.appendChild(summaryGroup);
  const bodyGroup = formGroup('Body', 'challenge-body', '', 'Write the full challenge here…', bodyHint, true, bodyDocument.ok ? '' : data.challenge_body || '');
  if (!bodyDocument.ok) {
    bodyGroup.appendChild(notConvertedBanner(data.challenge_body_format === 'document'));
  }
  const insertBtn = document.createElement('button');
  insertBtn.type = 'button';
  insertBtn.className = 'admin-btn admin-btn--secondary admin-btn--sm aimg-insert-btn';
  insertBtn.id = 'insert-image-btn';
  insertBtn.textContent = 'Insert Image';
  bodyGroup.appendChild(insertBtn);
  contentCard.appendChild(bodyGroup);

  let bodyDirty = false;
  const markDirty = function () { bodyDirty = true; };
  guardUnsavedChanges(function () { return bodyDirty; });
  const summaryEditor = summaryDocument.ok
    ? mountDocumentEditor(document.getElementById('challenge-summary'), summaryDocument.value, { table: false, picture: false, pullQuote: false, cite: false, footnote: false, identifier: false, video: false }, markDirty, formError)
    : null;
  const bodyEditor = bodyDocument.ok
    ? mountDocumentEditor(document.getElementById('challenge-body'), bodyDocument.value, { pullQuote: false, footnote: false, identifier: false, video: false }, markDirty, formError)
    : null;

  function editorsReady() {
    if ((!summaryDocument.ok || (summaryEditor && !summaryEditor.error)) &&
        (!bodyDocument.ok || (bodyEditor && !bodyEditor.error))) return true;
    formError.textContent =
      'The rich-text editor failed to load. Reload the page before saving.';
    formError.style.display = 'block';
    return false;
  }

  // An emptied document sends null, as emptied fields do here, with
  // the document marker; a Markdown field sends its text and its
  // existing marker, unchanged.
  function fieldValue(editor, parsed, elementId) {
    if (parsed.ok) return editorIsEmpty(editor) ? null : JSON.stringify(editor.getValue());
    return document.getElementById(elementId).value.trim() || null;
  }
  function fieldFormat(parsed, storedFormat) {
    return parsed.ok ? 'document' : storedFormat || "markdown";
  }
  contentCard.appendChild((function() {
      const picGroup = document.createElement('div');
      picGroup.className = 'admin-form-group';
      const picLabel = document.createElement('label');
      picLabel.className = 'admin-form-group__label';
      picLabel.textContent = 'Picture';
      picGroup.appendChild(picLabel);
      const picContainer = document.createElement('div');
      picContainer.id = 'challenge-picker';
      picGroup.appendChild(picContainer);
      const picHint = document.createElement('span');
      picHint.className = 'admin-form-hint';
      picHint.id = 'picture-hint';
      picHint.textContent = 'Choose a picture from the library or upload one for this challenge.';
      picGroup.appendChild(picHint);
      return picGroup;
  })());

  const challengePicker = AdminImagePicker.mount(document.getElementById('challenge-picker'), { altMode: 'snapshot', initialPath: data.challenge_picture || '', initialAlt: data.challenge_picture_alt || '', initialCaption: data.challenge_picture_caption || '' });

  const sidebar = document.createElement('div');
  sidebar.className = 'admin-form-grid__sidebar';
  form.appendChild(sidebar);

  const mlaCard = document.createElement('div');
  mlaCard.className = 'admin-form-card';
  sidebar.appendChild(mlaCard);

  const mlaTitle = document.createElement('div');
  mlaTitle.className = 'admin-form-card__title';
  mlaTitle.textContent = 'Bibliography';
  mlaCard.appendChild(mlaTitle);

  const mlaMount = document.createElement('div');
  mlaMount.id = 'mla-sources-mount';
  mlaCard.appendChild(mlaMount);

  const rankCard = document.createElement('div');
  rankCard.className = 'admin-form-card';
  rankCard.style.marginTop = 'var(--space-md)';
  sidebar.appendChild(rankCard);

  const rankTitle = document.createElement('div');
  rankTitle.className = 'admin-form-card__title';
  rankTitle.textContent = 'Ranking';
  rankCard.appendChild(rankTitle);

  rankCard.appendChild(formGroup('Rank Number', 'challenge-rank', 'number', 'e.g. 1', 'Numeric rank for ordering (lower = higher priority).', false, data.challenge_rank_number != null ? String(data.challenge_rank_number) : ''));

  const metaCard = document.createElement('div');
  metaCard.className = 'admin-form-card';
  metaCard.style.marginTop = 'var(--space-md)';
  sidebar.appendChild(metaCard);

  const metaTitle = document.createElement('div');
  metaTitle.className = 'admin-form-card__title';
  metaTitle.textContent = 'Metadata';
  metaCard.appendChild(metaTitle);

  metaCard.appendChild(formGroup('Keywords', 'challenge-keywords', '', type.keywordsExample, 'Comma-separated search keywords.', false, data.metadata_keywords || ''));

  const actions = document.createElement('div');
  actions.className = 'admin-form-actions';
  main.appendChild(actions);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'admin-btn admin-btn--primary';
  saveBtn.textContent = 'Save Changes';
  actions.appendChild(saveBtn);

  const publishBtn = document.createElement('button');
  publishBtn.type = 'button';
  publishBtn.className = 'admin-btn admin-btn--secondary';
  actions.appendChild(publishBtn);

  const badgeSlot = document.createElement('span');
  actions.appendChild(badgeSlot);

  function showState(published) {
    data.published_draft = published;
    publishBtn.textContent = published ? 'Unpublish' : 'Publish';
    badgeSlot.replaceChildren(Admin.statusBadge(published));
  }
  showState(data.published_draft ? 1 : 0);

  const cancelLink = document.createElement('a');
  cancelLink.className = 'admin-btn admin-btn--ghost';
  cancelLink.href = 'index.html';
  cancelLink.textContent = 'Cancel';
  actions.appendChild(cancelLink);

  const submitStatus = document.createElement('div');
  submitStatus.id = 'submit-status';
  submitStatus.setAttribute('role', 'status');
  submitStatus.setAttribute('aria-live', 'polite');
  submitStatus.style.cssText = 'margin-top:var(--space-md);text-align:center;';
  main.appendChild(submitStatus);

  const deleteSection = document.createElement('div');
  deleteSection.className = 'admin-delete-section';
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'admin-btn admin-btn--danger';
  deleteBtn.textContent = `Delete ${type.adjective} Challenge`;
  deleteBtn.addEventListener('click', async function () {
    if (!confirm(`Are you sure you want to permanently delete this ${noun}? This cannot be undone.`)) return;
    deleteBtn.disabled = true;
    deleteBtn.textContent = 'Deleting…';
    try {
      await Admin.api.del(`/${type.resource}/${challengeId}`);
      window.location.href = 'index.html';
    } catch (err) {
      formError.textContent = 'Failed to delete: ' + err.message;
      formError.style.display = 'block';
      deleteBtn.disabled = false;
      deleteBtn.textContent = `Delete ${type.adjective} Challenge`;
    }
  });
  deleteSection.appendChild(deleteBtn);
  main.appendChild(deleteSection);

  const titleInput = document.getElementById('challenge-title');
  const slugInput = document.getElementById('challenge-slug');
  const titleErr = document.getElementById('challenge-title-error');
  const slugErr = document.getElementById('challenge-slug-error');

  if (bodyDocument.ok) {
    AdminInsertImage.wireRichText('#insert-image-btn', function () { return bodyEditor; });
  } else {
    AdminInsertImage.wire('#insert-image-btn', '#challenge-body');
  }

  // Images panel — mounted after the insert flow so inserts and the
  // panel share the body field
  AdminEditorUtils.mountFigureCaptionsPanel(sidebar, bodyDocument.ok ? { editor: function () { return bodyEditor; } } : 'challenge-body');

  // MLA Bibliography panel — preload with this challenge's linked sources
  const mlaSourcesPanel = AdminMlaSources.mount(
    document.getElementById('mla-sources-mount'),
    { initialSourceIds: (data.mla_sources || []).map(function (s) { return s.id; }), editor: function () { return bodyEditor; } }
  );

  const formattingRefMount = document.createElement('div');
  sidebar.appendChild(formattingRefMount);
  AdminShortcodeHelp.mountFormattingReference(formattingRefMount);

  AdminEditorUtils.wireAutoSlug(titleInput, slugInput);

  function clearErrors() {
    formError.style.display = 'none';
    formError.textContent = '';
    titleErr.style.display = 'none';
    titleErr.textContent = '';
    slugErr.style.display = 'none';
    slugErr.textContent = '';
    titleInput.classList.remove('admin-input--error');
    slugInput.classList.remove('admin-input--error');
  }

  function validate() {
    clearErrors();
    if (!editorsReady()) return false;
    let valid = true;
    if (!titleInput.value.trim()) {
      titleErr.textContent = 'Title is required.';
      titleErr.style.display = 'block';
      titleInput.classList.add('admin-input--error');
      valid = false;
    }
    if (!slugInput.value.trim()) {
      slugErr.textContent = 'Slug is required.';
      slugErr.style.display = 'block';
      slugInput.classList.add('admin-input--error');
      valid = false;
    }
    return valid;
  }

  function buildPayload() {
    const rankVal = document.getElementById('challenge-rank').value.trim();
    // Emptied fields send null: pickWritable skips undefined. An absent
    // picker stays undefined so it never wipes the stored image.
    return {
      challenge_title: titleInput.value.trim(),
      slug: slugInput.value.trim(),
      challenge_summary: fieldValue(summaryEditor, summaryDocument, 'challenge-summary'),
      challenge_summary_format: fieldFormat(summaryDocument, data.challenge_summary_format),
      challenge_body: fieldValue(bodyEditor, bodyDocument, 'challenge-body'),
      challenge_body_format: fieldFormat(bodyDocument, data.challenge_body_format),
      challenge_picture: challengePicker ? challengePicker.getValue().image_path || null : undefined,
      challenge_picture_alt: challengePicker ? challengePicker.getValue().alt || null : undefined,
      challenge_picture_caption: challengePicker ? challengePicker.getValue().caption || null : undefined,
      challenge_rank_number: rankVal ? parseInt(rankVal, 10) : null,
      metadata_keywords: document.getElementById('challenge-keywords').value.trim() || null,
      mla_source_ids: mlaSourcesPanel.getSelectedIds()
    };
  }

  saveBtn.addEventListener('click', async function () {
    clearErrors();
    submitStatus.textContent = '';
    if (!validate()) { titleInput.focus(); return; }
    bodyDirty = false;
    saveBtn.disabled = true;
    publishBtn.disabled = true;
    submitStatus.textContent = 'Saving…';
    try {
      await Admin.api.put(`/${type.resource}/${challengeId}`, buildPayload());
      submitStatus.innerHTML = '<span style="color:var(--admin-success)">Saved successfully.</span>';
    } catch (err) {
      formError.textContent = 'Failed to save: ' + err.message;
      formError.style.display = 'block';
    } finally {
      saveBtn.disabled = false;
      publishBtn.disabled = false;
    }
  });

  publishBtn.addEventListener('click', async function () {
    clearErrors();
    submitStatus.textContent = '';
    // Unpublish sends no form, so an invalid field cannot keep a page online.
    const unpublishing = Boolean(data.published_draft);
    if (!unpublishing && !validate()) { titleInput.focus(); return; }
    bodyDirty = false;
    publishBtn.disabled = true;
    saveBtn.disabled = true;

    let step = 'Publish action failed: ';
    try {
      if (unpublishing) {
        await Admin.unpublishItem(type.resource, challengeId);
      } else {
        step = 'Failed to save before publish: ';
        await Admin.api.put(`/${type.resource}/${challengeId}`, buildPayload());
        step = 'Publish action failed: ';
        await Admin.publishItem(type.resource, challengeId);
      }
      showState(unpublishing ? 0 : 1);
      submitStatus.innerHTML = '<span style="color:var(--admin-success)">' + (unpublishing ? 'Unpublished.' : 'Published!') + '</span>';
    } catch (err) {
      formError.textContent = step + err.message;
      formError.style.display = 'block';
    } finally {
      publishBtn.disabled = false;
      saveBtn.disabled = false;
    }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      saveBtn.click();
    }
  });
}

document.addEventListener("DOMContentLoaded", showPage);
