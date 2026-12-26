// The one definition of a valid ISBN and of "the same ISBN".
// routes/apologetics.js refuses a value this returns null for, and
// models/apologetic.model.js stores the result in apologetics.isbn_key, whose
// unique index keeps one record to a book.

// Weighted digit sum of the ISBN-13 check: the weights alternate 1 and 3.
const weighted13 = (digits) => [...digits].reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0);

/**
 * The 13-digit form of an ISBN-10 or ISBN-13, spaces and hyphens ignored.
 *
 * @param {string} text
 * @returns {string|null} Null when the length or the check digit is wrong.
 */
function isbnKey(text) {
  const compact = text.replace(/[\s-]/g, "").toUpperCase();
  if (/^97[89]\d{10}$/.test(compact)) return weighted13(compact) % 10 === 0 ? compact : null;
  if (!/^\d{9}[\dX]$/.test(compact)) return null;
  const sum = [...compact].reduce((total, d, i) => total + (d === "X" ? 10 : Number(d)) * (10 - i), 0);
  if (sum % 11 !== 0) return null;
  const stem = `978${compact.slice(0, 9)}`;
  return `${stem}${(10 - (weighted13(stem) % 10)) % 10}`;
}

module.exports = { isbnKey };
