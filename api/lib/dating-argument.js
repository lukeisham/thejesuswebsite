// Weighs a dating argument: Biblical data are tests that a date passes or
// fails, outside data are weights, and the dates follow (D-423 to D-426). The
// argument is api/scripts/diagrams/dating-argument.json. build-dating.js draws
// and writes from the result, and guide-diagram-pictures.test.js compares the
// committed files with it.

// A fact that several sources report counts once, at its heaviest (D-423).
function scoreOf(items, holds) {
  const facts = new Map();
  for (const item of items.filter(holds)) {
    const signed = item.stance === "against" ? -item.weight : item.weight;
    const key = `${item.stance}:${item.fact}`;
    if (!facts.has(key) || Math.abs(signed) > Math.abs(facts.get(key))) facts.set(key, signed);
  }
  return [...facts.values()].reduce((sum, value) => sum + value, 0);
}

function single(ranked, what) {
  if (!ranked.length) throw new Error(`dating-argument: nothing passes for ${what}`);
  if (ranked.length > 1 && ranked[0].score === ranked[1].score) {
    throw new Error(`dating-argument: a tie for ${what}; a weight must decide it`);
  }
  return ranked[0];
}

function chooseReigns(argument) {
  return Object.fromEntries(
    argument.reigns.map((reign) => {
      const items = argument.reignWeights.filter((item) => item.reign === reign.id);
      const ranked = reign.years
        .map((year) => ({ year, score: scoreOf(items, (item) => item.year === year) }))
        .sort((a, b) => b.score - a.score);
      return [reign.id, single(ranked, reign.id).year];
    }),
  );
}

// There is no year 0, so a BC birth (a negative year) loses one more year.
const measures = (date) => ({
  ...date,
  years: date.died - date.first,
  ageAtStart: date.first - date.born - (date.born < 0 ? 2 : 1),
});

function satisfies(rule, date, reigns) {
  const value = measures(date)[rule.value];
  const bound = (limit) => (typeof limit === "object" ? reigns[limit.reign] + (limit.offset ?? 0) : limit);
  if (rule.in) return rule.in.includes(value);
  return (rule.min === undefined || value >= bound(rule.min)) && (rule.max === undefined || value <= bound(rule.max));
}

/**
 * Judge one date against every test and weight.
 *
 * @param {object} argument - The contents of dating-argument.json.
 * @param {{born: number, first: number, died: number}} date - Years; BC is negative.
 * @param {Object<string, number>} [reigns] - The winning reign years.
 * @returns {{born: number, first: number, died: number, failed: string[], score: number}}
 */
function judge(argument, { born, first, died }, reigns = chooseReigns(argument)) {
  const date = { born, first, died };
  const failed = argument.tests
    .filter((item) => !item.rules.every((rule) => satisfies(rule, date, reigns)))
    .map((item) => item.id);
  return { ...date, failed, score: scoreOf(argument.weights, (item) => satisfies(item.rule, date, reigns)) };
}

function* everyDate({ born, first, lastDeath }) {
  for (let b = born[0]; b <= born[1]; b += 1) {
    if (b === 0) continue;
    for (let f = first[0]; f <= first[1]; f += 1) {
      for (let d = f; d <= lastDeath; d += 1) yield { born: b, first: f, died: d };
    }
  }
}

/**
 * Try every date in the bounds and rank those that pass all the tests.
 *
 * @param {object} argument - The contents of dating-argument.json.
 * @returns {{reigns: object, winner: object, ranked: object[], nearMisses: object[], rivals: object[]}}
 *   `nearMisses` are the best-weighted dates that fail exactly one test.
 * @throws {Error} When no date passes, or weights tie for a reign or the date.
 */
function weigh(argument) {
  const reigns = chooseReigns(argument);
  const all = [...everyDate(argument.bounds)].map((date) => judge(argument, date, reigns));
  const byScore = (a, b) => b.score - a.score;
  const ranked = all.filter((date) => !date.failed.length).sort(byScore);
  return {
    reigns,
    winner: single(ranked, "the dates"),
    ranked,
    nearMisses: all.filter((date) => date.failed.length === 1).sort(byScore).slice(0, 12),
    rivals: argument.rivals.map((rival) => ({ id: rival.id, name: rival.name, ...judge(argument, rival, reigns) })),
  };
}

module.exports = { weigh, judge };
