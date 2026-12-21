// Smoke tests for assets/js/utils/esv-link-guard.js. The real module runs in a
// small VM over a fake document and a fake fetch (TEST-8), so no network is
// touched. The probe under test is the real probeEsvOrigin() from api.js.
//
// Run with: node --test frontend/tests/esv-link-guard.test.js

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { pathToFileURL } = require("node:url");

const GUARD = path.resolve(__dirname, "../assets/js/utils/esv-link-guard.js");
const guardSource = fs.readFileSync(GUARD, "utf8");

const realFetch = globalThis.fetch;
const realWarn = console.warn;
let ESV_ORIGIN;
let probeEsvOrigin;

before(async () => {
  ({ ESV_ORIGIN } = await import(
    pathToFileURL(path.resolve(__dirname, "../assets/js/utils/verse-links.js")).href
  ));
  ({ probeEsvOrigin } = await import(
    pathToFileURL(path.resolve(__dirname, "../assets/js/api.js")).href
  ));
});

after(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

function loadGuard(sandbox) {
  const source = guardSource
    .replace(/^import .*$/gm, "")
    .replace(/^export\s+/gm, "");
  vm.runInNewContext(
    `${source}\nthis.exports = { initEsvLinkGuard, showEsvUnreachable };`,
    sandbox,
  );
  return sandbox.exports;
}

function makeDocument() {
  const listeners = {};
  const messages = [];
  return {
    baseURI: "https://example.test/page",
    listeners,
    messages,
    addEventListener(type, listener, capture) {
      listeners[type] = { listener, capture };
    },
    querySelectorAll(selector) {
      return selector === ".toast__message" ? messages : [];
    },
  };
}

function makeToast(document) {
  const calls = [];
  return {
    calls,
    showToast(message, variant, options) {
      calls.push({ message, variant, options });
      document.messages.push({ textContent: message });
    },
  };
}

function makeLink(href) {
  const link = {
    href,
    getAttribute(name) {
      return name === "href" ? href : null;
    },
    closest(selector) {
      return selector === "a[href]" ? link : null;
    },
  };
  return link;
}

function makeClick(link) {
  return {
    target: link,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

function setup({ online = true, fetchImpl = async () => ({}) } = {}) {
  const fetchCalls = [];
  globalThis.fetch = async (url, options) => {
    fetchCalls.push({ url, options });
    return fetchImpl();
  };
  const document = makeDocument();
  const toast = makeToast(document);
  const sandbox = {
    document,
    navigator: { onLine: online },
    showToast: toast.showToast,
    probeEsvOrigin,
    ESV_ORIGIN,
    URL,
    setTimeout,
    clearTimeout,
    console,
  };
  const exports = loadGuard(sandbox);
  return { document, toast, exports, fetchCalls };
}

describe("esv-link-guard", () => {
  test("importing the module attaches no listener and makes no request", () => {
    console.warn = () => {};
    const { document, toast, fetchCalls } = setup();
    assert.deepEqual(Object.keys(document.listeners), []);
    assert.equal(fetchCalls.length, 0);
    assert.equal(toast.calls.length, 0);
  });

  test("a reachable probe shows no toast and leaves the click alone", async () => {
    const { document, toast, exports, fetchCalls } = setup();
    exports.initEsvLinkGuard();
    assert.equal(document.listeners.click.capture, true);

    const event = makeClick(makeLink(`${ESV_ORIGIN}/John+3:16/`));
    document.listeners.click.listener(event);
    assert.equal(event.defaultPrevented, false);
    await flush();

    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, `${ESV_ORIGIN}/favicon.ico`);
    assert.equal(fetchCalls[0].options.method, "HEAD");
    assert.equal(fetchCalls[0].options.mode, "no-cors");
    assert.equal(fetchCalls[0].options.cache, "no-store");
    assert.ok(fetchCalls[0].options.signal instanceof AbortSignal);
    assert.equal(toast.calls.length, 0);
  });

  test("offline cancels the click and shows the unreachable toast", async () => {
    const { document, toast, exports, fetchCalls } = setup({ online: false });
    exports.initEsvLinkGuard();

    const event = makeClick(makeLink(`${ESV_ORIGIN}/John+3:16/`));
    document.listeners.click.listener(event);

    assert.equal(event.defaultPrevented, true);
    assert.equal(fetchCalls.length, 0);
    assert.equal(toast.calls.length, 1);
    assert.equal(
      toast.calls[0].message,
      "ESV.org could not be reached. Check your connection and try again.",
    );
    assert.equal(toast.calls[0].variant, "error");
    assert.equal(toast.calls[0].options.duration, 0);
  });

  test("a rejected probe toasts, keeps the click, and adds no second toast", async () => {
    console.warn = () => {};
    const { document, toast, exports } = setup({
      fetchImpl: async () => {
        throw new Error("unreachable");
      },
    });
    exports.initEsvLinkGuard();

    const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);
    const first = makeClick(link);
    document.listeners.click.listener(first);
    assert.equal(first.defaultPrevented, false);
    await flush();
    assert.equal(toast.calls.length, 1);

    const second = makeClick(link);
    document.listeners.click.listener(second);
    assert.equal(second.defaultPrevented, false);
    await flush();
    assert.equal(toast.calls.length, 1);
  });

  test("a click on a link outside esv.org is ignored", async () => {
    const { document, toast, exports, fetchCalls } = setup();
    exports.initEsvLinkGuard();

    const event = makeClick(makeLink("https://example.test/John+3:16/"));
    document.listeners.click.listener(event);
    await flush();

    assert.equal(event.defaultPrevented, false);
    assert.equal(fetchCalls.length, 0);
    assert.equal(toast.calls.length, 0);
  });
});
