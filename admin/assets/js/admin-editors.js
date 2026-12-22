// The owner's list of editors and invites, on the Settings page. The page fires
// `settings:owner` with the element to fill, and only for the owner, because the
// /editors routes answer 403 to anyone else. Reads the global Admin (admin.js).
// Server text goes in through textContent (JS-6).

/**
 * The link an invited editor opens. The token sits after "#", which the browser
 * never sends to a server, so it stays out of access logs.
 *
 * @param {string} token
 * @param {string} pageUrl — the address of the Settings page
 * @returns {string}
 */
export function inviteLink(token, pageUrl) {
  const url = new URL("../auth/invite.html", pageUrl);
  url.hash = token;
  return url.href;
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

function personRow(handle, note, onRemove) {
  const row = element("li", "cred-row");
  row.appendChild(element("span", "cred-row__id", handle));
  row.appendChild(element("span", "cred-row__date", note));
  const remove = element("button", "admin-btn admin-btn--danger admin-btn--sm cred-row__delete", "Remove");
  remove.type = "button";
  remove.addEventListener("click", () => onRemove(handle));
  row.appendChild(remove);
  return row;
}

/**
 * @param {HTMLElement} container
 * @returns {Promise<void>}
 */
export async function initEditors(container) {
  container.appendChild(element("h2", "admin-section-heading", "Editors"));
  container.appendChild(
    element(
      "p",
      "admin-section-desc",
      "Editors can change all content and settings. They cannot manage passkeys or editors. An invite link works once and expires after 48 hours.",
    ),
  );

  const form = element("form", "admin-form-group");
  const label = element("label", "admin-form-group__label", "Editor name");
  label.setAttribute("for", "editor-handle");
  const input = element("input", "admin-input");
  input.id = "editor-handle";
  input.spellcheck = false;
  input.required = true;
  input.maxLength = 64;
  input.pattern = "[a-z0-9_\\-]+";
  input.title = "Lowercase letters, numbers, hyphens and underscores";
  const submit = element("button", "admin-btn admin-btn--primary cred-add-btn", "Create invite link");
  submit.type = "submit";
  for (const child of [label, input, submit]) form.appendChild(child);
  container.appendChild(form);

  const message = element("div", "cred-message");
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");
  container.appendChild(message);

  const list = element("ul", "cred-list");
  container.appendChild(list);

  function show(type, text) {
    message.className = `cred-message cred-message--${type}`;
    message.textContent = text;
  }

  async function refresh() {
    const { editors, invites } = await Admin.api.get("/editors");
    list.textContent = "";
    for (const editor of editors) {
      const lastUsed = editor.lastUsedAt ? `Last sign-in ${editor.lastUsedAt.slice(0, 10)}` : "Never signed in";
      list.appendChild(personRow(editor.handle, lastUsed, removePerson));
    }
    for (const invite of invites) {
      const expires = new Date(invite.expiresAt).toLocaleString();
      list.appendChild(personRow(invite.handle, `Invited, expires ${expires}`, removePerson));
    }
  }

  async function removePerson(handle) {
    if (!confirm(`Remove ${handle}? Their passkeys are deleted and they are signed out.`)) return;
    try {
      await Admin.api.del(`/editors/${handle}`);
      await refresh();
      show("success", `${handle} was removed.`);
    } catch (error) {
      show("error", error.message);
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const invite = await Admin.api.post("/editors/invites", { handle: input.value.trim() });
      input.value = "";
      await refresh();
      show("success", `Send this link to ${invite.handle}. It is shown only once: ${inviteLink(invite.token, location.href)}`);
    } catch (error) {
      show("error", error.message);
    }
  });

  try {
    await refresh();
  } catch (error) {
    show("error", `Failed to load editors: ${error.message}`);
  }
}

document.addEventListener("settings:owner", (event) => initEditors(event.detail));
