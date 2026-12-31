// The saved words of a diagram: a saved row wins, and its body stays text.

import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { showSavedTexts } from "../diagram-text.js";

test("a saved row replaces its line, markup stays text, and an unknown key is skipped", () => {
  const line = { textContent: "Page words" };
  const other = { textContent: "Kept words" };
  const lines = { '[data-text="title"]': line, '[data-text="intro"]': other };
  const warn = mock.method(console, "warn", () => {});
  showSavedTexts({ querySelector: (selector) => lines[selector] ?? null }, [
    { text_key: "no-such-line", body: "Invented" },
    { text_key: "title", body: "<b>Invented</b>" },
  ]);
  assert.equal(line.textContent, "<b>Invented</b>");
  assert.equal(other.textContent, "Kept words");
  assert.equal(warn.mock.callCount(), 1);
  warn.mock.restore();
});
