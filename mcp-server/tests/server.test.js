// What server.js tells a real MCP client. The client checks each result against
// the declared outputSchema, so a call that resolves proves that the two agree.
// The upstream API is a local fake with invented records.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const RECORD = { id: 1, slug: "invented", title: "Invented" };
const CREDITED = { ...RECORD, slug: "credited", reuse: { page_url: "https://example.org/credited" } };
const REPLIES = {
  "/evidence/credited": CREDITED,
  "/search": [{ ...RECORD, result_type: "evidence", snippet: "Words." }],
  "/timeline": [RECORD],
  "/maps/galilee": { map_key: "galilee", map_name: "Galilee", pins: [] },
  "/collections": { items: [] },
  "/id-index/lookup": { matches: [] },
};
const CALLS = {
  searchEvidence: { query: "invented" },
  getTimelineEvents: {},
  getMapData: { mapKey: "galilee" },
  getCollections: {},
  lookupId: { id: "Q0" },
};

let api;
let client;

before(async () => {
  api = createServer((req, res) => {
    const path = req.url.split("?")[0];
    const body = REPLIES[path] ?? (path.endsWith("/invented") ? RECORD : null);
    res.writeHead(body ? 200 : 404, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body ?? { error: "Not found." }));
  });
  await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
  client = new Client({ name: "server-test", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../server.js", import.meta.url)), "--stdio"],
      env: { API_BASE_URL: `http://127.0.0.1:${api.address().port}` },
    }),
  );
});

after(async () => {
  await client.close();
  api.close();
});

describe("server", () => {
  it("lists every tool as read-only with an output schema", async () => {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 12);
    for (const tool of tools) {
      assert.equal(tool.annotations.readOnlyHint, true, tool.name);
      assert.equal(tool.outputSchema.type, "object", tool.name);
    }
  });

  it("answers every tool with structured content that fits its schema", async () => {
    // listTools first: the client validates only against schemas it has seen.
    const { tools } = await client.listTools();
    for (const { name } of tools) {
      const result = await client.callTool({ name, arguments: CALLS[name] ?? { slug: "invented" } });
      assert.ok(result.structuredContent, name);
      assert.equal(result.structuredContent.reuse.license, "CC BY-NC 4.0", name);
      assert.ok(result.content.some(({ text }) => text.includes('"reuse"')), `${name}: no terms in the text`);
    }
  });

  it("keeps the page address that the API gave a record", async () => {
    await client.listTools();
    const result = await client.callTool({ name: "getItemBySlug", arguments: { slug: "credited" } });
    assert.deepEqual(result.structuredContent.reuse, CREDITED.reuse);
    assert.equal(result.content.length, 1);
  });

  it("answers a missing record with an error and no structured content", async () => {
    await client.listTools();
    const result = await client.callTool({ name: "getItemBySlug", arguments: { slug: "gone" } });
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent, undefined);
  });
});
