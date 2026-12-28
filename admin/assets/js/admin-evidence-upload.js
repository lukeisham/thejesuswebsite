/**
 * "Bulk Upload Evidence" under the evidence list: one "Title, Primary Verse"
 * line makes one draft. Loaded after admin-record-list.js, so its box follows
 * the list, and it reloads the list through window.AdminRecordList.
 */

"use strict";

(function () {
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const text = el("textarea", { className: "admin-input admin-bulk-upload__text", id: "bulk-evidence-textarea", spellcheck: false, rows: 6 });
    const result = el("span", { className: "admin-form-hint", role: "status" });
    const upload = el("button", { type: "button", className: "admin-btn admin-btn--primary admin-btn--sm", textContent: "Upload" });

    upload.addEventListener("click", async () => {
      upload.disabled = true;
      upload.textContent = "Uploading…";
      result.textContent = "";
      let added = 0;
      let skipped = 0;
      for (const line of text.value.split("\n").map((l) => l.trim()).filter(Boolean)) {
        const [title, verse] = line.split(",").map((part) => part.trim());
        if (!title || !verse) {
          skipped += 1;
          continue;
        }
        try {
          await Admin.api.post("/evidence", { title, slug: Admin.slugify(title), primary_verse: verse });
          added += 1;
        } catch (err) {
          console.warn(`bulk upload: "${title}" was not saved:`, err);
          skipped += 1;
        }
      }
      await window.AdminRecordList?.reload();
      text.value = "";
      upload.disabled = false;
      upload.textContent = "Upload";
      result.textContent = `${added} added, ${skipped} skipped`;
    });

    document.querySelector(".admin-main").append(
      el("details", { className: "admin-bulk-upload" },
        el("summary", { textContent: "Bulk Upload Evidence" }),
        el("p", { className: "admin-form-hint", textContent: "Title, Primary Verse per line · saved as draft" }),
        el("label", { className: "admin-form-group__label", htmlFor: text.id, textContent: "Paste evidence" }),
        text,
        el("div", { className: "admin-row-actions" }, upload, result)));
  });
})();
