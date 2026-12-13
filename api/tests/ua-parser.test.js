// ua-parser tests — uses node:test + node:assert.
// Tests parse(), isBot() and parseSearchTerms() functions.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { parse, isBot, parseSearchTerms } = require("../services/ua-parser");

// ── parse() device_type ──────────────────────────────────────────────────────

describe("parse() device_type", () => {
  test("Android phone UA (with Mobile token) is mobile", () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    assert.equal(parse(ua).device_type, "mobile");
  });

  test("Android tablet UA (no Mobile token) is tablet", () => {
    const ua =
      "Mozilla/5.0 (Linux; Android 14; SM-X810) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    assert.equal(parse(ua).device_type, "tablet");
  });

  test("iPad UA is tablet", () => {
    const ua =
      "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/604.1";
    assert.equal(parse(ua).device_type, "tablet");
  });

  test("iPhone UA is mobile", () => {
    const ua =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    assert.equal(parse(ua).device_type, "mobile");
  });

  test("Windows desktop UA is desktop", () => {
    const ua =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0";
    assert.equal(parse(ua).device_type, "desktop");
  });
});

// ── isBot() ──────────────────────────────────────────────────────────────────

describe("isBot()", () => {
  test("returns true for Googlebot UA", () => {
    assert.equal(
      isBot(
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      ),
      true,
    );
  });

  test("returns true for Bingbot UA", () => {
    assert.equal(
      isBot(
        "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      ),
      true,
    );
  });

  test("returns true for Twitterbot UA", () => {
    assert.equal(isBot("Twitterbot/1.0"), true);
  });

  test("returns true for AhrefsBot UA", () => {
    assert.equal(
      isBot(
        "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
      ),
      true,
    );
  });

  test("returns true for SemrushBot UA", () => {
    assert.equal(isBot("SemrushBot/7~bl"), true);
  });

  test("returns false for Chrome desktop UA", () => {
    assert.equal(
      isBot(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ),
      false,
    );
  });

  test("returns false for Safari mobile UA", () => {
    assert.equal(
      isBot(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      ),
      false,
    );
  });

  test("returns false for Firefox desktop UA", () => {
    assert.equal(
      isBot(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0",
      ),
      false,
    );
  });

  test("returns false for null", () => {
    assert.equal(isBot(null), false);
  });

  test("returns false for undefined", () => {
    assert.equal(isBot(undefined), false);
  });

  test("returns false for empty string", () => {
    assert.equal(isBot(""), false);
  });
});

// ── parseSearchTerms() ───────────────────────────────────────────────────────

describe("parseSearchTerms()", () => {
  test("decodes the query once, so a literal + or % stays", () => {
    assert.equal(
      parseSearchTerms("https://www.google.com/search?q=C%2B%2B+100%25+%2541"),
      "C++ 100% %41",
    );
  });

  test("extracts query from Google referrer", () => {
    assert.equal(
      parseSearchTerms(
        "https://www.google.com/search?q=historical+jesus+evidence",
      ),
      "historical jesus evidence",
    );
  });

  test("extracts query from Google URL with extra params", () => {
    assert.equal(
      parseSearchTerms(
        "https://www.google.com/search?q=roman+crucifixion&sourceid=chrome&ie=UTF-8",
      ),
      "roman crucifixion",
    );
  });

  test("extracts query from Bing referrer", () => {
    assert.equal(
      parseSearchTerms("https://www.bing.com/search?q=jesus+of+nazareth"),
      "jesus of nazareth",
    );
  });

  test("extracts query from DuckDuckGo referrer", () => {
    assert.equal(
      parseSearchTerms("https://duckduckgo.com/?q=new+testament+reliability"),
      "new testament reliability",
    );
  });

  test("extracts query from Yahoo referrer (p= param)", () => {
    assert.equal(
      parseSearchTerms("https://search.yahoo.com/search?p=evidence+for+jesus"),
      "evidence for jesus",
    );
  });

  test("extracts query from Yandex referrer (text= param)", () => {
    assert.equal(
      parseSearchTerms("https://yandex.ru/search/?text=historical+jesus"),
      "historical jesus",
    );
  });

  test("returns null for non-search referrer", () => {
    assert.equal(parseSearchTerms("https://example.com/blog/post"), null);
  });

  test("returns null for thejesuswebsite.org referrer", () => {
    assert.equal(
      parseSearchTerms("https://thejesuswebsite.org/evidence/"),
      null,
    );
  });

  test("returns null for null", () => {
    assert.equal(parseSearchTerms(null), null);
  });

  test("returns null for undefined", () => {
    assert.equal(parseSearchTerms(undefined), null);
  });

  test("returns null for empty string", () => {
    assert.equal(parseSearchTerms(""), null);
  });

  test("handles URL-encoded characters", () => {
    assert.equal(
      parseSearchTerms("https://www.google.com/search?q=J%C3%BCrgen+Moltmann"),
      "Jürgen Moltmann",
    );
  });

  test("handles plus signs as spaces", () => {
    assert.equal(
      parseSearchTerms("https://www.google.com/search?q=who+was+jesus"),
      "who was jesus",
    );
  });

  test("extracts terms from country domains and engine subdomains", () => {
    const urls = [
      "https://google.de/search?q=a",
      "https://www.google.co.uk/search?q=a",
      "https://google.com.au/search?q=a",
      "https://images.google.cat/search?q=a",
      "https://cn.bing.com/search?q=a",
      "https://start.duckduckgo.com/?q=a",
      "https://uk.search.yahoo.com/search?p=a",
      "https://yandex.com.tr/search/?text=a",
    ];
    for (const url of urls) {
      assert.equal(parseSearchTerms(url), "a", url);
    }
  });

  test("returns null for a look-alike host", () => {
    const urls = [
      "https://evil-google.com/search?q=a",
      "https://google.evil/search?q=a",
      "https://google.co.evil/search?q=a",
      "https://google.com.evil.com/search?q=a",
      "https://google.com.xyz/search?q=a",
      "https://notbing.com/search?q=a",
      "https://search.yahoo.evil/search?p=a",
      "https://evil.example/?next=google.com&q=a",
    ];
    for (const url of urls) {
      assert.equal(parseSearchTerms(url), null, url);
    }
  });
});

describe("parse() iPad with a Macintosh user agent", () => {
  const ua =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

  test("is a tablet when the browser reports touch", () => {
    assert.deepEqual(parse(ua, true), { device_type: "tablet", browser: "Safari", os: "iPadOS" });
  });

  test("stays a Mac desktop without touch", () => {
    assert.deepEqual(parse(ua), { device_type: "desktop", browser: "Safari", os: "macOS" });
  });
});
