// The editor of one collection, admin/collections/edit.html (?id= edits, none
// creates). The collection is a list of items that the admin adds, moves and
// removes; Save sends the whole list to api/routes/collections.js, which names
// the first item it refuses. Reads the classic-script globals of its page:
// Admin, AdminAuth, AdminLayout, AdminFormBuilder, AdminEditorUtils,
// AdminInsertImage and AdminPictureLibrary.

// Must equal the keys of RECORD_TYPES in api/models/collection.model.js. `path`
// is the admin list to pick from, `name` its title column.
export const RECORD_TYPES = {
  evidence: { label: 'Evidence', path: '/evidence/admin', name: 'title' },
  witnesses: { label: 'Witness', path: '/witnesses/admin', name: 'title' },
  apologetics: { label: 'Apologetics', path: '/apologetics/admin', name: 'title' },
  world_events: { label: 'World event', path: '/world-events/admin', name: 'title' },
  blog_posts: { label: 'Blog post', path: '/blog-posts/admin', name: 'blog_title' },
};

// Must equal VALID_LIST_KEYS in api/models/resource.model.js.
export const LIST_KEYS = [
  'ot-predictions', 'ot-verses', 'sermons-and-sayings', 'parables', 'objects', 'people', 'sites', 'places',
  'internal-witnesses', 'external-witnesses', 'world-events', 'miracles', 'events', 'apologetics',
  'manuscripts', 'sources', 'spiritual-entities',
];

const SLIDE_WORDS = [
  ['title', 'Title'], ['artist', 'Artist and date'], ['medium', 'Medium'], ['label', 'Line above the record'],
  ['verses', 'Verses'], ['credit', 'Picture credit'], ['alt', 'Picture description'],
];

/**
 * The items as a save sends them: the fields of each kind and nothing that the
 * server added for display.
 *
 * @param {object[]} items - Items of GET /collections/:id, as edited.
 * @returns {object[]}
 */
export function toSaveItems(items) {
  return items.map((item) => {
    const link = item.record_type ? { record_type: item.record_type, record_id: item.record_id } : {};
    if (item.kind === 'text') return { kind: 'text', body: item.body };
    if (item.kind === 'list') return { kind: 'list', list_key: item.list_key };
    if (item.kind === 'record') return { kind: 'record', ...link };
    const words = Object.fromEntries(SLIDE_WORDS.map(([field]) => [field, item[field] ?? '']));
    return { kind: 'slide', image: item.image, width: item.width, height: item.height, ...words, ...link };
  });
}

/**
 * @param {object[]} items
 * @param {number} index
 * @param {-1|1} step
 * @returns {object[]} A copy with the item moved one place; unchanged at an end.
 */
export function moved(items, index, step) {
  const to = index + step;
  if (to < 0 || to >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[to]] = [copy[to], copy[index]];
  return copy;
}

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

function field(container, label, control) {
  const group = element('div', 'admin-form-group');
  const caption = element('label', 'admin-form-group__label', label);
  caption.htmlFor = control.id;
  group.append(caption, control);
  container.append(group);
  return control;
}

function input(id, value) {
  const node = element('input', 'admin-input');
  node.id = id;
  node.value = value ?? '';
  node.spellcheck = true;
  return node;
}

function select(id, options, selected) {
  const node = element('select', 'admin-input');
  node.id = id;
  for (const [value, label] of options) node.add(new Option(label, value, false, value === selected));
  return node;
}

function fail(action, error) {
  console.warn(`admin-collection-editor: ${action} failed`, error);
  window.showToast(`${action} failed`, 'error', { details: error.message });
}

// One request for each type, shared by every item that picks from it.
const recordLists = new Map();
function recordsOf(type) {
  if (!recordLists.has(type)) recordLists.set(type, Admin.api.get(RECORD_TYPES[type].path));
  return recordLists.get(type);
}

/** A type box and a record box that write record_type and record_id on the item. */
function recordPicker(container, item, id, { optional }) {
  const types = Object.entries(RECORD_TYPES).map(([value, { label }]) => [value, label]);
  if (optional) types.unshift(['', 'No record']);
  const typeBox = field(container, 'Record type', select(`${id}-type`, types, item.record_type ?? ''));
  const recordBox = field(container, 'Record', select(`${id}-record`, [], ''));

  async function fill() {
    const type = typeBox.value;
    recordBox.replaceChildren();
    recordBox.disabled = !type;
    if (!type) return;
    try {
      const records = await recordsOf(type);
      recordBox.add(new Option('Choose a record…', ''));
      for (const record of records) {
        const draft = record.published_draft ? '' : ' (draft)';
        recordBox.add(new Option(`${record[RECORD_TYPES[type].name]}${draft}`, record.id, false, record.id === item.record_id));
      }
    } catch (error) {
      fail('Loading records', error);
    }
  }

  typeBox.addEventListener('change', () => {
    item.record_type = typeBox.value || undefined;
    item.record_id = undefined;
    fill();
  });
  recordBox.addEventListener('change', () => {
    item.record_id = Number(recordBox.value) || undefined;
  });
  if (!item.record_type && !optional) item.record_type = typeBox.value;
  fill();
}

const ITEM_BODIES = {
  text(container, item, id) {
    const holder = element('div');
    container.append(holder);
    // The container must be in the document: the image button is found by id.
    queueMicrotask(() => {
      const editor = AdminFormBuilder.addRichTextField(holder, {
        id,
        label: 'Text',
        value: item.body ?? null,
        features: { cite: false, footnote: false, identifier: false },
        editorOpts: {
          onInsertPicture: (handle) => AdminInsertImage.insertIntoEditor(handle),
          uploadPicture: (file) => AdminPictureLibrary.upload(file),
        },
      })?.richTextEditor;
      AdminInsertImage.wireButton(id, { editor: () => editor });
      item.editor = editor;
    });
  },
  record(container, item, id) {
    recordPicker(container, item, id, { optional: false });
  },
  list(container, item, id) {
    item.list_key ??= LIST_KEYS[0];
    const box = field(container, 'Resource list', select(id, LIST_KEYS.map((key) => [key, key]), item.list_key));
    box.addEventListener('change', () => {
      item.list_key = box.value;
    });
  },
  slide(container, item, id) {
    const picture = element('img');
    picture.alt = item.alt ?? '';
    picture.width = 160;
    if (item.image) picture.src = item.image;
    const choose = button('Choose picture', 'secondary', async () => {
      const chosen = await AdminPictureLibrary.choose({ title: 'Choose the picture of this slide' });
      if (!chosen) return;
      Object.assign(item, { image: chosen.image_path, width: chosen.width, height: chosen.height });
      picture.src = chosen.image_path;
      if (chosen.alt && !item.alt) container.querySelector(`#${id}-alt`).value = item.alt = chosen.alt;
      if (chosen.credit && !item.credit) container.querySelector(`#${id}-credit`).value = item.credit = chosen.credit;
    });
    container.append(picture, choose);
    for (const [name, label] of SLIDE_WORDS) {
      const box = field(container, label, input(`${id}-${name}`, item[name]));
      box.addEventListener('input', () => {
        item[name] = box.value;
      });
    }
    recordPicker(container, item, `${id}-link`, { optional: true });
  },
};

const ITEM_NAMES = { text: 'Text', record: 'Record', list: 'Live list', slide: 'Picture slide' };

let nextId = 0;

/** The list of item cards. Each card keeps its node, so a move loses no typing. */
function itemList(items) {
  const list = element('ol');
  const cards = new Map();

  function card(item) {
    const node = element('li', 'admin-card');
    const id = `item-${(nextId += 1)}`;
    const actions = element('div', 'admin-row-actions');
    const move = (step) => {
      items.splice(0, items.length, ...moved(items, items.indexOf(item), step));
      draw();
    };
    actions.append(
      button('Up', 'ghost', () => move(-1)),
      button('Down', 'ghost', () => move(1)),
      button('Remove', 'danger', () => {
        items.splice(items.indexOf(item), 1);
        cards.delete(item);
        draw();
      }),
    );
    const body = element('div');
    node.append(element('h3', 'admin-section-title', ITEM_NAMES[item.kind]), actions, body);
    ITEM_BODIES[item.kind](body, item, id);
    return node;
  }

  function draw() {
    for (const item of items) if (!cards.has(item)) cards.set(item, card(item));
    list.replaceChildren(...items.map((item) => cards.get(item)));
  }

  return {
    node: list,
    draw,
    add(kind) {
      items.push({ kind });
      draw();
      cards.get(items.at(-1)).scrollIntoView({ block: 'center' });
    },
  };
}

// An editor that did not load keeps the stored text.
function textValue(editor, stored) {
  if (!editor || editor.error) return stored;
  return editor.getValue();
}

function render(main, collection) {
  const items = [...(collection.items ?? [])];
  const form = element('div');
  const title = field(form, 'Title', input('col-title', collection.title));
  const slug = field(form, 'Slug', input('col-slug', collection.slug));
  if (!collection.id) AdminEditorUtils.wireAutoSlug(title, slug);
  const kind = field(form, 'Shown as', select('col-kind', [['page', 'Page'], ['slideshow', 'Slide show']], collection.kind));
  const summary = field(form, 'Summary for the contents page', input('col-summary', collection.summary));
  summary.maxLength = 400;

  const descriptionHolder = element('div');
  form.append(descriptionHolder);

  const list = itemList(items);
  const adders = element('div', 'admin-row-actions');
  for (const [name, label] of Object.entries(ITEM_NAMES)) adders.append(button(`Add ${label.toLowerCase()}`, 'secondary', () => list.add(name)));

  const actions = element('div', 'admin-row-actions');
  form.append(element('h2', 'admin-section-title', 'Items'), list.node, adders, actions);
  main.replaceChildren(form);

  const description = AdminFormBuilder.addRichTextField(descriptionHolder, {
    id: 'col-description',
    label: 'Introduction',
    hint: 'In a slide show this stays above the slides. {count} becomes the number of rows of the first live list.',
    value: collection.description ? JSON.parse(collection.description) : null,
    features: { cite: false, footnote: false, identifier: false },
    editorOpts: {
      onInsertPicture: (handle) => AdminInsertImage.insertIntoEditor(handle),
      uploadPicture: (file) => AdminPictureLibrary.upload(file),
    },
  })?.richTextEditor;
  AdminInsertImage.wireButton('col-description', { editor: () => description });
  list.draw();

  async function save() {
    for (const item of items) if (item.kind === 'text') item.body = textValue(item.editor, item.body) ?? { version: 1, blocks: [] };
    const body = {
      title: title.value.trim(),
      slug: slug.value.trim(),
      kind: kind.value,
      summary: summary.value.trim(),
      items: toSaveItems(items),
    };
    if (description && !description.error) body.description = description.isEmpty() ? null : description.getValue();
    if (!body.title || !body.slug) throw new Error('Title and slug are required.');
    return collection.id ? Admin.api.put(`/collections/${collection.id}`, body) : Admin.api.post('/collections', body);
  }

  async function run(action, after) {
    for (const node of actions.children) node.disabled = true;
    try {
      const saved = await save();
      if (after) await after(saved);
      // A reload shows what the server kept, and gives a new collection its address.
      window.location.assign(`edit.html?id=${saved.id}`);
    } catch (error) {
      fail(action, error);
      for (const node of actions.children) node.disabled = false;
    }
  }

  actions.append(button('Save', 'primary', () => run('Save')));
  if (collection.published_draft) {
    actions.append(button('Unpublish', 'ghost', async () => {
      try {
        await Admin.unpublishItem('collections', collection.id);
        window.location.reload();
      } catch (error) {
        fail('Unpublish', error);
      }
    }));
  } else {
    actions.append(button('Save and publish', 'secondary', () => run('Publish', (saved) => Admin.publishItem('collections', saved.id))));
  }
  if (collection.id) {
    actions.append(button('Delete', 'danger', async () => {
      if (!confirm(`Delete collection "${collection.title}"? This cannot be undone.`)) return;
      try {
        await Admin.api.del(`/collections/${collection.id}`);
        window.location.assign('index.html');
      } catch (error) {
        fail('Delete', error);
      }
    }));
  }
}

async function init() {
  const shell = document.querySelector('.admin-shell');
  AdminLayout.injectSidebar(shell, 'collections');
  AdminLayout.injectTopbar(shell, 'Collection', 'index.html', 'Collections');
  const main = document.getElementById('page-content');
  if (!(await AdminAuth.requireSession())) {
    main.replaceChildren(element('div', 'admin-error', 'Unable to verify session.'));
    return;
  }
  const id = new URLSearchParams(window.location.search).get('id');
  try {
    const collection = id ? await Admin.api.get(`/collections/admin/${encodeURIComponent(id)}`) : { kind: 'page' };
    render(main, collection);
  } catch (error) {
    main.replaceChildren(element('div', 'admin-error', `The collection could not be loaded: ${error.message}`));
  }
}

if (typeof document !== 'undefined') init();
