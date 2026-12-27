// utils/web-vitals.js against a fake PerformanceObserver and document.

const { test, describe, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const MODULE = path.resolve(__dirname, "..", "utils", "web-vitals.js");

let observers;
let listeners;

beforeEach(() => {
  observers = {};
  listeners = new Set();
  globalThis.PerformanceObserver = class {
    static supportedEntryTypes = ["largest-contentful-paint", "layout-shift", "event"];
    constructor(callback) { this.callback = callback; }
    observe({ type }) { observers[type] = (entries) => this.callback({ getEntries: () => entries }); }
    takeRecords() { return []; }
    disconnect() {}
  };
  globalThis.document = {
    visibilityState: "visible",
    addEventListener: (_type, fn) => listeners.add(fn),
    removeEventListener: (_type, fn) => listeners.delete(fn),
  };
});

const hide = () => {
  globalThis.document.visibilityState = "hidden";
  for (const fn of [...listeners]) fn();
};

describe("watchWebVitals", () => {
  test("sends the values once, when the page is hidden", async () => {
    const { watchWebVitals } = await import(MODULE);
    const sent = [];
    watchWebVitals((vitals) => sent.push(vitals));

    observers["largest-contentful-paint"]([{ startTime: 800 }, { startTime: 1500.4 }]);
    observers["layout-shift"]([
      { startTime: 100, value: 0.1 },
      { startTime: 500, value: 0.05 },
      { startTime: 5000, value: 0.02 },
      { startTime: 5100, value: 0.9, hadRecentInput: true },
    ]);
    observers.event([{ interactionId: 0, duration: 900 }, { interactionId: 7, duration: 120 }]);
    hide();
    hide();

    assert.deepEqual(sent, [{ lcp_ms: 1500, cls: 0.15, inp_ms: 120 }]);
  });

  test("sends nothing for a page hidden before it painted", async () => {
    const { watchWebVitals } = await import(MODULE);
    watchWebVitals(() => assert.fail("sent"));
    hide();
  });

  test("sends nothing for a page that loaded hidden", async () => {
    const { watchWebVitals } = await import(MODULE);
    globalThis.document.visibilityState = "hidden";
    watchWebVitals(() => assert.fail("sent"));
    assert.equal(listeners.size, 0);
  });
});
