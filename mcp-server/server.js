// MCP Server entry point — instantiates the MCP server and registers every
// read-only tool declaratively: each tool module exports
// { name, description, inputSchema, outputSchema, handler }, and the registration loop below
// derives the tool list from that shape, so adding a tool never touches the
// loop itself. Serves via Streamable HTTP transport, with a stdio mode for
// local development — see the --stdio flag below. The API base URL is read from the API_BASE_URL environment variable.
// The default is Express itself, which has no /api prefix. Only nginx and
// dev-proxy.js add and strip /api, so a client that goes through them must
// set API_BASE_URL with the /api suffix.
//
// In HTTP mode the process listens on HOST (loopback) only. The public URL is
// nginx `location /mcp` (deploy/nginx.conf), which holds the rate limits, the
// body-size cap and the access log; scripts/pm2-apply.js (HEALTH_URLS) polls
// the same host and port. A listener on all interfaces would let a client skip
// every one of those. See setup/ARCHITECTURE/mcp-server.md.

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createServer } from "node:http";
import { withReuseTerms } from "./reuse-terms.js";

const API_BASE_URL = process.env.API_BASE_URL || "http://localhost:3000";
const PORT = parseInt(process.env.PORT || "3100", 10);
const HOST = "127.0.0.1";

// --- Tool registry -----------------------------------------------------------
// Import one module per tool (SR-1). Add new tools by inserting another entry
// and creating the matching file under tools/.

const toolModules = [
  await import("./tools/searchEvidence.js"),
  await import("./tools/getItemBySlug.js"),
  await import("./tools/getEssayBySlug.js"),
  await import("./tools/getBlogPostBySlug.js"),
  await import("./tools/getNewsArticleBySlug.js"),
  await import("./tools/getWitnessBySlug.js"),
  await import("./tools/getApologeticBySlug.js"),
  await import("./tools/getWorldEventBySlug.js"),
  await import("./tools/getTimelineEvents.js"),
  await import("./tools/getMapData.js"),
  await import("./tools/getCollections.js"),
  await import("./tools/lookupId.js"),
];

// Every tool here only reads. A tool that writes must export its own
// `annotations`, or clients are told that it is safe to call without asking.
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

// --- Shared fetch helper (JS-5: centralise raw fetch, async/await + try/catch)
// Every tool calls this instead of reaching for fetch directly, so we can
// inject a mock in tests and keep error handling in one place.

/**
 * Makes a GET request to the upstream API and returns parsed JSON.
 * Throws on network failure or non-2xx responses so callers get a clean
 * MCP error result rather than an unhandled rejection. The thrown Error
 * carries the HTTP status as `status`.
 *
 * @param {string} path - URL path with leading slash (e.g. "/search?q=term").
 * @returns {Promise<object>} Parsed JSON body.
 */
export async function apiRequest(path) {
  const url = `${API_BASE_URL}${path}`;
  // The signal limits the wait and the body read (API-9). Its TimeoutError has
  // no `status`, so no tool reads it as a 404. The CallTool handler below turns
  // it into the MCP error result.
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });

  if (!res.ok) {
    // API errors are JSON, either { error: "..." } or the sendError shape
    // { error: { code, message } } from api/lib/error-handler.js.
    let detail = "";
    try {
      const body = await res.json();
      const err = body.error;
      if (typeof err === "string") detail = err;
      else if (err && typeof err.message === "string") detail = `${err.code} ${err.message}`;
    } catch {
      // ignore — fall through with status-only message.
    }
    // tools/get*BySlug.js and getMapData.js branch on error.status to turn a
    // 404 into their not-found result; keep it a number.
    const error = new Error(
      `Upstream API returned ${res.status}${detail ? `: ${detail}` : ""}`,
    );
    error.status = res.status;
    throw error;
  }

  return res.json();
}

// --- Server setup ------------------------------------------------------------

/**
 * Builds an MCP server with every tool registered. HTTP mode calls this once
 * per request, because a stateless transport serves one request and the SDK
 * throws if it is reused (the next call would answer 500).
 *
 * @returns {Server} A server that is not yet connected to a transport.
 */
function createMcpServer() {
  const server = new Server(
    {
      name: "thejesuswebsite-mcp-server",
      version: "1.0.2",
    },
    {
      capabilities: { tools: {} },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toolModules.map(({ name, description, inputSchema, outputSchema, annotations = READ_ONLY }) => ({
      name,
      description,
      inputSchema,
      outputSchema,
      annotations,
    })),
  }));

  // CallTool: dispatch to the matching handler, passing validated args and the
  // shared apiRequest helper. Unknown tool names and upstream errors both produce
  // explicit MCP error responses (JS-2: never fail silently).
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = toolModules.find((t) => t.name === request.params.name);

    if (!tool) {
      return {
        content: [
          {
            type: "text",
            text: `Unknown tool: "${request.params.name}".`,
          },
        ],
        isError: true,
      };
    }

    try {
      return withReuseTerms(await tool.handler(request.params.arguments ?? {}, apiRequest));
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Tool "${request.params.name}" failed: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}

// --- Transport ---------------------------------------------------------------

// stdio mode: run with --stdio for local development / IDE integration.
// Streamable HTTP mode (default): listen on PORT for any MCP client to connect
// via URL — no local install required.

if (process.argv.includes("--stdio")) {
  const transport = new StdioServerTransport();
  await createMcpServer().connect(transport);
} else {
  /**
   * Answers one MCP request with its own server and transport, and closes both
   * when the response ends.
   *
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @param {object} [body] - Parsed JSON-RPC payload (POST only).
   * @returns {Promise<void>}
   */
  async function handleMcpRequest(req, res, body) {
    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  }

  const httpServer = createServer(async (req, res) => {
    // Health check — lightweight, no MCP negotiation needed.
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }

    try {
      if (req.method === "POST") {
        // Read the request body for the JSON-RPC payload.
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(chunk);
        }
        // The transport needs the parsed JSON object. A raw string is rejected
        // with a JSON-RPC parse error, so every tool call would fail.
        let body;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString());
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              error: { code: -32700, message: "Parse error: body is not valid JSON" },
              id: null,
            }),
          );
          return;
        }
        await handleMcpRequest(req, res, body);
      } else if (req.method === "GET" || req.method === "DELETE") {
        // GET: SSE stream or session lookup. DELETE: session teardown.
        await handleMcpRequest(req, res);
      } else {
        res.writeHead(405, { "Content-Type": "text/plain" });
        res.end("Method Not Allowed");
      }
    } catch (error) {
      console.error("MCP request failed:", error);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("Internal Server Error");
      }
    }
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`MCP server listening on http://${HOST}:${PORT}`);
  });
}
