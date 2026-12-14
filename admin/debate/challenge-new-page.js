// The new-challenge form of popular-challenges/new.html and academic-challenges/new.html.
// The element IDs come from those pages' HTML, and the Admin* globals from the
// scripts that each page loads before this module.

import { readChallengeType } from "./challenge-types.js";

const type = readChallengeType();
const noun = `${type.adjective.toLowerCase()} challenge`;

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
  const challengePicker = AdminImagePicker.mount(document.getElementById('challenge-picker'), { initialPath: '', captionField: true });

  AdminInsertImage.wire('#insert-image-btn', '#challenge-body');

  // Images panel — mounted after the insert flow so inserts and the
  // panel share one textarea
  AdminFigureCaptions.mount(
    document.getElementById('challenge-images-mount'),
    { textareaId: 'challenge-body' },
  );

  const mlaSourcesPanel = AdminMlaSources.mount(
    document.getElementById('mla-sources-mount'),
    { initialSourceIds: [] }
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
      challenge_summary: document.getElementById('challenge-summary').value.trim() || undefined,
      challenge_body: document.getElementById('challenge-body').value.trim() || undefined,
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

    const payload = buildPayload(publish);
    const btnSave = document.getElementById('btn-save-draft');
    const btnPublish = document.getElementById('btn-publish');
    btnSave.disabled = true;
    btnPublish.disabled = true;
    submitStatus.textContent = 'Saving…';

    try {
      const result = await Admin.api.post(`/${type.resource}`, payload);
      if (publish) {
        const pageError = await Admin.syncPublicPage(type.resource, result.id);
        // An alert, because the redirect below would remove a banner.
        if (pageError) alert(pageError);
      }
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
