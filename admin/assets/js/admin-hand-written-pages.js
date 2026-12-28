/**
 * The "Hand-written pages" table of the admin Collections page. These
 * collections are files in frontend/collections/, not database rows, so the API
 * cannot list them. admin/collections/index.html appends the section, and
 * api/tests/guide-collections.test.js fails when this list and that folder differ.
 *
 * @module admin-hand-written-pages
 */

// `editor` is the admin page, seen from admin/collections/, that changes what the
// collection shows. null: its words are all on page.html, so there is no second editor.
export const HAND_WRITTEN_PAGES = [
  {
    file: 'old-testament-prophecies.html',
    title: 'Old Testament prophecies fulfilled by Jesus',
    editor: '../resources/ot-predictions.html',
  },
  {
    file: 'named-in-the-gospels.html',
    title: 'Everyone named in the Gospels',
    editor: '../resources/people.html',
  },
  {
    file: 'rembrandt.html',
    title: 'Rembrandt: paintings, etchings and drawings',
    editor: null,
  },
];

function link(text, href) {
  const anchor = document.createElement('a');
  anchor.className = 'admin-btn admin-btn--sm admin-btn--secondary';
  anchor.textContent = text;
  anchor.href = href;
  return anchor;
}

function pageRow({ file, title, editor }) {
  const row = document.createElement('tr');

  const name = document.createElement('strong');
  name.textContent = title;
  row.insertCell().append(name);

  const actions = document.createElement('div');
  actions.className = 'admin-row-actions';
  // page.html keys its text on the file name without the extension.
  actions.append(link('Edit page text', `page.html?page=${file.replace('.html', '')}`));
  // The records in the list are edited where they live, so there is one copy.
  if (editor) actions.append(link('Edit records', editor));
  row.insertCell().append(actions);
  row.insertCell().append(link('View page', `/collections/${file}`));
  return row;
}

/**
 * @returns {HTMLElement} A heading and a table with one row for each hand-written collection.
 */
export function handWrittenSection() {
  const section = document.createElement('section');

  const heading = document.createElement('h2');
  heading.className = 'admin-section-title';
  heading.textContent = 'Hand-written pages';

  const wrapper = document.createElement('div');
  wrapper.className = 'admin-table-wrapper';
  const table = document.createElement('table');
  table.className = 'admin-table';
  const headRow = table.createTHead().insertRow();
  for (const label of ['Title', 'Edit', 'Page']) {
    const cell = document.createElement('th');
    cell.textContent = label;
    headRow.append(cell);
  }
  table.createTBody().append(...HAND_WRITTEN_PAGES.map(pageRow));

  wrapper.append(table);
  section.append(heading, wrapper);
  return section;
}
