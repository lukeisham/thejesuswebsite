/**
 * The card grid of admin/cards/index.html. Two sorts of card share it: the cards
 * typed into a contents page, saved through routes/page-cards.js, and the cards
 * that show a record, saved through the record's own PUT route, so the words
 * change on the record too.
 *
 * @module admin-cards
 */

// The same limits as MAX_LENGTHS in api/routes/page-cards.js.
const PAGE_FIELDS = [
  { name: "title", label: "Title", max: 120 },
  { name: "description", label: "Description", max: 400, long: true },
];

// `detail`: the admin list leaves out a field, so the dialog reads the record first.
const RECORD_GROUPS = [
  { label: "Published collections", path: "/collections", fields: ["title", "description"], secondLabel: "Description", long: true },
  { label: "Essays", path: "/essays", fields: ["essay_title", "essay_author"], secondLabel: "Author" },
  { label: "Responses", path: "/responses", fields: ["response_title", "response_author"], secondLabel: "Author", detail: true },
  { label: "Historiography", path: "/historiography", fields: ["essay_title", "essay_author"], secondLabel: "Author" },
];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function control(field, value) {
  const group = element("div", "admin-form-group");
  const label = element("label", "admin-form-group__label", field.label);
  const input = element(field.long ? "textarea" : "input", field.long ? "admin-textarea" : "admin-input");
  input.id = `card-${field.name}`;
  input.name = field.name;
  input.value = value ?? "";
  if (field.max) input.maxLength = field.max;
  if (field.long) input.rows = 5;
  label.htmlFor = input.id;
  group.append(label, input);
  return group;
}

// A native dialog, so focus stays inside it and Escape closes it.
function openEditor({ heading, hint, fields, values, save }) {
  const dialog = element("dialog", "admin-modal page-cards__dialog");
  const form = element("form");
  form.method = "dialog";
  form.append(element("h2", "admin-modal__title", heading));
  const body = element("div", "admin-modal__body");
  body.append(...fields.map((field) => control(field, values[field.name])), element("p", "admin-form-hint", hint));
  const status = element("p");
  status.setAttribute("role", "alert");
  const actions = element("div", "admin-modal__actions");
  const cancel = element("button", "admin-btn admin-btn--ghost", "Cancel");
  cancel.type = "button";
  const submit = element("button", "admin-btn admin-btn--primary", "Save and publish");
  submit.type = "submit";
  actions.append(cancel, submit);
  form.append(body, status, actions);
  dialog.append(form);
  document.body.append(dialog);

  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const entered = Object.fromEntries(fields.map((field) => [field.name, form.elements[field.name].value.trim()]));
    if (!entered[fields[0].name]) {
      status.textContent = "Title is required.";
      return;
    }
    submit.disabled = true;
    status.textContent = "Saving…";
    try {
      await save(entered);
      dialog.close();
    } catch (error) {
      status.textContent = `Failed to save: ${error.message}`;
      submit.disabled = false;
    }
  });
  dialog.showModal();
}

function cardButton({ title, text, draft, open }) {
  const button = element("button", "admin-card page-cards__card");
  button.type = "button";
  const titleEl = element("span", "page-cards__title");
  const textEl = element("span", "page-cards__text");
  const show = (nextTitle, nextText) => {
    titleEl.textContent = nextTitle || "Untitled";
    textEl.textContent = nextText ?? "";
  };
  show(title, text);
  button.append(titleEl, textEl);
  if (draft) button.append(element("span", "admin-badge admin-badge--draft", "Draft"));
  button.addEventListener("click", () => open(show));
  return button;
}

function pageCard(card) {
  return cardButton({
    title: card.title,
    text: card.description,
    open: (show) =>
      openEditor({
        heading: "Edit card",
        hint: card.description.includes("{count}")
          ? "{count} stands for a number that the page counts itself. Keep it where the number belongs."
          : "These words change on this card only.",
        fields: PAGE_FIELDS,
        values: card,
        save: async (entered) => {
          Object.assign(card, await Admin.api.put("/page-cards", { url: card.url, ...entered }));
          show(card.title, card.description);
        },
      }),
  });
}

function recordCard(group, record) {
  const [titleKey, secondKey] = group.fields;
  return cardButton({
    title: record[titleKey],
    text: record[secondKey],
    draft: !record.published_draft,
    open: async (show) => {
      let values = record;
      if (group.detail) {
        try {
          values = await Admin.api.get(`${group.path}/admin/${record.id}`);
        } catch (error) {
          alert(`The record could not be loaded: ${error.message}`);
          return;
        }
      }
      openEditor({
        heading: "Edit record",
        hint: "These are the record's own words, so they also change on its page.",
        fields: [
          { name: titleKey, label: "Title" },
          { name: secondKey, label: group.secondLabel, long: group.long },
        ],
        values,
        save: async (entered) => {
          await Admin.api.put(`${group.path}/${record.id}`, entered);
          Object.assign(record, entered);
          show(record[titleKey], record[secondKey]);
        },
      });
    },
  });
}

function section(label, cards) {
  const box = element("section", "page-cards__group");
  const grid = element("div", "admin-card-grid");
  grid.append(...cards);
  box.append(element("h2", "page-cards__heading", label), cards.length ? grid : element("p", "admin-form-hint", "No cards yet."));
  return box;
}

// One failed list leaves the other groups usable.
async function loadGroup(label, load) {
  try {
    return await load();
  } catch (error) {
    console.warn(`admin-cards: ${label} did not load`, error);
    return [element("div", "admin-error", `${label} could not be loaded: ${error.message}`)];
  }
}

async function init() {
  const shell = document.querySelector(".admin-shell");
  const main = document.getElementById("page-content");
  AdminLayout.injectSidebar(shell, "cards");
  AdminLayout.injectTopbar(shell, "Cards");
  shell.append(main);

  if (!(await AdminAuth.requireSession())) {
    main.replaceChildren(element("div", "admin-error", "Unable to verify session. Please check your connection and try again."));
    return;
  }

  const pages = await loadGroup("The page cards", async () =>
    (await Admin.api.get("/page-cards/admin")).map((page) => section(page.label, page.cards.map(pageCard))),
  );
  const records = await Promise.all(
    RECORD_GROUPS.map((group) =>
      loadGroup(group.label, async () => [
        section(group.label, (await Admin.api.get(`${group.path}/admin`)).map((record) => recordCard(group, record))),
      ]),
    ),
  );
  main.replaceChildren(...pages, ...records.flat());
}

init();
