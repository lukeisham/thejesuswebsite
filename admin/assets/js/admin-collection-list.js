// The table of admin/collections/index.html: every collection with Edit, View,
// Publish and Delete. admin-collection-editor.js edits one collection; a change
// of state goes through Admin.publishItem, which also writes the public page.

const KIND_LABELS = { page: 'Page', slideshow: 'Slide show' };

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, style, onClick) {
  const node = element('button', `admin-btn admin-btn--sm admin-btn--${style}`, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function fail(action, error) {
  console.warn(`admin-collection-list: ${action} failed`, error);
  window.showToast(`${action} failed`, 'error', { details: error.message });
}

function row(collection, reload) {
  const tr = element('tr');
  const title = element('td');
  title.append(element('strong', '', collection.title));
  const status = element('td');
  status.append(Admin.statusBadge(collection.published_draft));

  const actions = element('div', 'admin-row-actions');
  const edit = element('a', 'admin-btn admin-btn--sm admin-btn--secondary', 'Edit');
  edit.href = `edit.html?id=${collection.id}`;
  actions.append(edit);
  if (collection.published_draft) {
    const view = element('a', 'admin-btn admin-btn--sm admin-btn--secondary', 'View');
    view.href = `/collections/${encodeURIComponent(collection.slug)}`;
    actions.append(view);
  }
  actions.append(
    button(collection.published_draft ? 'Unpublish' : 'Publish', 'ghost', async () => {
      try {
        if (collection.published_draft) await Admin.unpublishItem('collections', collection.id);
        else await Admin.publishItem('collections', collection.id);
        await reload();
      } catch (error) {
        fail('Publish action', error);
      }
    }),
    button('Delete', 'danger', async () => {
      if (!confirm(`Delete collection "${collection.title}"? This cannot be undone.`)) return;
      try {
        await Admin.api.del(`/collections/${collection.id}`);
        await reload();
      } catch (error) {
        fail('Delete', error);
      }
    }),
  );
  const last = element('td');
  last.append(actions);
  tr.append(title, element('td', '', KIND_LABELS[collection.kind] ?? collection.kind), element('td', '', String(collection.item_count)), status, last);
  return tr;
}

function table(collections, reload) {
  if (!collections.length) {
    const empty = element('div', 'admin-empty', 'No collections yet.');
    empty.setAttribute('role', 'status');
    return empty;
  }
  const wrapper = element('div', 'admin-table-wrapper');
  const node = element('table', 'admin-table');
  const head = node.createTHead().insertRow();
  for (const label of ['Title', 'Shown as', 'Items', 'Status', 'Actions']) head.append(element('th', '', label));
  node.createTBody().append(...collections.map((collection) => row(collection, reload)));
  wrapper.append(node);
  return wrapper;
}

async function init() {
  const shell = document.querySelector('.admin-shell');
  AdminLayout.injectSidebar(shell, 'collections');
  AdminLayout.injectTopbar(shell, 'Collections', null, null, [{ label: '+ New Collection', id: 'btn-new', variant: 'primary' }]);
  document.getElementById('btn-new').addEventListener('click', () => window.location.assign('edit.html'));

  const main = document.getElementById('collections-content');
  if (!(await AdminAuth.requireSession())) {
    main.replaceChildren(element('div', 'admin-error', 'Unable to verify session.'));
    return;
  }

  async function reload() {
    try {
      main.replaceChildren(table(await Admin.api.get('/collections/admin'), reload));
    } catch (error) {
      main.replaceChildren(element('div', 'admin-error', `Failed to load collections: ${error.message}`));
    }
  }
  await reload();
}

init();
