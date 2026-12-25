import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadWholeListOnPrint } from "../assets/js/utils/print-whole-list.js";

// Hand-built stand-in for the one document method the helper uses (TEST-8).
function fakeDocument() {
  const listeners = {};
  return {
    addEventListener(type, listener) {
      (listeners[type] ??= []).push(listener);
    },
    // Mirrors footer.js: the event's detail.waitUntil collects each promise.
    sendPrintPrepare() {
      const pending = [];
      const event = { detail: { waitUntil: (promise) => pending.push(promise) } };
      (listeners["print:prepare"] ?? []).forEach((listener) => listener(event));
      return pending;
    },
  };
}

describe("loadWholeListOnPrint", () => {
  let doc;

  beforeEach(() => {
    doc = fakeDocument();
    globalThis.document = doc;
  });

  afterEach(() => {
    delete globalThis.document;
  });

  test("answers print:prepare with a promise that loads every remaining page", async () => {
    let loaded = 0;
    loadWholeListOnPrint({
      hasMore: () => loaded < 3,
      loadPage: async () => {
        loaded++;
        return true;
      },
    });

    const [promise] = doc.sendPrintPrepare();
    await promise;

    assert.equal(loaded, 3);
  });

  test("rejects and stops at the first failed page, so nothing partial prints", async () => {
    let requests = 0;
    loadWholeListOnPrint({
      hasMore: () => true,
      loadPage: async () => {
        requests++;
        return requests < 2;
      },
    });

    const [promise] = doc.sendPrintPrepare();

    await assert.rejects(promise, /failed to load for printing/);
    assert.equal(requests, 2);
  });

  test("resolves without requesting a page when none remain", async () => {
    let requests = 0;
    loadWholeListOnPrint({
      hasMore: () => false,
      loadPage: async () => {
        requests++;
        return true;
      },
    });

    const [promise] = doc.sendPrintPrepare();
    await promise;

    assert.equal(requests, 0);
  });
});
