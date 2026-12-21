/**
 * Admin editor help — short help for the rich-text editor toolbar, atomic
 * inserts and paste behaviour.
 *
 * Sets window.AdminShortcodeHelp, which editor pages call. The help names
 * only the features the editor it sits beside actually has, and only the
 * keyboard shortcuts the editor enables, so it never promises a control
 * that is not there.
 *
 * @module admin-shortcode-help
 */

window.AdminShortcodeHelp = {};

var AdminShortcodeHelp = window.AdminShortcodeHelp;

// One entry per feature; `feature` is the switch in the editor's features
// option. Entries without a feature always show.
var HELP_ENTRIES = [
  {
    label: "Bold and Italic",
    text: "Select text, then Bold or Italic on the toolbar ({mod}+B, {mod}+I).",
    feature: "bold",
  },
  {
    label: "Heading and Subheading",
    text: "Put the cursor in a paragraph and choose Heading or Subheading. " +
      "Choose the same button again to return to a paragraph. Typing # or ## " +
      "at the start of a line does the same.",
    feature: "heading",
  },
  {
    label: "Lists",
    text: "Bulleted and numbered lists from the toolbar. Lists are flat: " +
      "Enter starts the next item, and Enter on an empty item ends the list.",
    feature: "lists",
  },
  {
    label: "Quote",
    text: "Quote wraps the paragraph as a block quote; choose it again to unwrap.",
    feature: "quote",
  },
  {
    label: "Link",
    text: "Select text, then Link ({mod}+K). Addresses must start with " +
      "https://, http:// or / for a page on this site.",
    feature: "link",
  },
  {
    label: "Table",
    text: "Table inserts a grid of the size you choose. While the cursor is " +
      "in a table, controls above the text add and delete rows and columns, " +
      "switch the header row, and align a column. Tab moves between cells.",
    feature: "table",
  },
  {
    label: "Picture",
    text: "Picture inserts a picture at the cursor: choose one from the " +
      "library or upload a new one, then set its caption, alt text, " +
      "credit and alignment. The Images panel edits them afterwards; alt " +
      "text describes the picture for readers who cannot see it, and is " +
      "required unless the picture is decorative.",
    feature: "picture",
  },
  {
    label: "Pull quote",
    text: "Pull quote turns the paragraph into a large quoted passage. " +
      "Choose it again to return to a paragraph.",
    feature: "pullQuote",
  },
  {
    label: "Cite",
    text: "Attach the source in the Bibliography panel, put the cursor where " +
      "the citation belongs, then use Insert citation beside the source. " +
      "Removing a cited source warns first, and a citation whose source is " +
      "gone shows as a broken citation.",
    feature: "cite",
  },
  {
    label: "Footnote",
    text: "Footnote inserts a note at the cursor; numbering follows the " +
      "order of the notes and updates itself. Click a footnote marker, or " +
      "use the Footnotes panel where the page has one, to edit or remove it.",
    feature: "footnote",
  },
  {
    label: "Identifier badge",
    text: "An identifier badge links the record to an identifier attached in " +
      "the Identifiers panel. A manuscript badge shows its common or technical " +
      "name and links to its entry on the Manuscripts page. Renaming it in " +
      "Admin Manuscripts corrects every mention.",
    feature: "identifier",
  },
  {
    label: "Paste",
    text: "Pasting from Word, Google Docs or a web page keeps the basic " +
      "formatting and drops fonts, colours and sizes; anything dropped that " +
      "carried meaning is named in a message. A pasted picture is uploaded " +
      "and inserted. {mod}+Shift+V makes the next paste plain text.",
  },
  {
    label: "Undo and redo",
    text: "Undo ({mod}+Z) and Redo ({mod}+Shift+Z) step through your edits.",
    feature: "history",
  },
];

function featureEnabled(features, name) {
  if (!name) return true;
  if (!features) return true;
  if (Array.isArray(features)) return features.indexOf(name) !== -1;
  return features[name] !== false;
}

/**
 * The help entries for a feature set, in display order.
 *
 * @param {object|string[]} [features]  the editor's features option
 * @returns {Array<{label: string, text: string}>}
 */
AdminShortcodeHelp.helpEntries = function (features) {
  return HELP_ENTRIES
    .filter(function (entry) { return featureEnabled(features, entry.feature); })
    .map(function (entry) {
      return { label: entry.label, text: AdminRichTextEditor.shortcutText(entry.text) };
    });
};

/**
 * Mount a collapsible "Editor Help" panel into a container element.
 *
 * @param {Element} container - DOM element to append the panel into
 * @param {object|string[]} [features] - the features of the editor beside
 *   the panel, so help for absent features is not shown
 */
AdminShortcodeHelp.mountEditorHelp = function (container, features) {
  if (!(container instanceof Element)) {
    console.warn("AdminShortcodeHelp.mountEditorHelp: container must be a DOM element.");
    return;
  }

  var wrapper = document.createElement("div");
  wrapper.className = "admin-form-card";
  wrapper.style.marginTop = "var(--space-md)";

  var header = document.createElement("div");
  header.className = "admin-form-card__title";
  header.style.cursor = "pointer";
  header.style.userSelect = "none";
  header.setAttribute("role", "button");
  header.setAttribute("aria-expanded", "false");
  header.setAttribute("tabindex", "0");
  header.textContent = "▸ Editor Help";

  var body = document.createElement("div");
  body.className = "ash-panel__body";
  body.style.display = "none";
  body.style.padding = "var(--space-sm) 0 0 0";
  body.style.fontSize = "var(--admin-text-small)";
  body.style.lineHeight = "1.6";

  AdminShortcodeHelp.helpEntries(features).forEach(function (entry) {
    var section = document.createElement("div");
    section.style.marginBottom = "var(--space-sm)";

    var label = document.createElement("div");
    label.style.fontWeight = "var(--admin-font-weight-semibold)";
    label.style.marginBottom = "2px";
    label.textContent = entry.label;

    var text = document.createElement("div");
    text.textContent = entry.text;

    section.appendChild(label);
    section.appendChild(text);
    body.appendChild(section);
  });

  header.addEventListener("click", function () {
    var expanded = body.style.display !== "none";
    body.style.display = expanded ? "none" : "block";
    header.setAttribute("aria-expanded", String(!expanded));
    header.textContent = (expanded ? "▸ " : "▾ ") + "Editor Help";
  });

  header.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      header.click();
    }
  });

  wrapper.appendChild(header);
  wrapper.appendChild(body);
  container.appendChild(wrapper);
};

// Editor pages mount the panel by this name.
AdminShortcodeHelp.mountFormattingReference = AdminShortcodeHelp.mountEditorHelp;
