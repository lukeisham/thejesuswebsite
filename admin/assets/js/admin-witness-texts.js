/**
 * The hosted texts of one witness, on admin/witnesses/edit-[id].html: the
 * passage and the full work, each saved on its own to
 * PUT /witnesses/:id/texts/:kind (api/routes/witnesses.js), apart from the
 * record's own Save. admin-record-form.js calls mount().
 */

"use strict";

(function () {
  // The kinds of api/models/witness-text.model.js TEXT_KINDS.
  const TEXTS = [
    { kind: "passage", title: "Passage" },
    { kind: "full", title: "Full work" },
  ];
  const DEFAULT_FORMAT = "I added paragraph breaks and section numbers. I did not change the words.";
  const EMPTY = { version: 1, blocks: [] };
  const FEATURES = {
    highlight: true, table: false, picture: false, pullQuote: false,
    cite: false, footnote: false, identifier: false, video: false,
  };

  // Returns the request body, or the words that say what is missing.
  function textPayload(editor, source, format) {
    if (editor.isEmpty()) return { error: "Add the text first." };
    if (!source.trim()) return { error: "Say where the text came from, under Source." };
    if (!format.trim()) return { error: "Say how the text was formatted, under Formatting." };
    return { data: { body: JSON.stringify(editor.getValue()), source_note: source.trim(), format_note: format.trim() } };
  }

  function element(tag, props, parent) {
    const node = Object.assign(document.createElement(tag), props);
    parent.append(node);
    return node;
  }

  function textCard(parent, witnessId, { kind, title }, stored, dirty) {
    const Builder = window.AdminFormBuilder;
    const box = element("div", { className: "admin-form-card admin-form-card--stacked" }, parent);
    element("div", { className: "admin-form-card__title", textContent: title }, box);
    const id = `witness-text-${kind}`;
    const changed = () => dirty.add(kind);

    let value = EMPTY;
    if (stored) {
      try {
        value = JSON.parse(stored.body);
      } catch (error) {
        // An editor opened on a blank value would overwrite the stored text.
        console.warn(`witness ${witnessId}: the ${kind} text is not a document`, error);
        element("div", { className: "admin-error", role: "alert", textContent: "The stored text could not be opened." }, box);
        return;
      }
    }
    const editor = Builder.addRichTextField(box, {
      id, label: "Text", value, features: FEATURES, onChange: changed,
    }).richTextEditor;
    if (!editor || editor.error) return;
    Builder.addTextarea(box, {
      id: `${id}-source`, label: "Source", rows: 3, value: stored?.source_note,
      placeholder: "Translator, title, year, licence, and where it was copied from",
    });
    Builder.addTextarea(box, {
      id: `${id}-format`, label: "Formatting", rows: 2, value: stored?.format_note ?? DEFAULT_FORMAT,
    });
    const source = document.getElementById(`${id}-source`);
    const format = document.getElementById(`${id}-format`);
    for (const input of [source, format]) input.addEventListener("input", changed);

    const actions = element("div", { className: "admin-form-actions" }, box);
    const button = (text, style) =>
      element("button", { type: "button", className: `admin-btn admin-btn--${style}`, textContent: text }, actions);
    const save = button("Save text", "primary");
    const remove = button("Delete text", "danger");
    remove.disabled = !stored;
    const url = `/witnesses/${witnessId}/texts/${kind}`;

    save.addEventListener("click", async () => {
      const { data, error } = textPayload(editor, source.value, format.value);
      if (error) return window.showToast(error, "error");
      save.disabled = true;
      try {
        await window.Admin.api.put(url, data);
        dirty.delete(kind);
        remove.disabled = false;
        window.showToast(`${title} saved.`, "success");
      } catch (saveError) {
        window.showToast(`${title} was not saved: ${saveError.message}`, "error");
      }
      save.disabled = false;
    });

    remove.addEventListener("click", async () => {
      if (!window.confirm(`Delete the ${title.toLowerCase()} text? This cannot be undone.`)) return;
      try {
        await window.Admin.api.del(url);
        editor.setValue(EMPTY);
        source.value = "";
        format.value = DEFAULT_FORMAT;
        dirty.delete(kind);
        remove.disabled = true;
        window.showToast(`${title} deleted.`, "success");
      } catch (deleteError) {
        window.showToast(`${title} was not deleted: ${deleteError.message}`, "error");
      }
    });
  }

  /**
   * @param {HTMLElement} parent
   * @param {number} witnessId
   * @returns {Promise<void>}
   */
  async function mount(parent, witnessId) {
    const holder = element("div", { className: "admin-form-grid__main" }, parent);
    let stored;
    try {
      stored = await window.Admin.api.get(`/witnesses/admin/${witnessId}/texts`);
    } catch (error) {
      // No editors: a save from a blank one would replace the stored text.
      element("div", { className: "admin-error", role: "alert", textContent: `The texts did not load: ${error.message}` }, holder);
      return;
    }
    const dirty = new Set();
    window.addEventListener("beforeunload", (event) => {
      if (dirty.size) event.preventDefault();
    });
    for (const text of TEXTS) textCard(holder, witnessId, text, stored.find((s) => s.kind === text.kind), dirty);
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { mount, textPayload };
  else window.AdminWitnessTexts = { mount };
})();
