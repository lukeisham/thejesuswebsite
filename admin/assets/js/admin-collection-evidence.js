// The evidence pop-up of admin/collections/index.html, which imports openEvidenceModal.
// It reads the classic-script globals Admin and AdminRanking, so that page must load
// admin.js and admin-ranking.js first. api/routes/collections.js serves its calls.

/**
 * List the calls that turn the saved links into the edited list.
 *
 * @param {number[]} savedIds - Linked evidence ids as the server holds them, in order.
 * @param {number[]} editedIds - Evidence ids as the admin left them, in order.
 * @returns {{removed: number[], added: Array<{evidence_id: number, sort_order: number}>, order: Array<{evidence_id: number, sort_order: number}>}}
 */
export function planEvidenceChanges(savedIds, editedIds) {
  const order = editedIds.map((id, index) => ({ evidence_id: id, sort_order: index }));
  return {
    removed: savedIds.filter((id) => !editedIds.includes(id)),
    added: order.filter((item) => !savedIds.includes(item.evidence_id)),
    order,
  };
}

// Removals go first and the reorder last, so the order covers exactly the linked rows.
async function saveEvidence(collectionId, savedIds, editedIds) {
  const base = `/collections/${collectionId}/evidence`;
  const { removed, added, order } = planEvidenceChanges(savedIds, editedIds);
  for (const id of removed) await Admin.api.del(`${base}/${id}`);
  for (const link of added) await Admin.api.post(base, link);
  if (order.length > 0) await Admin.api.post(`${base}/reorder`, { items: order });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, text) {
  const node = element('button', className, text);
  node.type = 'button';
  return node;
}

function evidenceLabel(record) {
  return record.published_draft ? record.title : `${record.title} (draft)`;
}

// AdminRanking reads data-id and the row and handle classes; resources-list.css styles all three.
function buildRow(record, onRemove) {
  const row = element('div', 'draggable-row');
  row.dataset.id = record.id;
  row.setAttribute('role', 'listitem');

  const handle = button('drag-handle', '⠿');
  handle.setAttribute('aria-label', `Move ${record.title} (drag, or use the arrow keys)`);

  const remove = button('admin-btn admin-btn--sm admin-btn--danger', 'Remove');
  remove.setAttribute('aria-label', `Remove ${record.title}`);
  remove.addEventListener('click', () => {
    row.remove();
    onRemove();
  });

  row.append(handle, element('span', 'resource-fields', evidenceLabel(record)), remove);
  return row;
}

/**
 * Open the pop-up that adds, removes and reorders the evidence of one collection.
 * Nothing reaches the server until the admin presses Save.
 *
 * @param {{id: number, title: string, slug: string}} collection
 * @param {() => Promise<void>} onSaved - Called after a save, so the page can reload its list.
 * @returns {Promise<void>}
 */
export async function openEvidenceModal(collection, onSaved) {
  document.querySelector('.admin-modal-backdrop')?.remove();

  const backdrop = element('div', 'admin-modal-backdrop');
  const modal = element('div', 'admin-modal');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-labelledby', 'collection-evidence-heading');
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) backdrop.remove();
  });

  const heading = element('h2', 'admin-modal__title', `Evidence in ${collection.title || collection.slug}`);
  heading.id = 'collection-evidence-heading';

  const body = element('div', 'admin-modal__body');
  const list = element('div');
  list.id = 'collection-evidence-list';
  list.setAttribute('role', 'list');
  const empty = element('div', 'admin-empty', 'No evidence in this collection.');

  const picker = element('div', 'admin-form-group');
  const label = element('label', 'admin-form-group__label', 'Add evidence');
  label.htmlFor = 'collection-evidence-add';
  const select = element('select', 'admin-input');
  select.id = 'collection-evidence-add';
  picker.append(label, select);

  const error = element('div', 'admin-error');
  error.setAttribute('role', 'alert');
  error.hidden = true;

  const actions = element('div', 'admin-modal__actions');
  const saveBtn = button('admin-btn admin-btn--primary', 'Save');
  const cancelBtn = button('admin-btn admin-btn--ghost', 'Cancel');
  saveBtn.disabled = true;
  cancelBtn.addEventListener('click', () => backdrop.remove());
  actions.append(saveBtn, cancelBtn);

  body.append(element('div', 'admin-loading', 'Loading evidence…'));
  modal.append(heading, body, actions);
  backdrop.append(modal);
  document.body.append(backdrop);

  const showError = (message) => {
    error.textContent = message;
    error.hidden = false;
  };

  let records;
  let linked;
  try {
    [records, linked] = await Promise.all([
      Admin.api.get('/evidence/admin'),
      Admin.api.get(`/collections/${collection.id}/evidence`),
    ]);
  } catch (err) {
    showError(`Failed to load evidence: ${err.message}`);
    body.replaceChildren(error);
    return;
  }

  const byId = new Map(records.map((record) => [record.id, record]));
  const savedIds = linked.map((record) => record.id);
  const listedIds = () => Array.from(list.children, (row) => Number(row.dataset.id));

  const refresh = () => {
    const listed = new Set(listedIds());
    empty.hidden = listed.size > 0;
    select.replaceChildren(new Option('Choose a record…', ''));
    records
      .filter((record) => !listed.has(record.id))
      .forEach((record) => select.append(new Option(evidenceLabel(record), record.id)));
  };

  savedIds.forEach((id) => list.append(buildRow(byId.get(id), refresh)));
  select.addEventListener('change', () => {
    if (!select.value) return;
    list.append(buildRow(byId.get(Number(select.value)), refresh));
    refresh();
  });

  body.replaceChildren(list, empty, picker, error);
  refresh();
  // The DOM order is the edited order, so a drop needs no bookkeeping of its own.
  AdminRanking.init('#collection-evidence-list', { save: async () => {} });

  saveBtn.disabled = false;
  saveBtn.addEventListener('click', async () => {
    error.hidden = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    try {
      await saveEvidence(collection.id, savedIds, listedIds());
    } catch (err) {
      // Some calls may have landed, so savedIds is stale: the admin must reopen.
      showError(`Failed to save: ${err.message}. Close this and open it again to see what was saved.`);
      saveBtn.textContent = 'Save';
      await onSaved();
      return;
    }
    backdrop.remove();
    await onSaved();
  });
}
