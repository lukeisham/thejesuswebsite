// Bible order for passage references. models/resource.model.js sorts the public
// resource lists with it. Each spelling in BOOK_FORMS of
// frontend/assets/js/utils/verse-links.js must be in BOOKS, or a record that
// uses it drops to the end of its list
// (api/tests/guide-resource-records.test.js).
// Guide: setup/ARCHITECTURE/resource-records.md.

// The books in Bible order, each with its spellings split by "|".
const BOOKS = [
    'Genesis|Gen', 'Exodus|Exod|Ex', 'Leviticus|Lev', 'Numbers|Num', 'Deuteronomy|Deut',
    'Joshua|Josh', 'Judges|Judg', 'Ruth', '1 Samuel|1 Sam', '2 Samuel|2 Sam',
    '1 Kings|1 Kgs', '2 Kings|2 Kgs', '1 Chronicles|1 Chron', '2 Chronicles|2 Chron', 'Ezra',
    'Nehemiah|Neh', 'Esther|Esth', 'Job', 'Psalms|Psalm|Pss|Ps', 'Proverbs|Prov',
    'Ecclesiastes|Eccl|Eccles', 'Song of Songs|Song of Solomon|Song', 'Isaiah|Isa', 'Jeremiah|Jer', 'Lamentations|Lam',
    'Ezekiel|Ezek', 'Daniel|Dan', 'Hosea|Hos', 'Joel', 'Amos',
    'Obadiah|Obad', 'Jonah|Jon', 'Micah|Mic', 'Nahum|Nah', 'Habakkuk|Hab',
    'Zephaniah|Zeph', 'Haggai|Hag', 'Zechariah|Zech', 'Malachi|Mal', 'Matthew|Matt|Mt',
    'Mark|Mk', 'Luke|Lk', 'John|Jn', 'Acts', 'Romans|Rom',
    '1 Corinthians|1 Cor', '2 Corinthians|2 Cor', 'Galatians|Gal', 'Ephesians|Eph', 'Philippians|Phil',
    'Colossians|Col', '1 Thessalonians|1 Thess', '2 Thessalonians|2 Thess', '1 Timothy|1 Tim', '2 Timothy|2 Tim',
    'Titus|Tit', 'Philemon|Phlm', 'Hebrews|Heb', 'James|Jas', '1 Peter|1 Pet',
    '2 Peter|2 Pet', '1 John|1 Jn', '2 John|2 Jn', '3 John|3 Jn', 'Jude',
    'Revelation|Rev',
];

const BOOK_NUMBERS = new Map(
    BOOKS.flatMap((spellings, index) =>
        spellings.split('|').map((name) => [name.toLowerCase(), index])),
);

/**
 * Where a reference starts, as a number that sorts in Bible order.
 *
 * @param {string|null|undefined} reference - For example "Luke 1:26-38".
 * @returns {number} Infinity when there is no reference or the book is unknown.
 */
function versePosition(reference) {
    const parts = /^(.+?)\.?\s+(\d+)(?:\s*:\s*(\d+))?/.exec(String(reference ?? '').trim());
    const book = BOOK_NUMBERS.get(parts?.[1].replace(/\s+/g, ' ').toLowerCase());
    if (book === undefined) return Infinity;
    return book * 1_000_000 + Number(parts[2]) * 1_000 + Number(parts[3] ?? 0);
}

module.exports = { versePosition };
