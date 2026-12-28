// Import script tests — covers deriveCap (all conditional rules, multipliers,
// truncation), validateArticle and validateContribution (unknown keys,
// contribution exceeding cap, wrong-sign contribution, Σcontributions ≠
// net_score), and slugFromTitle.
//
// Uses Node built-in test runner (node:test + node:assert/strict), matching the
// existing suite convention. The 25-key rubric is the weights table in
// "Wikipedia algorithm/ALGORITHM_GUIDE_the_what.md".

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Module = require("module");
const { createTestDb } = require("./helpers/db");

// The script requires ../config at load, which opens the real database file.
const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: createTestDb(),
};

const {
  deriveCap,
  validateContribution,
  validateArticle,
  slugFromTitle,
  KNOWN_SIGNAL_KEYS,
  PENDING_SIGNAL_KEYS,
  checkNonPendingSignalsNonZero,
  parseArgs,
  writeArticles,
} = require("../scripts/import-wikipedia-scoring");
const { applyMigration } = require("../lib/migrations");

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Minimal valid article fixture — override fields per test.
 * balanced_debate_hits defaults to 1 (non-zero) so jesus_seminar/mythicist's
 * imbalance surcharge doesn't silently apply to unrelated tests. */
function makeArticle(overrides = {}) {
  return {
    ranking: 1,
    title: "Test Article",
    url: "https://en.wikipedia.org/wiki/Test",
    net_score: 0,
    contributions: Object.fromEntries(
      [...KNOWN_SIGNAL_KEYS].map((k) => [k, 0]),
    ),
    raw_signals: {
      verse_count: 0,
      ref_count: 10,
      manuscript_hits: 0,
      ante_nicene_hits: 0,
      journal_hits: 0,
      book_hits: 0,
      commentary_hits: 0,
      arch_site: false,
      primary_source_quotes: 0,
      poor_referencing: false,
      wiki_quality: false,
      ancient_historian_hits: 0,
      mythicist_hits: 0,
      data_interp_tier: "unclassifiable",
      jesus_seminar_hits: 0,
      jesus_seminar_mult: 1.0,
      mythicist_mult: 1.0,
      ot_nt_criticism: 0,
      jewish_context_hits: 0,
      other_religion_hit: false,
      balanced_debate_hits: 1,
      balanced_debate_named: 0,
      critical_scholar_hits: 0,
      critical_outside_interp: false,
      evangelical_contrast: false,
      has_picture: false,
      has_diagram_or_map: false,
      maps_diagrams_count: 0,
      literary_analysis_hit: false,
      secular_materialist_hits: 0,
    },
    categories: {
      is_passion: false,
      is_miracle: false,
      is_parable: false,
      is_location: false,
      is_teaching: false,
      is_bible_book: false,
    },
    ...overrides,
  };
}

// ── slugFromTitle ───────────────────────────────────────────────────────────

describe("slugFromTitle", () => {
  test("lowercases and replaces spaces with hyphens", () => {
    assert.equal(slugFromTitle("Gospel of Mark"), "gospel-of-mark");
  });

  test("strips trailing hyphens", () => {
    assert.equal(slugFromTitle("Jesus "), "jesus");
  });

  test("handles special characters", () => {
    assert.equal(
      slugFromTitle("Mary, mother of Jesus"),
      "mary-mother-of-jesus",
    );
  });

  test("handles consecutive special characters", () => {
    assert.equal(slugFromTitle("Foo -- Bar"), "foo-bar");
  });
});

// ── deriveCap — unconditional ───────────────────────────────────────────────

describe("deriveCap — unconditional positive", () => {
  test("bible_verses cap is +12", () => {
    assert.equal(
      deriveCap("bible_verses", {}, { verse_count: 23, ref_count: 68 }),
      12,
    );
  });

  test("ante_nicene cap is +6", () => {
    assert.equal(deriveCap("ante_nicene", {}, {}), 6);
  });

  test("primary_quotes cap is +4", () => {
    assert.equal(deriveCap("primary_quotes", {}, {}), 4);
  });

  test("jewish_context cap is +6", () => {
    assert.equal(deriveCap("jewish_context", {}, {}), 6);
  });

  test("wiki_quality cap is +1", () => {
    assert.equal(deriveCap("wiki_quality", {}, {}), 1);
  });

  test("journal_or_book cap is +4 (2 per type)", () => {
    assert.equal(deriveCap("journal_or_book", {}, {}), 4);
  });

  test("maps_diagrams cap is +2", () => {
    assert.equal(deriveCap("maps_diagrams", {}, {}), 2);
  });
});

// ── deriveCap — unconditional negative ──────────────────────────────────────

describe("deriveCap — unconditional negative", () => {
  test("ot_nt_criticism cap is -6", () => {
    assert.equal(deriveCap("ot_nt_criticism", {}, {}), -6);
  });

  test("other_religion cap is -3", () => {
    assert.equal(deriveCap("other_religion", {}, {}), -3);
  });

  test("no_bible_verse cap is -10", () => {
    assert.equal(deriveCap("no_bible_verse", {}, {}), -10);
  });

  test("gnostic_over_emphasis cap is -4", () => {
    assert.equal(deriveCap("gnostic_over_emphasis", {}, {}), -4);
  });
});

// ── deriveCap — data_interp_split (tiered) ─────────────────────────────

describe("deriveCap — data_interp_split", () => {
  test("clear_split → +10", () => {
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_tier: "clear_split" }),
      10,
    );
  });

  test("muddled → -5 (the worst outcome)", () => {
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_tier: "muddled" }),
      -5,
    );
  });

  test("one_sided → 0", () => {
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_tier: "one_sided" }),
      0,
    );
  });

  test("unclassifiable → 0", () => {
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_tier: "unclassifiable" }),
      0,
    );
  });

  test("missing tier → 0", () => {
    assert.equal(deriveCap("data_interp_split", {}, {}), 0);
  });

  test("pending: returns +10 regardless of tier", () => {
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_pending: true, data_interp_tier: "unclassifiable" }),
      10,
    );
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_pending: true, data_interp_tier: "one_sided" }),
      10,
    );
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_pending: true, data_interp_tier: "muddled" }),
      10,
    );
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_pending: true, data_interp_tier: "clear_split" }),
      10,
    );
    // missing tier string still gets +10 when pending
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_pending: true }),
      10,
    );
  });

  test("pending false: falls through to tiered logic", () => {
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_pending: false, data_interp_tier: "unclassifiable" }),
      0,
    );
    assert.equal(
      deriveCap("data_interp_split", {}, { data_interp_pending: false, data_interp_tier: "clear_split" }),
      10,
    );
  });
});

// ── deriveCap — conditional positive ────────────────────────────────────────

describe("deriveCap — conditional positive", () => {
  test("manuscripts: base 6 without teaching or bible_book", () => {
    assert.equal(
      deriveCap(
        "manuscripts",
        { is_teaching: false, is_bible_book: false },
        {},
      ),
      6,
    );
  });

  test("manuscripts: 8 (not doubled) with is_teaching", () => {
    assert.equal(
      deriveCap(
        "manuscripts",
        { is_teaching: true, is_bible_book: false },
        {},
      ),
      8,
    );
  });

  test("manuscripts: 8 with is_bible_book", () => {
    assert.equal(
      deriveCap(
        "manuscripts",
        { is_teaching: false, is_bible_book: true },
        {},
      ),
      8,
    );
  });

  test("arch_site: +2 for non-location (parable no longer zeroed)", () => {
    assert.equal(deriveCap("arch_site", { is_parable: true }, {}), 2);
    assert.equal(deriveCap("arch_site", { is_parable: false }, {}), 2);
  });

  test("arch_site: +8 for is_location (absorbs old location_bonus)", () => {
    assert.equal(deriveCap("arch_site", { is_location: true }, {}), 8);
  });

  test("balanced_debate: base 6 with <2 named representatives", () => {
    assert.equal(
      deriveCap("balanced_debate", {}, { balanced_debate_named: 1 }),
      6,
    );
    assert.equal(
      deriveCap("balanced_debate", {}, { balanced_debate_named: 0 }),
      6,
    );
  });

  test("balanced_debate: ×2 (= 12) with 2+ named representatives", () => {
    assert.equal(
      deriveCap("balanced_debate", {}, { balanced_debate_named: 2 }),
      12,
    );
    assert.equal(
      deriveCap("balanced_debate", {}, { balanced_debate_named: 5 }),
      12,
    );
  });

  test("commentaries: 0 unless is_parable or is_teaching", () => {
    assert.equal(
      deriveCap(
        "commentaries",
        { is_parable: false, is_teaching: false },
        {},
      ),
      0,
    );
  });

  test("commentaries: +6 when is_teaching", () => {
    assert.equal(
      deriveCap("commentaries", { is_parable: false, is_teaching: true }, {}),
      6,
    );
  });

  test("commentaries: +6 when is_parable", () => {
    assert.equal(
      deriveCap("commentaries", { is_parable: true, is_teaching: false }, {}),
      6,
    );
  });

  test("ancient_historians: +6 for non-parable", () => {
    assert.equal(deriveCap("ancient_historians", { is_parable: false }, {}), 6);
  });

  test("ancient_historians: +3 (lower cap) for parable", () => {
    assert.equal(deriveCap("ancient_historians", { is_parable: true }, {}), 3);
  });

  test("literary_analysis: +6 for teaching/bible_book/parable", () => {
    assert.equal(
      deriveCap("literary_analysis", { is_teaching: true }, {}),
      6,
    );
    assert.equal(
      deriveCap("literary_analysis", { is_bible_book: true }, {}),
      6,
    );
    assert.equal(
      deriveCap("literary_analysis", { is_parable: true }, {}),
      6,
    );
  });

  test("literary_analysis: +4 for other articles", () => {
    assert.equal(deriveCap("literary_analysis", {}, {}), 4);
  });

  test("literary_analysis: unaffected by data_interp_pending flag", () => {
    assert.equal(
      deriveCap("literary_analysis", {}, { data_interp_pending: true }),
      4,
    );
    assert.equal(
      deriveCap("literary_analysis", { is_teaching: true }, { data_interp_pending: true }),
      6,
    );
  });

  test("religious_art: 0 for parable/teaching articles regardless of raw signals", () => {
    assert.equal(
      deriveCap(
        "religious_art",
        { is_parable: true },
        { has_picture: true, has_diagram_or_map: true },
      ),
      0,
    );
    assert.equal(
      deriveCap(
        "religious_art",
        { is_teaching: true },
        { has_picture: true, has_diagram_or_map: true },
      ),
      0,
    );
  });

  test("religious_art: 0 when no picture", () => {
    assert.equal(deriveCap("religious_art", {}, { has_picture: false }), 0);
  });

  test("religious_art: -1 when picture but no diagram/map", () => {
    assert.equal(
      deriveCap(
        "religious_art",
        {},
        { has_picture: true, has_diagram_or_map: false },
      ),
      -1,
    );
  });

  test("religious_art: +1 when picture AND diagram/map", () => {
    assert.equal(
      deriveCap(
        "religious_art",
        {},
        { has_picture: true, has_diagram_or_map: true },
      ),
      1,
    );
  });
});

// ── deriveCap — conditional negative ────────────────────────────────────────

describe("deriveCap — conditional negative", () => {
  test("confessional_balance: 0 when no critical scholar cited", () => {
    assert.equal(
      deriveCap("confessional_balance", {}, { critical_scholar_hits: 0 }),
      0,
    );
  });

  test("confessional_balance: -3 outside interpretation sections", () => {
    assert.equal(
      deriveCap(
        "confessional_balance",
        {},
        { critical_scholar_hits: 1, critical_outside_interp: true },
      ),
      -3,
    );
  });

  test("confessional_balance: -1 inside without Evangelical contrast", () => {
    assert.equal(
      deriveCap(
        "confessional_balance",
        {},
        {
          critical_scholar_hits: 1,
          critical_outside_interp: false,
          evangelical_contrast: false,
        },
      ),
      -1,
    );
  });

  test("confessional_balance: 0 inside with Evangelical contrast", () => {
    assert.equal(
      deriveCap(
        "confessional_balance",
        {},
        {
          critical_scholar_hits: 1,
          critical_outside_interp: false,
          evangelical_contrast: true,
        },
      ),
      0,
    );
  });

    // Plan 4 — paragraph-label reuse: -3 tier is now reachable via the dormant fallback (2026-07-31)

    test('confessional_balance: -3 tier imports correctly when critical_outside_interp is true', () => {
      const article = makeArticle({
        net_score: -3,
        raw_signals: {
          critical_scholar_hits: 1,
          critical_outside_interp: true,
          evangelical_contrast: false,
        },
      });
      article.contributions.confessional_balance = -3;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.confessional_balance, -3);
    });

    test('confessional_balance: -3 tier with evangelical_contrast still -3 (outside interp overrides)', () => {
      const article = makeArticle({
        net_score: -3,
        raw_signals: {
          critical_scholar_hits: 1,
          critical_outside_interp: true,
          evangelical_contrast: true,
        },
      });
      article.contributions.confessional_balance = -3;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.confessional_balance, -3);
    });

  test("jesus_seminar: base -6 with mult 1.0 and balanced debate present", () => {
    assert.equal(
      deriveCap(
        "jesus_seminar",
        {},
        { jesus_seminar_mult: 1.0, balanced_debate_hits: 1 },
      ),
      -6,
    );
  });

  test("jesus_seminar: -12 with mult 2 (doubled)", () => {
    assert.equal(
      deriveCap(
        "jesus_seminar",
        {},
        { jesus_seminar_mult: 2, balanced_debate_hits: 1 },
      ),
      -12,
    );
  });

  test("jesus_seminar: -3 with mult 0.5 (truncate toward zero)", () => {
    // −6 × 0.5 = −3, Math.trunc(−3) = −3
    assert.equal(
      deriveCap(
        "jesus_seminar",
        {},
        { jesus_seminar_mult: 0.5, balanced_debate_hits: 1 },
      ),
      -3,
    );
  });

  test("jesus_seminar: defaults to multiplier 1 when missing", () => {
    assert.equal(
      deriveCap("jesus_seminar", {}, { balanced_debate_hits: 1 }),
      -6,
    );
  });

  test("jesus_seminar: further -2 imbalance surcharge when balanced_debate = 0", () => {
    assert.equal(
      deriveCap(
        "jesus_seminar",
        {},
        { jesus_seminar_mult: 1.0, balanced_debate_hits: 0 },
      ),
      -8,
    );
  });

  test("jesus_seminar: worst case -14 (×2 mult and imbalance surcharge)", () => {
    assert.equal(
      deriveCap(
        "jesus_seminar",
        {},
        { jesus_seminar_mult: 2, balanced_debate_hits: 0 },
      ),
      -14,
    );
  });

    // Placement multiplier verification: ×2 and ×0.5 caps now import correctly
    // (Plan 4 — paragraph-label reuse, 2026-07-31)

    test('jesus_seminar: ×2 multiplier (hit in data paragraph) imports correctly', () => {
      const article = makeArticle({
        net_score: -12,
        raw_signals: {
          jesus_seminar_hits: 2,
          jesus_seminar_mult: 2,
          balanced_debate_hits: 7,
        },
      });
      article.contributions.jesus_seminar = -12;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.jesus_seminar, -12);
    });

    test('jesus_seminar: ×0.5 multiplier (hit only in interpretation) imports correctly', () => {
      const article = makeArticle({
        net_score: -3,
        raw_signals: {
          jesus_seminar_hits: 2,
          jesus_seminar_mult: 0.5,
          balanced_debate_hits: 7,
        },
      });
      article.contributions.jesus_seminar = -3;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.jesus_seminar, -3);
    });

    test('jesus_seminar: ×2 multiplier with balanced_debate=0 adds surcharge → -14', () => {
      const article = makeArticle({
        net_score: -14,
        raw_signals: {
          jesus_seminar_hits: 2,
          jesus_seminar_mult: 2,
          balanced_debate_hits: 0,
        },
      });
      article.contributions.jesus_seminar = -14;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.jesus_seminar, -14);
    });

    test('mythicist: ×2 multiplier imports correctly', () => {
      const article = makeArticle({
        net_score: -14,
        raw_signals: {
          mythicist_hits: 2,
          mythicist_mult: 2,
          balanced_debate_hits: 5,
        },
      });
      article.contributions.mythicist = -14;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.mythicist, -14);
    });

    test('mythicist: ×0.5 multiplier imports correctly', () => {
      const article = makeArticle({
        net_score: -3,
        raw_signals: {
          mythicist_hits: 2,
          mythicist_mult: 0.5,
          balanced_debate_hits: 5,
        },
      });
      article.contributions.mythicist = -3;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.mythicist, -3);
    });

    test('mythicist: ×2 multiplier with balanced_debate=0 → -16 (worst case)', () => {
      const article = makeArticle({
        net_score: -16,
        raw_signals: {
          mythicist_hits: 2,
          mythicist_mult: 2,
          balanced_debate_hits: 0,
        },
      });
      article.contributions.mythicist = -16;
      const result = validateArticle(article);
      assert.equal(result.errors.length, 0, result.errors.join(', '));
      assert.equal(result.caps.mythicist, -16);
    });

  test("supernatural_criticism: 0 unless is_miracle or is_passion", () => {
    assert.equal(
      deriveCap(
        "supernatural_criticism",
        { is_miracle: false, is_passion: false },
        {},
      ),
      0,
    );
  });

  test("supernatural_criticism: -8 when is_miracle", () => {
    assert.equal(
      deriveCap("supernatural_criticism", { is_miracle: true }, {}),
      -8,
    );
  });

  test("supernatural_criticism: -8 when is_passion", () => {
    assert.equal(
      deriveCap("supernatural_criticism", { is_passion: true }, {}),
      -8,
    );
  });

  test("secular_materialist: 0 unless is_miracle or is_passion", () => {
    assert.equal(
      deriveCap(
        "secular_materialist",
        { is_miracle: false, is_passion: false },
        {},
      ),
      0,
    );
  });

  test("secular_materialist: -8 when is_miracle or is_passion", () => {
    assert.equal(
      deriveCap("secular_materialist", { is_miracle: true }, {}),
      -8,
    );
    assert.equal(
      deriveCap("secular_materialist", { is_passion: true }, {}),
      -8,
    );
  });

  test("mythicist: base -7 with mult 1.0 and balanced debate present", () => {
    assert.equal(
      deriveCap("mythicist", {}, { mythicist_mult: 1.0, balanced_debate_hits: 1 }),
      -7,
    );
  });

  test("mythicist: -14 with mult 2 (doubled)", () => {
    assert.equal(
      deriveCap("mythicist", {}, { mythicist_mult: 2, balanced_debate_hits: 1 }),
      -14,
    );
  });

  test("mythicist: -3 with mult 0.5 (truncate toward zero)", () => {
    // −7 × 0.5 = −3.5, Math.trunc(−3.5) = −3
    assert.equal(
      deriveCap("mythicist", {}, { mythicist_mult: 0.5, balanced_debate_hits: 1 }),
      -3,
    );
  });

  test("mythicist: defaults to multiplier 1 when missing", () => {
    assert.equal(deriveCap("mythicist", {}, { balanced_debate_hits: 1 }), -7);
  });

  test("mythicist: further -2 imbalance surcharge when balanced_debate = 0", () => {
    assert.equal(
      deriveCap("mythicist", {}, { mythicist_mult: 1.0, balanced_debate_hits: 0 }),
      -9,
    );
  });

  test("mythicist: worst case -16 (×2 mult and imbalance surcharge)", () => {
    assert.equal(
      deriveCap("mythicist", {}, { mythicist_mult: 2, balanced_debate_hits: 0 }),
      -16,
    );
  });

  test("referencing_quality: -9 when ref_count = 0", () => {
    assert.equal(deriveCap("referencing_quality", {}, { ref_count: 0 }), -9);
  });

  test("referencing_quality: +3 when 1 ≤ ref_count ≤ 4", () => {
    assert.equal(deriveCap("referencing_quality", {}, { ref_count: 1 }), 3);
    assert.equal(deriveCap("referencing_quality", {}, { ref_count: 4 }), 3);
  });

  test("referencing_quality: +1 when 5 ≤ ref_count ≤ 9", () => {
    assert.equal(deriveCap("referencing_quality", {}, { ref_count: 5 }), 1);
    assert.equal(deriveCap("referencing_quality", {}, { ref_count: 9 }), 1);
  });

  test("referencing_quality: 0 when ref_count ≥ 10", () => {
    assert.equal(deriveCap("referencing_quality", {}, { ref_count: 10 }), 0);
    assert.equal(deriveCap("referencing_quality", {}, { ref_count: 100 }), 0);
  });

  test("referencing_quality: independent -1 for poor referencing stacks with tier", () => {
    assert.equal(
      deriveCap("referencing_quality", {}, { ref_count: 1, poor_referencing: true }),
      2,
    );
    assert.equal(
      deriveCap("referencing_quality", {}, { ref_count: 10, poor_referencing: true }),
      -1,
    );
    assert.equal(
      deriveCap("referencing_quality", {}, { ref_count: 0, poor_referencing: true }),
      -10,
    );
  });
});

// ── validateContribution ────────────────────────────────────────────────────

describe("validateContribution", () => {
  test("rejects unknown signal key", () => {
    const result = validateContribution(
      "not_a_key",
      0,
      0,
      "Test Article",
    );
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("unknown signal key"));
  });

  test("accepts contribution ≤ cap for positive signals", () => {
    const result = validateContribution("bible_verses", 5, 12, "Test");
    assert.equal(result.valid, true);
  });

  test("accepts contribution = cap", () => {
    const result = validateContribution("bible_verses", 12, 12, "Test");
    assert.equal(result.valid, true);
  });

  test("accepts contribution 0", () => {
    const result = validateContribution("bible_verses", 0, 12, "Test");
    assert.equal(result.valid, true);
  });

  test("accepts negative contribution ≤ |negative cap|", () => {
    // confessional_balance: cap -3, contribution -1
    const result = validateContribution(
      "confessional_balance",
      -1,
      -3,
      "Test",
    );
    assert.equal(result.valid, true);
  });

  test("rejects contribution exceeding cap magnitude", () => {
    const result = validateContribution("bible_verses", 13, 12, "Test");
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("exceeds cap"));
  });

  test("rejects positive contribution on negative-cap signal", () => {
    const result = validateContribution("confessional_balance", 1, -3, "Test");
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("wrong sign"));
  });

  test("rejects negative contribution on positive-cap signal", () => {
    const result = validateContribution("bible_verses", -1, 12, "Test");
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("wrong sign"));
  });

  test("rejects non-zero contribution when cap is 0", () => {
    const result = validateContribution(
      "supernatural_criticism",
      -2,
      0,
      "Test",
    );
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("cap is 0"));
  });
});

// ── validateArticle ─────────────────────────────────────────────────────────

describe("validateArticle", () => {
  test("rejects article with unknown signal key in contributions", () => {
    const article = makeArticle();
    article.contributions.unknown_key = 5;
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects missing title", () => {
    const article = makeArticle({ title: undefined });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects missing url", () => {
    const article = makeArticle({ url: undefined });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects missing ranking", () => {
    const article = makeArticle({ ranking: undefined });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects ranking < 1", () => {
    const article = makeArticle({ ranking: 0 });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects missing net_score", () => {
    const article = makeArticle({ net_score: undefined });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects missing contributions", () => {
    const article = makeArticle({ contributions: undefined });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects missing raw_signals", () => {
    const article = makeArticle({ raw_signals: undefined });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects missing categories", () => {
    const article = makeArticle({ categories: undefined });
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("rejects when Σcontributions ≠ net_score", () => {
    const article = makeArticle({ net_score: 50 });
    // All contributions are 0, so sum = 0 ≠ 50
    const result = validateArticle(article);
    assert.equal(result.valid, false);
    assert.ok(
      result.errors.some((e) => e.includes("net_score")),
      "should report net_score mismatch",
    );
  });

  test("accepts valid article where contributions sum to net_score", () => {
    const article = makeArticle({
      net_score: 20,
      categories: {
        is_passion: false,
        is_miracle: false,
        is_parable: false,
        is_location: false,
        is_teaching: false,
        is_bible_book: false,
      },
    });
    // bible_verses: 12 (cap 12), journal_or_book: 4 (cap 4), wiki_quality: 1
    // (cap 1), primary_quotes: 3 (≤ cap 4) = 20
    article.contributions.bible_verses = 12;
    article.contributions.journal_or_book = 4;
    article.contributions.wiki_quality = 1;
    article.contributions.primary_quotes = 3;
    const result = validateArticle(article);
    assert.equal(result.valid, true, result.errors.join("; "));
  });

  test("rejects contribution exceeding cap via actual cap derivation", () => {
    // manuscripts cap is 6 for non-teaching, non-bible_book
    const article = makeArticle({
      net_score: 12,
      categories: { is_teaching: false, is_bible_book: false },
    });
    article.contributions.manuscripts = 12; // cap should be 6
    const result = validateArticle(article);
    assert.equal(result.valid, false);
  });

  test("returns derived caps on valid article", () => {
    const article = makeArticle({
      categories: { is_teaching: true, is_bible_book: false },
    });
    const result = validateArticle(article);
    assert.equal(result.valid, true);
    // manuscripts should be 8 because is_teaching (not doubled)
    assert.equal(result.caps.manuscripts, 8);
    // bible_verses should be 12
    assert.equal(result.caps.bible_verses, 12);
  });

  test("supernatural_criticism/secular_materialist gated together on is_miracle", () => {
    const article = makeArticle({
      net_score: -16,
      categories: { is_miracle: true },
    });
    article.contributions.supernatural_criticism = -8;
    article.contributions.secular_materialist = -8;
    const result = validateArticle(article);
    assert.equal(result.valid, true, result.errors.join("; "));
    assert.equal(result.caps.supernatural_criticism, -8);
    assert.equal(result.caps.secular_materialist, -8);
  });
});

// ── KNOWN_SIGNAL_KEYS ───────────────────────────────────────────────────────

describe("KNOWN_SIGNAL_KEYS", () => {
  test("contains exactly 25 keys", () => {
    assert.equal(KNOWN_SIGNAL_KEYS.size, 25);
  });

  test("no longer contains removed/folded/merged v1 keys", () => {
    for (const removed of [
      "historical_context",
      "passion_criticism",
      "location_bonus",
      "miracle_criticism",
      "no_references",
      "poor_referencing",
      "niche_bonus",
      "journals",
      "books",
      "gnostic_quoted",
    ]) {
      assert.equal(KNOWN_SIGNAL_KEYS.has(removed), false, removed);
    }
  });

  test("contains the new/renamed v2 keys", () => {
    for (const added of [
      "journal_or_book",
      "gnostic_over_emphasis",
      "referencing_quality",
      "literary_analysis",
      "maps_diagrams",
      "religious_art",
      "secular_materialist",
    ]) {
      assert.equal(KNOWN_SIGNAL_KEYS.has(added), true, added);
    }
  });
});

// ── PENDING_SIGNAL_KEYS ──────────────────────────────────────────────────────

describe("PENDING_SIGNAL_KEYS", () => {
  test("is a subset of KNOWN_SIGNAL_KEYS", () => {
    for (const key of PENDING_SIGNAL_KEYS) {
      assert.ok(KNOWN_SIGNAL_KEYS.has(key), `"${key}" must be in KNOWN_SIGNAL_KEYS`);
    }
  });

  test("literary_analysis is no longer pending (activated 2026-07-31)", () => {
    assert.ok(!PENDING_SIGNAL_KEYS.has("literary_analysis"),
      "literary_analysis should not be pending after signal-10 activation");
  });

  test("balanced_debate is the only remaining pending key", () => {
    assert.equal(PENDING_SIGNAL_KEYS.size, 1);
    assert.ok(PENDING_SIGNAL_KEYS.has("balanced_debate"));
  });

  test("data_interp_split is no longer pending (activated 2026-07-30)", () => {
    assert.equal(PENDING_SIGNAL_KEYS.has("data_interp_split"), false);
  });

  test("does not contain non-pending keys", () => {
    assert.equal(PENDING_SIGNAL_KEYS.has("bible_verses"), false);
    assert.equal(PENDING_SIGNAL_KEYS.has("manuscripts"), false);
    assert.equal(PENDING_SIGNAL_KEYS.has("jesus_seminar"), false);
    assert.equal(PENDING_SIGNAL_KEYS.has("data_interp_split"), false);
  });
});

// ── checkNonPendingSignalsNonZero ─────────────────────────────────────────────

describe("checkNonPendingSignalsNonZero", () => {
  test("returns empty array when all non-pending keys have a non-zero contribution", () => {
    const validated = [
      {
        article: makeArticle({
          contributions: Object.fromEntries(
            [...KNOWN_SIGNAL_KEYS].map((k) => [
              k,
              PENDING_SIGNAL_KEYS.has(k) ? 0 : 1,
            ]),
          ),
        }),
      },
    ];
    const zeroKeys = checkNonPendingSignalsNonZero(
      validated,
      PENDING_SIGNAL_KEYS,
    );
    assert.deepEqual(zeroKeys, []);
  });

  test("returns zeroed keys when a non-pending signal is all-zero", () => {
    const validated = [
      {
        article: makeArticle({
          contributions: Object.fromEntries(
            [...KNOWN_SIGNAL_KEYS].map((k) => [
              k,
              k === "bible_verses"
                ? 0
                : PENDING_SIGNAL_KEYS.has(k)
                  ? 0
                  : 1,
            ]),
          ),
        }),
      },
    ];
    const zeroKeys = checkNonPendingSignalsNonZero(
      validated,
      PENDING_SIGNAL_KEYS,
    );
    assert.ok(zeroKeys.includes("bible_verses"));
    assert.equal(zeroKeys.includes("data_interp_split"), false);
    assert.equal(zeroKeys.includes("literary_analysis"), false);
  });

  test("skips pending keys even when they are all-zero", () => {
    const validated = [
      {
        article: makeArticle({
          contributions: Object.fromEntries(
            [...KNOWN_SIGNAL_KEYS].map((k) => [
              k,
              PENDING_SIGNAL_KEYS.has(k) ? 0 : 1,
            ]),
          ),
        }),
      },
    ];
    const zeroKeys = checkNonPendingSignalsNonZero(
      validated,
      PENDING_SIGNAL_KEYS,
    );
    assert.deepEqual(zeroKeys, []);
  });

  test("spans multiple articles to find non-zero contributions", () => {
    const article1 = makeArticle({
      contributions: Object.fromEntries(
        [...KNOWN_SIGNAL_KEYS].map((k) => [
          k,
          k === "bible_verses" ? 5 : 0,
        ]),
      ),
    });
    const article2 = makeArticle({
      contributions: Object.fromEntries(
        [...KNOWN_SIGNAL_KEYS].map((k) => [
          k,
          k === "ante_nicene" ? 3 : 0,
        ]),
      ),
    });
    const zeroKeys = checkNonPendingSignalsNonZero(
      [
        { article: article1 },
        { article: article2 },
      ],
      PENDING_SIGNAL_KEYS,
    );
    assert.ok(zeroKeys.length > 0);
    assert.equal(zeroKeys.includes("bible_verses"), false);
    assert.equal(zeroKeys.includes("ante_nicene"), false);
  });
});

// ── Signal 3: data_interp_split — activated, target weight +10/-5/0/0 ───────

describe("data_interp_split (activated 2026-07-30, propagated to target weight 2026-07-31)", () => {
  test("is NO LONGER in PENDING_SIGNAL_KEYS (all-zero guard now applies)", () => {
    assert.equal(PENDING_SIGNAL_KEYS.has("data_interp_split"), false);
  });

  test("clear_split → +10 cap, valid contribution imports", () => {
    const cap = deriveCap(
      "data_interp_split",
      {},
      { data_interp_tier: "clear_split" },
    );
    assert.equal(cap, 10);
    const result = validateContribution("data_interp_split", 10, cap, "Test");
    assert.ok(result.valid);
  });

  test("muddled → -5 cap, valid contribution imports", () => {
    const cap = deriveCap(
      "data_interp_split",
      {},
      { data_interp_tier: "muddled" },
    );
    assert.equal(cap, -5);
    const result = validateContribution("data_interp_split", -5, cap, "Test");
    assert.ok(result.valid);
  });

  test("contribution outside [0, +10] range aborts on a clear_split cap", () => {
    const result = validateContribution(
      "data_interp_split",
      15,
      10,
      "Test Article",
    );
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("exceeds cap"));
  });

  test("contribution outside [-5, 0] range aborts on a muddled cap", () => {
    const result = validateContribution(
      "data_interp_split",
      -8,
      -5,
      "Test Article",
    );
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("exceeds cap"));
  });

  test("positive contribution on a muddled (negative) cap aborts — wrong sign", () => {
    const result = validateContribution(
      "data_interp_split",
      3,
      -5,
      "Test Article",
    );
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("wrong sign"));
  });

  test("negative contribution on a clear_split (positive) cap aborts — wrong sign", () => {
    const result = validateContribution(
      "data_interp_split",
      -3,
      10,
      "Test Article",
    );
    assert.equal(result.valid, false);
    assert.ok(result.error.includes("wrong sign"));
  });

  test("all-zero on activated key is REJECTED by guard (no longer pending)", () => {
    const validated = [
      {
        article: makeArticle({
          contributions: Object.fromEntries(
            [...KNOWN_SIGNAL_KEYS].map((k) => [
              k,
              k === "data_interp_split"
                ? 0
                : PENDING_SIGNAL_KEYS.has(k)
                ? 0
                : 1,
            ]),
          ),
        }),
      },
    ];
    const zeroKeys = checkNonPendingSignalsNonZero(
      validated,
      PENDING_SIGNAL_KEYS,
    );
    assert.equal(
      zeroKeys.includes("data_interp_split"),
      true,
      "data_interp_split is no longer pending — all-zero corpus must abort the import",
    );
  });
});

// ── Signal 10: literary_analysis — activated 2026-07-31 ───────────────────────

describe("literary_analysis (activated 2026-07-31)", () => {
  test("is NO LONGER in PENDING_SIGNAL_KEYS (all-zero guard now applies)", () => {
    assert.ok(!PENDING_SIGNAL_KEYS.has("literary_analysis"));
  });

  test("deriveCap returns +6 for parable articles", () => {
    const cap = deriveCap("literary_analysis", {
      is_parable: true, is_teaching: false, is_bible_book: false,
    }, {});
    assert.equal(cap, 6);
  });

  test("deriveCap returns +6 for teaching articles", () => {
    const cap = deriveCap("literary_analysis", {
      is_parable: false, is_teaching: true, is_bible_book: false,
    }, {});
    assert.equal(cap, 6);
  });

  test("deriveCap returns +6 for bible_book articles", () => {
    const cap = deriveCap("literary_analysis", {
      is_parable: false, is_teaching: false, is_bible_book: true,
    }, {});
    assert.equal(cap, 6);
  });

  test("deriveCap returns +4 for other articles", () => {
    const cap = deriveCap("literary_analysis", {
      is_parable: false, is_teaching: false, is_bible_book: false,
    }, {});
    assert.equal(cap, 4);
  });

  test("+6 contribution imports for a parable article", () => {
    const article = makeArticle({
      net_score: 6,
      contributions: { literary_analysis: 6 },
      categories: { is_parable: true },
    });
    const result = validateArticle(article);
    assert.equal(result.errors.length, 0, result.errors.join(', '));
    assert.equal(result.caps.literary_analysis, 6);
  });

  test("+4 contribution imports for a non-parable article", () => {
    const article = makeArticle({
      net_score: 4,
      contributions: { literary_analysis: 4 },
      categories: { is_parable: false },
    });
    const result = validateArticle(article);
    assert.equal(result.errors.length, 0, result.errors.join(', '));
    assert.equal(result.caps.literary_analysis, 4);
  });

  test("contribution exceeding +6 cap aborts", () => {
    const article = makeArticle({
      net_score: 7,
      contributions: { literary_analysis: 7 },
      categories: { is_parable: true },
    });
    const result = validateArticle(article);
    assert.ok(result.errors.length > 0);
  });

  test("all-zero on activated key is REJECTED by guard (no longer pending)", () => {
    const validated = [
      {
        article: makeArticle({
          contributions: { literary_analysis: 0, bible_verses: 3 },
          net_score: 3,
        }),
        caps: { literary_analysis: 6 },
      },
    ];
    const zeroKeys = checkNonPendingSignalsNonZero(validated, PENDING_SIGNAL_KEYS);
    assert.ok(zeroKeys.includes("literary_analysis"),
      "literary_analysis should be caught by all-zero guard now that it's activated");
  });
});

// ── parseArgs ─────────────────────────────────────────────────────────────────

describe("parseArgs", () => {
  test("parses --purge-missing flag", () => {
    const args = parseArgs(["--purge-missing"]);
    assert.equal(args.purgeMissing, true);
    assert.equal(args.publish, false);
  });

  test("defaults purgeMissing to false", () => {
    const args = parseArgs([]);
    assert.equal(args.purgeMissing, false);
  });

  test("combines --purge-missing with --publish", () => {
    const args = parseArgs(["--publish", "--purge-missing"]);
    assert.equal(args.publish, true);
    assert.equal(args.purgeMissing, true);
  });
});

// ── writeArticles (in-memory database) ────────────────────────────────────────

describe("writeArticles", () => {
  const url = (name) => `https://en.wikipedia.org/wiki/${name}`;
  const caps = Object.fromEntries([...KNOWN_SIGNAL_KEYS].map((k) => [k, 0]));
  const entry = (name, ranking) => ({
    article: makeArticle({ title: `Export ${name}`, url: url(name), ranking }),
    caps,
  });

  function seed(database, slug, articleUrl, published) {
    database
      .prepare(
        "INSERT INTO wikipedia_articles (slug, wikipedia_article_title, wikipedia_article_url, wikipedia_article_rank_number, published_draft) VALUES (?, ?, ?, 99, ?)",
      )
      .run(slug, `Admin ${slug}`, articleUrl, published);
  }

  const rows = (database) =>
    database
      .prepare(
        "SELECT slug, wikipedia_article_title AS title, wikipedia_article_rank_number AS rank, published_draft AS published FROM wikipedia_articles ORDER BY slug",
      )
      .all();

  test("a URL match keeps the admin title and takes the new rank", () => {
    const database = createTestDb();
    seed(database, "kept", url("Kept"), 1);

    const counts = writeArticles(database, [entry("Kept", 2), entry("New", 1)], { publish: true, purgeMissing: false });

    assert.equal(counts.updatedCount, 1);
    assert.equal(counts.createdCount, 1);
    assert.deepEqual(rows(database), [
      { slug: "export-new", title: "Export New", rank: 1, published: 1 },
      { slug: "kept", title: "Admin kept", rank: 2, published: 1 },
    ]);
  });

  test("--purge-missing deletes absent published rows and keeps drafts", () => {
    const database = createTestDb();
    seed(database, "draft", url("Draft"), 0);
    seed(database, "draft-no-url", null, 0);
    seed(database, "gone", url("Gone"), 1);
    seed(database, "gone-no-url", null, 1);

    const counts = writeArticles(database, [entry("New", 1)], { publish: true, purgeMissing: true });

    assert.equal(counts.purgedCount, 2);
    assert.deepEqual(rows(database).map((r) => r.slug), ["draft", "draft-no-url", "export-new"]);
  });

  test("without --purge-missing every absent row stays", () => {
    const database = createTestDb();
    seed(database, "gone", url("Gone"), 1);

    const counts = writeArticles(database, [entry("New", 1)], { publish: false, purgeMissing: false });

    assert.equal(counts.purgedCount, 0);
    assert.deepEqual(rows(database).map((r) => r.slug), ["export-new", "gone"]);
  });
});

// ── Import key (issue 772) ──────────────────────────────────────────────────

describe("writeArticles import key (wikipedia_import_url)", () => {
  const url = (name) => `https://en.wikipedia.org/wiki/${name}`;
  const caps = Object.fromEntries([...KNOWN_SIGNAL_KEYS].map((k) => [k, 0]));
  const entry = (name, ranking) => ({
    article: makeArticle({ title: `Export ${name}`, url: url(name), ranking }),
    caps,
  });

  // A row the import created, so its key is set. The admin may later change
  // wikipedia_article_url, but not the key.
  function seedImported(database, slug, importUrl, articleUrl) {
    database
      .prepare(
        "INSERT INTO wikipedia_articles (slug, wikipedia_article_title, wikipedia_article_url, wikipedia_import_url, wikipedia_article_rank_number, published_draft) VALUES (?, ?, ?, ?, 99, 1)",
      )
      .run(slug, `Admin ${slug}`, articleUrl, importUrl);
  }

  // A legacy row from before migration 152: its key is NULL.
  function seedLegacy(database, slug, articleUrl) {
    database
      .prepare(
        "INSERT INTO wikipedia_articles (slug, wikipedia_article_title, wikipedia_article_url, wikipedia_article_rank_number, published_draft) VALUES (?, ?, ?, 99, 1)",
      )
      .run(slug, `Admin ${slug}`, articleUrl);
  }

  const row = (database, slug) =>
    database
      .prepare(
        "SELECT slug, wikipedia_article_url AS articleUrl, wikipedia_import_url AS importUrl, wikipedia_article_rank_number AS rank, wikipedia_article_title AS title FROM wikipedia_articles WHERE slug = ?",
      )
      .get(slug);

  test("an edited URL survives import with no duplicate and is not purged", () => {
    const database = createTestDb();
    seedImported(database, "edited", url("Kept"), url("Edited By Admin"));

    const counts = writeArticles(database, [entry("Kept", 3)], { publish: true, purgeMissing: true });

    assert.equal(counts.createdCount, 0);
    assert.equal(counts.updatedCount, 1);
    assert.equal(counts.purgedCount, 0);
    assert.equal(database.prepare("SELECT COUNT(*) AS n FROM wikipedia_articles").pluck().get(), 1);
    assert.deepEqual(row(database, "edited"), {
      slug: "edited",
      articleUrl: url("Edited By Admin"),
      importUrl: url("Kept"),
      rank: 3,
      title: "Admin edited",
    });
  });

  test("a legacy NULL-key row matches on its URL and gets its key backfilled", () => {
    const database = createTestDb();
    seedLegacy(database, "legacy", url("Legacy"));

    const counts = writeArticles(database, [entry("Legacy", 2)], { publish: true, purgeMissing: true });

    assert.equal(counts.updatedCount, 1);
    assert.equal(counts.createdCount, 0);
    assert.equal(counts.purgedCount, 0);
    assert.equal(row(database, "legacy").importUrl, url("Legacy"));
  });

  test("a row created by the import stores its key on insert", () => {
    const database = createTestDb();

    writeArticles(database, [entry("Fresh", 1)], { publish: true, purgeMissing: false });

    assert.equal(row(database, "export-fresh").importUrl, url("Fresh"));
  });

  test("two rows with one key: the lowest id is matched and no row is created", () => {
    const database = createTestDb();
    seedImported(database, "first", url("Twin"), url("Twin"));
    seedImported(database, "second", url("Twin"), url("Twin"));

    const counts = writeArticles(database, [entry("Twin", 1)], { publish: true, purgeMissing: false });

    assert.equal(counts.updatedCount, 1);
    assert.equal(counts.createdCount, 0);
    assert.equal(row(database, "first").rank, 1);
    assert.equal(row(database, "second").rank, 99);
  });

  test("an edited row's key is not taken by a legacy row with the same URL", () => {
    const database = createTestDb();
    seedImported(database, "edited", url("Shared"), url("Moved Away"));
    seedLegacy(database, "legacy", url("Shared"));

    writeArticles(database, [entry("Shared", 1)], { publish: true, purgeMissing: false });

    assert.equal(row(database, "edited").rank, 1);
    assert.equal(row(database, "legacy").rank, 99);
    assert.equal(row(database, "legacy").importUrl, null);
  });

  test("a manual NULL-key row not in the export is still purged when published", () => {
    const database = createTestDb();
    seedLegacy(database, "manual", null);

    const counts = writeArticles(database, [entry("New", 1)], { publish: true, purgeMissing: true });

    assert.equal(counts.purgedCount, 1);
    assert.equal(row(database, "manual"), undefined);
  });
});

describe("migration 152 (wikipedia_import_url)", () => {
  test("backfills the key from wikipedia_article_url and runs once", () => {
    const database = createTestDb();
    database.exec("DROP INDEX idx_wikipedia_articles_import_url; ALTER TABLE wikipedia_articles DROP COLUMN wikipedia_import_url");
    database
      .prepare("INSERT INTO wikipedia_articles (slug, wikipedia_article_url) VALUES ('old', 'https://en.wikipedia.org/wiki/Old')")
      .run();

    applyMigration(database, "152_add_wikipedia_import_url.sql");

    assert.equal(
      database.prepare("SELECT wikipedia_import_url FROM wikipedia_articles WHERE slug = 'old'").pluck().get(),
      "https://en.wikipedia.org/wiki/Old",
    );
    assert.throws(() => applyMigration(database, "152_add_wikipedia_import_url.sql"));
  });
});
