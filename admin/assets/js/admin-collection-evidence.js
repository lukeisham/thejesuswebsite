// The evidence and record pop-ups of admin/collections/index.html, which imports
// openEvidenceModal.
// It reads the classic-script globals Admin and AdminRanking, so that page must load
// admin.js and admin-ranking.js first. api/routes/collections.js serves its calls.

// idKey is the field api/routes/collections.js reads; records is the list to pick
// from; path is the route segment under /collections/:id.
const KINDS = {
  evidence: { path: 'evidence', idKey: 'evidence_id', records: '/evidence/admin', noun: 'evidence', heading: 'Evidence' },
  witnesses: { path: 'witnesses', idKey: 'witness_id', records: '/witnesses/admin', noun: 'witness', heading: 'Witnesses' },
  apologetics: {
    path: 'apologetics', idKey: 'apologetic_id', records: '/apologetics/admin', noun: 'apologetic record', heading: 'Apologetics',
  },
  'world-events': {
    path: 'world-events', idKey: 'world_event_id', records: '/world-events/admin', noun: 'world event', heading: 'World Events',
  },
};

/**
 * List the calls that turn the saved links into the edited list.
 *
 * @param {number[]} savedIds - Linked ids as the server holds them, in order.
 * @param {number[]} editedIds - Ids as the admin left them, in order.
 * @param {string} [idKey] - The id field of each link: evidence_id, witness_id, apologetic_id or world_event_id.
 * @returns {{removed: number[], added: object[], order: object[]}} added and order hold {[idKey]: number, sort_order: number}.
 */
export function planEvidenceChanges(savedIds, editedIds, idKey = 'evidence_id') {
  const order = editedIds.map((id, index) => ({ [idKey]: id, sort_order: index }));
  return {
    removed: savedIds.filter((id) => !editedIds.includes(id)),
    added: order.filter((item) => !savedIds.includes(item[idKey])),
    order,
  };
}

// Removals go first and the reorder last, so the order covers exactly the linked rows.
async function saveLinks(collectionId, savedIds, editedIds, kind) {
  const base = `/collections/${collectionId}/${kind.path}`;
  const { removed, added, order } = planEvidenceChanges(savedIds, editedIds, kind.idKey);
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

function recordLabel(record) {
  const code = record.witness_code ?? record.code;
  const name = code ? `${code} ${record.title}` : record.title;
  return record.published_draft ? name : `${name} (draft)`;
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

  row.append(handle, element('span', 'resource-fields', recordLabel(record)), remove);
  return row;
}

/**
 * Open the pop-up that adds, removes and reorders the evidence or the records of one collection.
 * Nothing reaches the server until the admin presses Save.
 *
 * @param {{id: number, title: string, slug: string}} collection
 * @param {() => Promise<void>} onSaved - Called after a save, so the page can reload its list.
 * @param {'evidence'|'witnesses'|'apologetics'|'world-events'} [type]
 * @returns {Promise<void>}
 */
export async function openEvidenceModal(collection, onSaved, type = 'evidence') {
  const kind = KINDS[type];
  document.querySelector('.admin-modal-backdrop')?.remove();

  const backdrop = element('div', 'admin-modal-backdrop');
  const modal = element('div', 'admin-modal');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-labelledby', 'collection-evidence-heading');
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) backdrop.remove();
  });

  const heading = element('h2', 'admin-modal__title', `${kind.heading} in ${collection.title || collection.slug}`);
  heading.id = 'collection-evidence-heading';

  const body = element('div', 'admin-modal__body');
  const list = element('div');
  list.id = 'collection-evidence-list';
  list.setAttribute('role', 'list');
  const empty = element('div', 'admin-empty', `No ${kind.noun} in this collection.`);

  const picker = element('div', 'admin-form-group');
  const label = element('label', 'admin-form-group__label', `Add ${kind.noun}`);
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

  body.append(element('div', 'admin-loading', `Loading ${kind.noun}…`));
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
      Admin.api.get(kind.records),
      Admin.api.get(`/collections/${collection.id}/${kind.path}`),
    ]);
  } catch (err) {
    showError(`Failed to load ${kind.noun}: ${err.message}`);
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
      .forEach((record) => select.append(new Option(recordLabel(record), record.id)));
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
      await saveLinks(collection.id, savedIds, listedIds(), kind);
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
