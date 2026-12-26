// "Agent access" of admin/assets/js/admin-agent-network.js, over a fake DOM.
import { test } from "node:test";
import assert from "node:assert/strict";

const node = () => ({
  children: [],
  textContent: "",
  listeners: {},
  appendChild(child) { this.children.push(child); },
  setAttribute() {},
  addEventListener(type, fn) { this.listeners[type] = fn; },
});
globalThis.document = { createElement: node, addEventListener() {} };

const texts = (el) => [el.textContent, ...el.children.flatMap(texts)];
const find = (el, label) =>
  el.textContent === label ? el : el.children.map((child) => find(child, label)).find(Boolean);

test("a refused address is shown and Allow sends it", async () => {
  const sent = [];
  const networks = [{ family: 4, allowed: null, tried: "203.0.113.7", tried_at: "2026-01-02T03:04:05Z" }];
  globalThis.Admin = { api: { get: async () => ({ networks }), put: async (...args) => (sent.push(args), { networks }) } };
  globalThis.confirm = () => true;
  const { initAgentNetwork } = await import("../assets/js/admin-agent-network.js");
  const container = node();
  await initAgentNetwork(container);
  assert.ok(texts(container).some((text) => text.startsWith("Refused: 203.0.113.7")));
  find(container, "Allow").listeners.click();
  assert.deepEqual(sent, [["/agent-network", { address: "203.0.113.7" }]]);
});
