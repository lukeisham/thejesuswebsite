// Loaded by illustration-styles.html and published beside it by .github/workflows/pages.yml.
// The rules live only in that page's tables: a new Check name there needs a branch here, or the
// row is reported as failed. api/tests/illustration-lint.test.js reads the same tables.

const NEGATOR = /(?<![a-z])(?:no|not|never|without|avoid|leave out|don't)(?![a-z])/;

// Hyphens and American spellings must not decide whether a word is found.
const normalize = (text) =>
  text.toLowerCase()
    .replace(/’/g, "'")
    .replace(/[-‐‑]/g, " ")
    .replace(/color/g, "colour")
    .replace(/gray/g, "grey")
    .replace(/[^\S\n]+/g, " ");

/**
 * Splits a prompt into what it asks for and what it rules out. A sentence that opens with a
 * negator rules out its whole list ("No halos, text or border"); elsewhere a negator reaches
 * only to the next comma.
 */
function readPrompt(prompt) {
  const asked = [];
  const ruledOut = [];
  for (const sentence of normalize(prompt).split(/[.!?](?=\s|$)|\n/)) {
    if (sentence.trim().search(NEGATOR) === 0) {
      ruledOut.push(sentence);
      continue;
    }
    for (const clause of sentence.split(/[,;]/)) {
      const at = clause.search(NEGATOR);
      asked.push(at === -1 ? clause : clause.slice(0, at));
      if (at !== -1) ruledOut.push(clause.slice(at));
    }
  }
  return { asked, ruledOut };
}

const holds = (parts, item) =>
  item.split(" / ").some((word) => {
    const escaped = normalize(word.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?<![a-z0-9])${escaped}(?:e?s)?(?![a-z0-9])`);
    return parts.some((part) => pattern.test(part));
  });

const CHECKS = {
  "Must say": (items, { asked }) => [["Missing", items.filter((i) => !holds(asked, i))]],
  "Must mention": (items, { asked, ruledOut }) => [
    ["Missing", items.filter((i) => !holds(asked, i) && !holds(ruledOut, i))],
  ],
  "Must leave out": (items, { asked, ruledOut }) => [
    ["Asks for", items.filter((i) => holds(asked, i))],
    ["Does not rule out", items.filter((i) => !holds(asked, i) && !holds(ruledOut, i))],
  ],
  "Must not say": (items, { asked }) => [["Asks for", items.filter((i) => holds(asked, i))]],
};

/**
 * Tests a picture prompt against the rules of one style.
 * @param {string} prompt
 * @param {{id: string, part: string, rule: string, check: string, words: string}[]} rules
 * @returns {{id: string, part: string, rule: string, status: "pass"|"fail"|"eye", detail: string}[]}
 */
export function lintPrompt(prompt, rules) {
  const read = readPrompt(prompt);
  return rules.map(({ id, part, rule, check, words }) => {
    if (check === "By eye") return { id, part, rule, status: "eye", detail: "" };
    const items = words.split(";").map((item) => item.trim()).filter(Boolean);
    if (!CHECKS[check] || items.length === 0) {
      console.warn(`illustration-lint: rule ${id} has no usable check or words`);
      return { id, part, rule, status: "fail", detail: "This rule cannot be tested as written" };
    }
    const detail = CHECKS[check](items, read)
      .filter(([, found]) => found.length > 0)
      .map(([label, found]) => `${label}: ${found.join(", ")}`)
      .join(". ");
    return { id, part, rule, status: detail ? "fail" : "pass", detail };
  });
}

const rulesOf = (section) =>
  [...section.querySelectorAll("table.rules tbody tr")].map((row) => {
    const [id, part, rule, check, words] = [...row.cells].map((cell) => cell.textContent.trim());
    return { id, part, rule, check, words };
  });

/**
 * The text that a style's Copy button puts on the clipboard, as Markdown for an AI chat.
 * @param {string} title
 * @param {string} opening the "Start the prompt with" paragraph
 * @param {{id: string, part: string, rule: string, check: string, words: string}[]} rules
 * @returns {string}
 */
export function formatStyle(title, opening, rules) {
  const row = (cells) => `| ${cells.join(" | ")} |`;
  return [
    title,
    "",
    opening,
    "",
    row(["#", "Part", "Rule", "Check", "Words"]),
    row(["--", "--", "--", "--", "--"]),
    ...rules.map(({ id, part, rule, check, words }) => row([id, part, rule, check, words])),
  ].join("\n");
}

const LABELS = { fail: "Fail", eye: "By eye", pass: "Pass" };

const tableRow = (tag, values) => {
  const row = document.createElement("tr");
  row.append(...values.map((value) => Object.assign(document.createElement(tag), { textContent: value })));
  return row;
};

// Where the clipboard is refused, the text is shown selected so that it can still be copied.
async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
    setTimeout(() => { button.textContent = COPY_LABEL; }, 1600);
  } catch (error) {
    console.warn("illustration-lint: the clipboard refused the copy", error);
    const box = Object.assign(document.createElement("textarea"), { value: text, readOnly: true, rows: 8 });
    button.textContent = "Select and copy the text below";
    button.after(box);
    box.select();
  }
}

const COPY_LABEL = "Copy the opening line and table";

function addCopyButtons(sections) {
  for (const section of sections) {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "copy", textContent: COPY_LABEL });
    button.addEventListener("click", () => {
      const title = section.querySelector("h2").textContent;
      const opening = section.querySelector(".opening").textContent.trim();
      copy(formatStyle(title, opening, rulesOf(section)), button);
    });
    section.querySelector(".opening").after(button);
  }
}

function openChecker() {
  const form = document.getElementById("lint-form");
  const style = document.getElementById("lint-style");
  const summary = document.getElementById("lint-summary");
  const sections = [...document.querySelectorAll("section:has(table.rules)")];
  style.append(...sections.map((s) => new Option(s.querySelector("h2").textContent, s.id)));
  addCopyButtons(sections);
  form.hidden = false;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const section = document.getElementById(style.value);
    const results = lintPrompt(document.getElementById("lint-prompt").value, rulesOf(section));
    const count = (status) => results.filter((r) => r.status === status).length;
    summary.textContent = `${count("pass")} passed, ${count("fail")} failed, ${count("eye")} to check by eye.`;
    const order = Object.keys(LABELS);
    const table = document.createElement("table");
    table.append(
      tableRow("th", ["#", "Result", "Part", "Rule or problem"]),
      ...results
        .toSorted((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
        .map((r) => tableRow("td", [r.id, LABELS[r.status], r.part, r.detail || r.rule])),
    );
    document.getElementById("lint-results").replaceChildren(table);
  });
}

if (typeof document !== "undefined") openChecker();
