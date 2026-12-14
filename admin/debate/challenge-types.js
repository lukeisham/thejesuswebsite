// The popular and academic challenge pages share their scripts. A page picks
// its entry here with data-challenge-type on <body>, so a value that differs
// between the two belongs in this table or in the page's own HTML.

const TYPES = {
  popular: {
    adjective: "Popular",
    // The API path and the publishing type of Admin.publishItem.
    resource: "popular-challenges",
    titleExample: "e.g. The Minimal Facts Argument",
    slugExample: "e.g. minimal-facts-argument",
    keywordsExample: "e.g. resurrection, minimal facts",
  },
  academic: {
    adjective: "Academic",
    resource: "academic-challenges",
    titleExample: "e.g. The Criterion of Embarrassment",
    slugExample: "e.g. criterion-of-embarrassment",
    keywordsExample: "e.g. criterion, embarrassment",
  },
};

/**
 * @returns {{adjective: string, resource: string, titleExample: string,
 *   slugExample: string, keywordsExample: string}} the entry that the page names
 * @throws {Error} when the page names no known type
 */
export function readChallengeType() {
  const name = document.body.dataset.challengeType;
  if (!Object.hasOwn(TYPES, name)) {
    throw new Error(`Unknown data-challenge-type on <body>: ${name}`);
  }
  return TYPES[name];
}
