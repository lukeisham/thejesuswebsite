// Typo-tolerant word matching, the one definition of "fuzzy" for the site.
// Public search (models/search.model.js) expands a typed word into near index
// terms with typoDistance; the admin lists (manuscripts, pictures, content)
// use fuzzyMatch, so every Fuzzy toggle forgives the same mistakes.

// One wrong letter in a short word changes what it means, so the allowance
// grows with length. Words over the cap are not compared, which bounds the
// work one public request can ask for.
const MAX_WORD_LENGTH = 32;
const allowedTypos = (word) =>
  word.length < 4 || word.length > MAX_WORD_LENGTH ? 0 : word.length < 8 ? 1 : 2;

/**
 * Lower-case words without accents, matching how the FTS5 tokeniser stores them.
 *
 * @param {*} text
 * @returns {string[]}
 */
function words(text) {
  return (
    String(text ?? "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/**
 * The number of edits (insert, delete, replace, swap of neighbours) between a
 * typed word and the closest start of a term. A start, not the whole term,
 * because the visitor may still be typing it.
 *
 * @param {string} word
 * @param {string} term
 * @returns {number|null} Null when the edits exceed the allowance for `word`.
 */
function typoDistance(word, term) {
  const max = allowedTypos(word);
  if (term.length < word.length - max) return null;
  const width = Math.min(term.length, word.length + max);
  let older = [];
  let previous = Array.from({ length: width + 1 }, (_, j) => j);
  for (let i = 1; i <= word.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= width; j += 1) {
      const cost = word[i - 1] === term[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && word[i - 1] === term[j - 2] && word[i - 2] === term[j - 1]) {
        row[j] = Math.min(row[j], older[j - 2] + 1);
      }
    }
    older = previous;
    previous = row;
  }
  const distance = Math.min(...previous);
  return distance <= max ? distance : null;
}

/**
 * Whether every word of the query is in the text, or is a near miss of one of
 * its words. The substring test keeps each exact hit a fuzzy hit too.
 *
 * @param {string} text
 * @param {string} query
 * @returns {boolean}
 */
function fuzzyMatch(text, query) {
  const wanted = words(query);
  const terms = words(text);
  const joined = terms.join(" ");
  return (
    wanted.length > 0 &&
    wanted.every(
      (word) => joined.includes(word) || terms.some((term) => typoDistance(word, term) !== null),
    )
  );
}

const registered = new WeakSet();

/**
 * Make `fuzzy_match(text, query)` callable in SQL on a connection, so a paged
 * list keeps its filters, order and total while it matches loosely.
 *
 * @param {import('better-sqlite3').Database} database
 * @returns {void}
 */
function registerFuzzyMatch(database) {
  if (registered.has(database)) return;
  database.function("fuzzy_match", { deterministic: true }, (text, query) =>
    fuzzyMatch(text, query) ? 1 : 0,
  );
  registered.add(database);
}

module.exports = { words, typoDistance, fuzzyMatch, registerFuzzyMatch };
