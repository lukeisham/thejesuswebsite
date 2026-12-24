// Compares the structure of two SQLite databases. api/scripts/check-schema.js
// and row 11 of api/tests/guide-database.test.js share it, so that the check on
// a server and the check on the repository mean the same thing.

// Differences that stand between a database built by the migrations and one
// built from schema.sql. The test fails when a listed one no longer exists.
const KNOWN_DRIFT = [
  // Only 005_ adds these, and deploy.sh skips it.
  "blog_posts column hero_image",
  "blog_posts column hero_image_alt",
  // SQLite cannot add a column with a CURRENT_TIMESTAMP default.
  "wikipedia_articles column created_at",
];

const bare = (sql) =>
  (sql || "").replace(/--[^\n]*/g, "").replace(/\bIF NOT EXISTS\b/gi, "").replace(/["\s;]/g, "");

/** Each CHECK of a table, read to its closing bracket. */
function checks(sql) {
  const text = bare(sql);
  return [...text.matchAll(/CHECK\(/gi)].map((match) => {
    let depth = 1;
    let end = match.index + match[0].length;
    while (depth > 0 && end < text.length) {
      depth += text[end] === "(" ? 1 : text[end] === ")" ? -1 : 0;
      end += 1;
    }
    return text.slice(match.index, end);
  });
}

// One entry for each part of the structure. Column order is left out, because
// ALTER TABLE can only add a column at the end.
function shape(db) {
  const parts = new Map();
  const all = (sql, value) => db.prepare(sql).all(value);
  const objects = db.prepare("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all();
  for (const { type, name, sql } of objects) {
    if (type !== "table" || /^CREATE VIRTUAL/i.test(sql)) {
      parts.set(`${type} ${name}`, bare(sql));
      continue;
    }
    parts.set(`table ${name}`, JSON.stringify([/AUTOINCREMENT/i.test(sql), bare(sql).match(/COLLATE(NOCASE|RTRIM|BINARY)/gi)]));
    for (const column of all('SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(?)', name)) {
      parts.set(`${name} column ${column.name}`, JSON.stringify(column));
    }
    const keys = all('SELECT "table", "from", "to", on_update, on_delete FROM pragma_foreign_key_list(?)', name);
    parts.set(`${name} foreign keys`, JSON.stringify(keys.map((key) => JSON.stringify(key)).sort()));
    parts.set(`${name} checks`, JSON.stringify(checks(sql).sort()));
    const unique = all("SELECT name FROM pragma_index_list(?) WHERE origin <> 'c'", name)
      .map((index) => all("SELECT name FROM pragma_index_info(?)", index.name).map((c) => c.name).join(","))
      .sort();
    parts.set(`${name} unique keys`, JSON.stringify(unique));
  }
  return parts;
}

/**
 * The parts of the structure that differ, each named with the side that holds it.
 *
 * @param {import('better-sqlite3').Database} actual - The database to check.
 * @param {import('better-sqlite3').Database} expected - One built from schema.sql.
 * @returns {Array<{part: string, state: ("missing"|"extra"|"different")}>} Sorted by part.
 */
function schemaDrift(actual, expected) {
  const a = shape(actual);
  const e = shape(expected);
  return [...new Set([...a.keys(), ...e.keys()])]
    .filter((part) => a.get(part) !== e.get(part))
    .sort()
    .map((part) => ({ part, state: !a.has(part) ? "missing" : !e.has(part) ? "extra" : "different" }));
}

module.exports = { KNOWN_DRIFT, schemaDrift };
