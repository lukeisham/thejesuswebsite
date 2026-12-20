// Table support for the rich-text editor, in document terms: the control set
// the toolbar offers, creating a table block, per-column alignment, the
// header-row switch, and span validation. Structural edits inside the live
// editor (add/remove row and column) run through the editor wrapper, which
// is the only file that touches the vendored library; the helpers here work
// on the stored document shape so they can be tested without a browser.
//
// Existing column widths and colspan/rowspan are preserved locked-but-intact:
// no control here merges, splits or resizes cells, and the wrapper binds no
// such command.
//
// Tested by: admin/tests/admin-rich-text-table.test.js

var globalScope = typeof window !== "undefined" ? window : global;

globalScope.AdminRichTextTable = {};

var AdminRichTextTable = globalScope.AdminRichTextTable;

AdminRichTextTable.ALIGNMENTS = ["left", "center", "right"];

/**
 * The table controls shown while the cursor is in a table, in display order.
 * There is deliberately no merge, split or resize entry.
 *
 * @returns {Array<{id: string, label: string}>}
 */
AdminRichTextTable.controls = function () {
  return [
    { id: "addRowBefore", label: "Add row above" },
    { id: "addRowAfter", label: "Add row below" },
    { id: "deleteRow", label: "Delete row" },
    { id: "addColumnBefore", label: "Add column left" },
    { id: "addColumnAfter", label: "Add column right" },
    { id: "deleteColumn", label: "Delete column" },
    { id: "toggleHeaderRow", label: "Header row" },
    { id: "alignLeft", label: "Align column left" },
    { id: "alignCenter", label: "Align column centre" },
    { id: "alignRight", label: "Align column right" },
    { id: "deleteTable", label: "Delete table" },
  ];
};

function emptyCell(header) {
  return {
    header: !!header,
    align: null,
    colspan: 1,
    rowspan: 1,
    colwidth: null,
    content: [{ type: "paragraph", content: [] }],
  };
}

/**
 * A new table block of empty cells.
 *
 * @param {number} rows
 * @param {number} columns
 * @param {{header?: boolean}} [opts]  first row is a header row unless false
 * @returns {object} table block in the stored document shape
 */
AdminRichTextTable.createTableBlock = function (rows, columns, opts) {
  var rowCount = Math.max(1, Math.min(50, Math.floor(rows) || 1));
  var columnCount = Math.max(1, Math.min(20, Math.floor(columns) || 1));
  var header = !opts || opts.header !== false;
  var out = { type: "table", rows: [] };
  for (var r = 0; r < rowCount; r++) {
    var cells = [];
    for (var c = 0; c < columnCount; c++) cells.push(emptyCell(header && r === 0));
    out.rows.push({ cells: cells });
  }
  return out;
};

/**
 * The grid position of every cell, honouring spans. Each entry names its
 * row and cell indexes in the block plus the grid column it starts in.
 *
 * @param {object} block  table block
 * @returns {Array<{row: number, cell: number, column: number, cellData: object}>}
 */
AdminRichTextTable.cellGrid = function (block) {
  var occupied = {}; // "row,column" covered by a rowspan from above
  var entries = [];
  (block.rows || []).forEach(function (row, rowIndex) {
    var column = 0;
    (row.cells || []).forEach(function (cell, cellIndex) {
      while (occupied[rowIndex + "," + column]) column++;
      entries.push({ row: rowIndex, cell: cellIndex, column: column, cellData: cell });
      for (var dr = 0; dr < (cell.rowspan || 1); dr++) {
        for (var dc = 0; dc < (cell.colspan || 1); dc++) {
          if (dr > 0) occupied[(rowIndex + dr) + "," + (column + dc)] = true;
        }
      }
      column += cell.colspan || 1;
    });
  });
  return entries;
};

/**
 * How many grid columns the table has.
 *
 * @param {object} block
 * @returns {number}
 */
AdminRichTextTable.columnCount = function (block) {
  return AdminRichTextTable.cellGrid(block).reduce(function (max, entry) {
    return Math.max(max, entry.column + (entry.cellData.colspan || 1));
  }, 0);
};

/**
 * Set the alignment of one grid column. A spanned cell covering the column
 * takes the alignment as a whole; spans and widths are untouched. Returns a
 * new block; the input is not changed.
 *
 * @param {object} block
 * @param {number} column  grid column index
 * @param {string|null} align  left, center, right, or null for none
 * @returns {object}
 */
AdminRichTextTable.setColumnAlignment = function (block, column, align) {
  var value = AdminRichTextTable.ALIGNMENTS.indexOf(align) !== -1 ? align : null;
  var copy = JSON.parse(JSON.stringify(block));
  AdminRichTextTable.cellGrid(copy).forEach(function (entry) {
    var span = entry.cellData.colspan || 1;
    if (column >= entry.column && column < entry.column + span) {
      entry.cellData.align = value;
    }
  });
  return copy;
};

/**
 * Switch the first row between header and body cells. Returns a new block.
 *
 * @param {object} block
 * @returns {object}
 */
AdminRichTextTable.toggleHeaderRow = function (block) {
  var copy = JSON.parse(JSON.stringify(block));
  if (!copy.rows || !copy.rows.length) return copy;
  var makeHeader = !copy.rows[0].cells.every(function (cell) { return cell.header; });
  copy.rows[0].cells.forEach(function (cell) { cell.header = makeHeader; });
  return copy;
};

/**
 * Check a table block's span grid: every row covers the same columns, spans
 * stay inside the table, widths match their colspan.
 *
 * @param {object} block
 * @returns {string[]} problems, empty when the table is sound
 */
AdminRichTextTable.validateTableBlock = function (block) {
  var problems = [];
  if (!block || block.type !== "table" || !Array.isArray(block.rows) || !block.rows.length) {
    return ["table has no rows"];
  }
  var columns = AdminRichTextTable.columnCount(block);
  var covered = {};
  AdminRichTextTable.cellGrid(block).forEach(function (entry) {
    var cell = entry.cellData;
    if (!(cell.colspan >= 1) || !(cell.rowspan >= 1)) {
      problems.push("cell at row " + entry.row + " has a span below 1");
    }
    if (entry.row + (cell.rowspan || 1) > block.rows.length) {
      problems.push("cell at row " + entry.row + " spans past the last row");
    }
    if (cell.colwidth !== null && cell.colwidth !== undefined &&
        (!Array.isArray(cell.colwidth) || cell.colwidth.length !== (cell.colspan || 1))) {
      problems.push("cell at row " + entry.row + " has widths that do not match its colspan");
    }
    if (cell.align !== null && cell.align !== undefined &&
        AdminRichTextTable.ALIGNMENTS.indexOf(cell.align) === -1) {
      problems.push("cell at row " + entry.row + " has an unknown alignment");
    }
    for (var dr = 0; dr < (cell.rowspan || 1); dr++) {
      for (var dc = 0; dc < (cell.colspan || 1); dc++) {
        var key = (entry.row + dr) + "," + (entry.column + dc);
        if (covered[key]) problems.push("cells overlap at " + key);
        covered[key] = true;
      }
    }
  });
  for (var r = 0; r < block.rows.length; r++) {
    for (var c = 0; c < columns; c++) {
      if (!covered[r + "," + c]) problems.push("row " + r + " does not cover column " + c);
    }
  }
  return problems;
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = AdminRichTextTable;
}
