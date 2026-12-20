// AdminRichTextTable tests — node:test + node:assert.
// Attribute mapping and locked-span preservation in document terms; actual
// grid insert/edit, keyboard traversal and phone behaviour are Tier 3.

const test = require("node:test");
const assert = require("node:assert/strict");

const Table = require("../assets/js/admin-rich-text-table.js");

const SPANNED = {
  type: "table",
  rows: [
    {
      cells: [
        { header: true, align: "left", colspan: 2, rowspan: 1, colwidth: [120, 80], content: [{ type: "paragraph", content: [{ type: "text", text: "Wide" }] }] },
        { header: true, align: "right", colspan: 1, rowspan: 2, colwidth: [60], content: [{ type: "paragraph", content: [{ type: "text", text: "Tall" }] }] },
      ],
    },
    {
      cells: [
        { header: false, align: "center", colspan: 1, rowspan: 1, colwidth: [120], content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] },
        { header: false, align: null, colspan: 1, rowspan: 1, colwidth: [80], content: [{ type: "paragraph", content: [{ type: "text", text: "b" }] }] },
      ],
    },
  ],
};

test("controls are the basic set with no merge, split or resize", () => {
  const ids = Table.controls().map((control) => control.id);
  assert.deepEqual(ids, [
    "addRowBefore", "addRowAfter", "deleteRow",
    "addColumnBefore", "addColumnAfter", "deleteColumn",
    "toggleHeaderRow", "alignLeft", "alignCenter", "alignRight", "deleteTable",
  ]);
  assert.equal(ids.some((id) => /merge|split|resize/i.test(id)), false);
});

test("createTableBlock makes a header row of empty cells", () => {
  const block = Table.createTableBlock(2, 3);
  assert.equal(block.rows.length, 2);
  assert.equal(block.rows[0].cells.length, 3);
  assert.equal(block.rows[0].cells.every((cell) => cell.header), true);
  assert.equal(block.rows[1].cells.every((cell) => !cell.header), true);
  assert.deepEqual(Table.validateTableBlock(block), []);
  assert.equal(Table.createTableBlock(0, 0).rows.length, 1);
  assert.equal(Table.createTableBlock(2, 2, { header: false }).rows[0].cells[0].header, false);
});

test("column count and grid honour spans", () => {
  assert.equal(Table.columnCount(SPANNED), 3);
  const grid = Table.cellGrid(SPANNED);
  assert.deepEqual(grid.map((entry) => [entry.row, entry.column]),
    [[0, 0], [0, 2], [1, 0], [1, 1]]);
  assert.deepEqual(Table.validateTableBlock(SPANNED), []);
});

test("setColumnAlignment aligns a column and keeps spans and widths intact", () => {
  const aligned = Table.setColumnAlignment(SPANNED, 1, "right");
  // The wide header spans columns 0-1, so it takes the alignment whole.
  assert.equal(aligned.rows[0].cells[0].align, "right");
  assert.equal(aligned.rows[0].cells[0].colspan, 2);
  assert.deepEqual(aligned.rows[0].cells[0].colwidth, [120, 80]);
  assert.equal(aligned.rows[1].cells[1].align, "right");
  assert.equal(aligned.rows[1].cells[0].align, "center");
  assert.deepEqual(Table.validateTableBlock(aligned), []);
  // The input block is not changed.
  assert.equal(SPANNED.rows[0].cells[0].align, "left");
  // An unknown alignment clears to null rather than storing junk.
  assert.equal(Table.setColumnAlignment(SPANNED, 0, "justify").rows[1].cells[0].align, null);
});

test("toggleHeaderRow switches the first row both ways", () => {
  const off = Table.toggleHeaderRow(SPANNED);
  assert.equal(off.rows[0].cells.every((cell) => !cell.header), true);
  const on = Table.toggleHeaderRow(off);
  assert.equal(on.rows[0].cells.every((cell) => cell.header), true);
  assert.equal(SPANNED.rows[0].cells[0].header, true);
});

test("validateTableBlock names span, width and alignment problems", () => {
  const broken = JSON.parse(JSON.stringify(SPANNED));
  broken.rows[1].cells.pop();
  assert.match(Table.validateTableBlock(broken).join(" "), /does not cover column/);

  const badWidth = JSON.parse(JSON.stringify(SPANNED));
  badWidth.rows[0].cells[0].colwidth = [120];
  assert.match(Table.validateTableBlock(badWidth).join(" "), /widths that do not match/);

  const badAlign = JSON.parse(JSON.stringify(SPANNED));
  badAlign.rows[0].cells[0].align = "justify";
  assert.match(Table.validateTableBlock(badAlign).join(" "), /unknown alignment/);

  assert.deepEqual(Table.validateTableBlock({ type: "table", rows: [] }),
    ["table has no rows"]);
});
