/**
 * Minimal user-agent parser — zero dependencies (SR-2).
 *
 * Extracts device_type, browser, and OS from a user-agent string by substring
 * match on the common browsers and systems. An unknown browser or OS gives
 * `null`. api/routes/analytics.js calls all three exports and stores the results.
 *
 * @module services/ua-parser
 */

/**
 * Parse a user-agent string and return device/browser/OS details.
 *
 * @param {string|null|undefined} ua - The raw user-agent header value.
 * @param {boolean} [hasTouch=false] - Whether the browser reports a touch screen.
 *   An iPad can send a Macintosh user agent, and no Mac has a touch screen.
 * @returns {{ device_type: 'mobile'|'desktop'|'tablet'|null, browser: string|null, os: string|null }}
 */
function parse(ua, hasTouch = false) {
  if (!ua || typeof ua !== "string") {
    return { device_type: null, browser: null, os: null };
  }

  const lower = ua.toLowerCase();
  const isDesktopModeIpad = hasTouch && lower.includes("macintosh");

  // Order matters: an iOS user agent also says "like Mac OS X".

  let os = null;
  if (lower.includes("windows nt")) {
    os = "Windows";
  } else if (lower.includes("iphone") || lower.includes("ipod")) {
    os = "iOS";
  } else if (lower.includes("ipad") || isDesktopModeIpad) {
    os = "iPadOS";
  } else if (lower.includes("mac os x")) {
    os = "macOS";
  } else if (lower.includes("android")) {
    os = "Android";
  } else if (lower.includes("linux") || lower.includes("x11")) {
    os = "Linux";
  }

  // Android tablets omit the "Mobile" token. Check them before the phone case,
  // which matches every Android UA.
  let device_type = "desktop";
  if (
    lower.includes("ipad") ||
    isDesktopModeIpad ||
    (lower.includes("android") && !lower.includes("mobile"))
  ) {
    device_type = "tablet";
  } else if (
    lower.includes("iphone") ||
    lower.includes("ipod") ||
    lower.includes("android") ||
    lower.includes("windows phone")
  ) {
    device_type = "mobile";
  } else if (lower.includes("tablet") || lower.includes("playbook")) {
    device_type = "tablet";
  }

  let browser = null;
  if (lower.includes("edg/") || lower.includes("edge/")) {
    browser = "Edge";
  } else if (lower.includes("opr/") || lower.includes("opera")) {
    browser = "Opera";
  } else if (
    lower.includes("chrome") &&
    !lower.includes("edg") &&
    !lower.includes("opr")
  ) {
    browser = "Chrome";
  } else if (lower.includes("safari") && !lower.includes("chrome")) {
    browser = "Safari";
  } else if (lower.includes("firefox")) {
    browser = "Firefox";
  } else if (lower.includes("msie ") || lower.includes("trident/")) {
    browser = "Internet Explorer";
  }

  return { device_type, browser, os };
}

/**
 * Detect whether a user-agent string belongs to a known bot/crawler.
 * Best-effort substring matching — sophisticated bots that spoof browser
 * UAs will not be detected. Returns false for null/empty input (JS-2).
 *
 * @param {string|null|undefined} ua - The raw user-agent header value.
 * @returns {boolean}
 */
function isBot(ua) {
  if (!ua || typeof ua !== "string") return false;

  const lower = ua.toLowerCase();

  // Well-known bot tokens — add new ones as they appear in logs.
  const botTokens = [
    "googlebot",
    "bingbot",
    "msnbot",
    "slurp", // Yahoo
    "duckduckbot",
    "baiduspider",
    "yandexbot",
    "facebookexternalhit",
    "twitterbot",
    "ahrefsbot",
    "semrushbot",
    "mj12bot", // Majestic
    "dotbot", // Moz
    "rogerbot", // Moz
    "screaming frog",
    "sitebulb",
    "petalbot", // Huawei
    "applebot",
    "linkedinbot",
    "telegrambot",
    "discordbot",
    "whatsapp",
    "pinterest",
    "crawler", // Generic catch-all
    "spider", // Generic catch-all
    "bot/", // Generic catch-all (bot/1.0)
  ];

  for (let i = 0; i < botTokens.length; i++) {
    if (lower.includes(botTokens[i])) return true;
  }

  return false;
}

/**
 * Extract search terms from a search-engine referrer URL.
 * Parses the query parameter used by known engines (Google, Bing, DDG,
 * Yahoo, Yandex). Returns null if the referrer is missing, empty, or not
 * from a recognised search engine.
 *
 * @param {string|null|undefined} referrer - The raw referrer header value.
 * @returns {string|null}
 */
function parseSearchTerms(referrer) {
  if (!referrer || typeof referrer !== "string") return null;

  try {
    const url = new URL(referrer);
    const paramName = searchParamFor(url.hostname);
    if (!paramName) return null;
    // searchParams returns the value decoded. A second decode would change a
    // literal "+" or "%" that the visitor searched for.
    const terms = url.searchParams.get(paramName);
    if (!terms) return null;
    // The cap limits what a forged referrer can store.
    return terms.slice(0, 200).trim() || null;
  } catch {
    // Malformed URL — not a valid referrer.
    return null;
  }
}

// A pattern is tied to the end of the hostname, so google.com.evil.com does not
// match. Any subdomain passes, because only the engine can create one. The
// suffix is .com, .cat or a country code, so google.evil does not match.
const ENGINE_SUFFIX = "(?:com|cat|(?:com?\\.)?[a-z]{2})";
const engineHost = (name) => new RegExp(`(?:^|\\.)${name}\\.${ENGINE_SUFFIX}$`);
const SEARCH_ENGINES = [
  { host: engineHost("google"), param: "q" },
  { host: engineHost("bing"), param: "q" },
  { host: engineHost("duckduckgo"), param: "q" },
  { host: engineHost("search\\.yahoo"), param: "p" },
  { host: engineHost("yandex"), param: "text" },
];

/**
 * Return the query parameter that a search engine uses for its terms.
 *
 * @param {string} hostname - Lowercase hostname from a parsed URL.
 * @returns {string|null} The parameter name, or null when the host is not a known engine.
 */
function searchParamFor(hostname) {
  const engine = SEARCH_ENGINES.find((e) => e.host.test(hostname));
  return engine ? engine.param : null;
}

module.exports = { parse, isBot, parseSearchTerms };
