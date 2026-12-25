// Smoke tests for assets/js/utils/esv-verse-tooltip.js. The real module runs in
// a small VM over a fake DOM and a fake fetch (TEST-8), so no network is
// touched. The real getEsvPassage() reads the fake response. The unreachable
// toast is the real guard helper.
//
// Run with: node --test frontend/tests/esv-verse-tooltip.test.js

const { test, describe, before, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { pathToFileURL } = require("node:url");

const TOOLTIP = path.resolve(__dirname, "../assets/js/utils/esv-verse-tooltip.js");
const GUARD = path.resolve(__dirname, "../assets/js/utils/esv-link-guard.js");
const tooltipSource = fs.readFileSync(TOOLTIP, "utf8");
const guardSource = fs.readFileSync(GUARD, "utf8");

let ESV_ORIGIN;
let getEsvPassage;
before(async () => {
  ({ ESV_ORIGIN } = await import(
    pathToFileURL(path.resolve(__dirname, "../assets/js/utils/verse-links.js")).href
  ));
  ({ getEsvPassage } = await import(
    pathToFileURL(path.resolve(__dirname, "../assets/js/api.js")).href
  ));
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

function stripImports(text) {
  return text.replace(/^import .*$/gm, "").replace(/^export\s+/gm, "");
}

function makeElement(tag = "div") {
  const attrs = {};
  const listeners = {};
  const children = [];
  const el = {
    tagName: tag,
    id: "",
    className: "",
    hidden: true,
    textContent: "",
    style: {},
    children,
    listeners,
    addEventListener(type, listener) {
      listeners[type] = listener;
    },
    setAttribute(name, value) {
      attrs[name] = String(value);
    },
    getAttribute(name) {
      return attrs[name] ?? null;
    },
    removeAttribute(name) {
      delete attrs[name];
    },
    appendChild(child) {
      children.push(child);
      child.parentNode = el;
      return child;
    },
    contains(node) {
      return children.some((child) => child === node || child.contains?.(node));
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    },
    _attrs: attrs,
  };
  return el;
}

function makeDocument() {
  const listeners = {};
  const messages = [];
  const body = makeElement("body");
  return {
    baseURI: "https://example.test/page",
    body,
    listeners,
    messages,
    addEventListener(type, listener) {
      listeners[type] = listener;
    },
    querySelectorAll(selector) {
      return selector === ".toast__message" ? messages : [];
    },
    createElement: makeElement,
  };
}

function makeTimers() {
  let nextId = 0;
  const pending = new Map();
  return {
    setTimeout(fn, ms) {
      const id = ++nextId;
      pending.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    tick(ms) {
      for (const [id, timer] of [...pending]) {
        if (timer.ms <= ms) {
          pending.delete(id);
          timer.fn();
        }
      }
    },
  };
}

function makeLink(href) {
  const attrs = { href };
  const link = {
    href,
    closest(selector) {
      return selector === "a[href]" ? link : null;
    },
    getAttribute(name) {
      return attrs[name] ?? null;
    },
    setAttribute(name, value) {
      attrs[name] = String(value);
    },
    removeAttribute(name) {
      delete attrs[name];
    },
    contains() {
      return false;
    },
    getBoundingClientRect() {
      return { left: 10, top: 0, bottom: 20, width: 40, height: 20 };
    },
    _attrs: attrs,
  };
  return link;
}

function loadShowUnreachable(document, showToast, timers) {
  const sandbox = {
    document,
    showToast,
    ESV_ORIGIN,
    probeEsvOrigin: async () => true,
    URL,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    console: { warn() {} },
    navigator: { onLine: true },
  };
  vm.runInNewContext(
    `${stripImports(guardSource)}\nthis.exports = { showEsvUnreachable };`,
    sandbox,
  );
  return sandbox.exports.showEsvUnreachable;
}

function loadTooltip(sandbox) {
  vm.runInNewContext(
    `${stripImports(tooltipSource)}\nthis.exports = { initEsvVerseTooltip };`,
    sandbox,
  );
  return sandbox.exports.initEsvVerseTooltip;
}

function setup({
  online = true,
  fetchFails = false,
  viewport = { innerWidth: 0, innerHeight: 0 },
  tipHeight = 0,
} = {}) {
  const document = makeDocument();
  document.createElement = (tag) => {
    const element = makeElement(tag);
    element.getBoundingClientRect = () => ({ width: 0, height: tipHeight });
    return element;
  };
  const timers = makeTimers();
  const toastCalls = [];
  const showToast = (message, variant, options) => {
    toastCalls.push({ message, variant, options });
    document.messages.push({ textContent: message });
  };
  const showEsvUnreachable = loadShowUnreachable(document, showToast, timers);
  const calls = [];
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url), "https://example.test");
    calls.push(parsed.searchParams.get("q"));
    if (fetchFails) {
      return { status: 502, ok: false, json: async () => ({ error: "Upstream failed" }) };
    }
    return {
      status: 200,
      ok: true,
      json: async () => ({
        reference: "John 3:16",
        text: "In the beginning...",
      }),
    };
  };
  const sandbox = {
    document,
    getEsvPassage,
    ESV_ORIGIN,
    showEsvUnreachable,
    URL,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    window: viewport,
    navigator: { onLine: online },
    console: { warn() {} },
  };
  const initEsvVerseTooltip = loadTooltip(sandbox);
  initEsvVerseTooltip();
  return {
    document,
    listeners: document.listeners,
    timers,
    toastCalls,
    calls,
  };
}

const tooltipOf = (document) =>
  document.body.children.find((child) => child.id === "verse-tooltip") ?? null;

describe("esv-verse-tooltip", () => {
  test("a hover shows the passage text with (ESV)", async () => {
    const { listeners, timers, calls, document } = setup();
    const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);

    listeners.pointerover({ target: link, pointerType: "mouse" });
    timers.tick(300);
    await flush();

    const tooltip = tooltipOf(document);
    assert.ok(tooltip);
    assert.equal(tooltip.hidden, false);
    assert.equal(tooltip.textContent, "In the beginning... (ESV)");
    assert.equal(tooltip.getAttribute("role"), "tooltip");
    assert.equal(link.getAttribute("aria-describedby"), "verse-tooltip");
    assert.deepEqual(calls, ["John 3:16"]);
  });

  test("a second hover makes no second call", async () => {
    const { listeners, timers, calls, document } = setup();
    const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);

    listeners.pointerover({ target: link, pointerType: "mouse" });
    timers.tick(300);
    await flush();
    assert.equal(calls.length, 1);

    listeners.pointerout({ target: link, relatedTarget: null });
    listeners.pointerover({ target: link, pointerType: "mouse" });
    timers.tick(300);
    await flush();

    assert.equal(calls.length, 1);
    assert.equal(tooltipOf(document).hidden, false);
  });

  test("a touch tap does not show the tooltip", async () => {
    const { listeners, timers, calls, document } = setup();
    const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);

    listeners.pointerdown({ pointerType: "touch" });
    listeners.pointerover({ target: link, pointerType: "touch" });
    listeners.focusin({ target: link });
    timers.tick(300);
    await flush();

    assert.equal(calls.length, 0);
    assert.equal(tooltipOf(document), null);
  });

  test("a fetch error shows no tooltip and one toast", async () => {
    const { listeners, toastCalls, document } = setup({ fetchFails: true });
    const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);

    listeners.focusin({ target: link });
    await flush();

    assert.equal(tooltipOf(document), null);
    assert.equal(toastCalls.length, 1);
    assert.equal(
      toastCalls[0].message,
      "ESV.org could not be reached. Check your connection and try again.",
    );
    assert.equal(toastCalls[0].variant, "error");
    assert.equal(toastCalls[0].options.duration, 0);
  });

  test("the tooltip sits above the link, or below it when there is no room", async () => {
    const topFor = async (linkTop) => {
      const { listeners, timers, document } = setup({
        viewport: { innerWidth: 800, innerHeight: 600 },
        tipHeight: 100,
      });
      const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);
      link.getBoundingClientRect = () => ({ left: 10, top: linkTop, bottom: linkTop + 20 });

      listeners.pointerover({ target: link, pointerType: "mouse" });
      timers.tick(300);
      await flush();
      return tooltipOf(document).style.top;
    };

    assert.equal(await topFor(300), "192px");
    assert.equal(await topFor(40), "68px");
  });

  test("Escape hides the tooltip and its link description", async () => {
    const { listeners, timers, document } = setup();
    const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);

    listeners.pointerover({ target: link, pointerType: "mouse" });
    timers.tick(300);
    await flush();
    const tooltip = tooltipOf(document);
    assert.equal(tooltip.hidden, false);

    listeners.keydown({ key: "Escape" });

    assert.equal(tooltip.hidden, true);
    assert.equal(link.getAttribute("aria-describedby"), null);
  });

  const shownByHover = async (options) => {
    const page = setup(options);
    const link = makeLink(`${ESV_ORIGIN}/John+3:16/`);
    page.listeners.pointerover({ target: link, pointerType: "mouse" });
    page.timers.tick(300);
    await flush();
    return { ...page, link, tooltip: tooltipOf(page.document) };
  };

  test("a click closes the tooltip, but a drag does not", async () => {
    const { listeners, tooltip } = await shownByHover();

    listeners.pointerdown({ pointerType: "mouse", clientX: 10, clientY: 10 });
    tooltip.listeners.click({ clientX: 90, clientY: 10 });
    assert.equal(tooltip.hidden, false);

    listeners.pointerdown({ pointerType: "mouse", clientX: 90, clientY: 10 });
    tooltip.listeners.click({ clientX: 91, clientY: 10 });
    assert.equal(tooltip.hidden, true);
  });

  test("the pointer goes from link to tooltip to page, and the tooltip hides", async () => {
    const { listeners, timers, link, tooltip } = await shownByHover();

    listeners.pointerout({ target: link, relatedTarget: tooltip });
    tooltip.listeners.pointerenter();
    timers.tick(300);
    assert.equal(tooltip.hidden, false);

    tooltip.listeners.pointerleave();
    timers.tick(300);
    assert.equal(tooltip.hidden, true);
  });

  test("a clicked link does not hold the tooltip open", async () => {
    const { listeners, timers, link, tooltip } = await shownByHover();

    listeners.pointerdown({ pointerType: "mouse" });
    listeners.focusin({ target: link });
    listeners.pointerout({ target: link, relatedTarget: null });
    timers.tick(300);

    assert.equal(tooltip.hidden, true);
  });
});
