import { test } from "node:test";
import assert from "node:assert/strict";
import { PAGE_SIZE, pageFromSearch, sliceRows } from "../paged-list.js";

test("a page holds 25 rows and the last one holds the rest", () => {
  const rows = Array.from({ length: 30 }, (_, i) => i);
  assert.equal(sliceRows(rows, { page: 1, limit: PAGE_SIZE }).data.items.length, 25);
  assert.deepEqual(sliceRows(rows, { page: 2, limit: PAGE_SIZE }).data, {
    items: [25, 26, 27, 28, 29],
    total: 30,
    totalPages: 2,
  });
});

test("an address that names no page means page 1", () => {
  assert.equal(pageFromSearch("?page=3"), 3);
  for (const search of ["", "?page=0", "?page=-2", "?page=abc", "?page=1.5"]) {
    assert.equal(pageFromSearch(search), 1, search);
  }
});
