#!/usr/bin/env node
// agent.js — the owner's agent does admin jobs on the site with this tool.
// middleware/agent-key.js decides which of its calls the server accepts;
// setup/SKILLS/!AgentTool/SKILL.md tells a session how to use it.
//
// Run:  node api/scripts/agent.js <command> ...   (no command prints the list)
// Env:  AGENT_KEY in .env. AGENT_BASE_URL points it at a test server.
// Exit: 0 done, 1 refused or failed, 2 usage error.

const dns = require("dns");
const fs = require("fs");
const path = require("path");
const { documentFromPlainText, isPlainDocument } = require("../lib/plain-text-document");
const { AI_USE_KEYS, AI_PART_KEYS } = require("../lib/ai-uses");
const { listBlocks, markBlock, markWords } = require("../lib/ai-marks");

const LIVE_URL = "https://thejesuswebsite.org/api";
const TIMEOUT_MS = 60000;
// The server locks the key to a network, and a home usually keeps one IPv4
// address, so IPv4 goes first and the same address shows each time.
dns.setDefaultResultOrder("ipv4first");
const ROOT_LIST_TYPES = ["sources", "pictures", "maps"];
const ROOT_RECORD_TYPES = ["identifiers", "pictures", "sources"];
const BODY_FIELDS = [
  "description", "essay_content", "response_content", "blog_content",
  "challenge_body", "challenge_summary",
];

const listPath = (type) => (ROOT_LIST_TYPES.includes(type) ? `/${type}` : `/${type}/admin`);
const recordPath = (type, id) => (ROOT_RECORD_TYPES.includes(type) ? `/${type}/${id}` : `/${type}/admin/${id}`);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/** The key goes only over https, or to this machine, so no network can read it. */
function baseUrl() {
  const url = new URL(process.env.AGENT_BASE_URL || LIVE_URL);
  if (url.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`${url.origin} is not https, so the key is not sent`);
  }
  return url.href.replace(/\/$/, "");
}

async function send(method, route, { json, bytes } = {}) {
  const base = baseUrl();
  const headers = { authorization: `Bearer ${process.env.AGENT_KEY}` };
  if (json !== undefined) headers["content-type"] = "application/json";
  if (bytes) headers["content-type"] = "application/octet-stream";
  const response = await fetch(base + route, {
    method,
    headers,
    body: bytes ?? (json === undefined ? undefined : JSON.stringify(json)),
    // A redirect could carry the request to another address.
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${route} answered ${response.status}: ${text.slice(0, 600)}`);
  return text ? JSON.parse(text) : null;
}

// PUT /evidence/:id refuses the save if another came after the record was read.
function withVersion(type, record, json) {
  if (type === "evidence") json.version_update = record.version_update;
}

async function replaceText(type, id, field, file) {
  if (!BODY_FIELDS.includes(field)) throw new Error(`${field} is not a text body. One of: ${BODY_FIELDS.join(", ")}`);
  const record = await send("GET", recordPath(type, id));
  if (!(field in record)) throw new Error(`${type} ${id} has no ${field}`);
  if (!isPlainDocument(record[field])) {
    throw new Error(`${field} holds formatting, notes or pictures that plain text would erase. Edit the JSON with "update".`);
  }
  const json = { [field]: documentFromPlainText(fs.readFileSync(file, "utf8")) };
  withVersion(type, record, json);
  return send("PUT", `/${type}/${id}`, { json });
}

// The command sets dry_run, so a file cannot turn a preview into a save.
const sendBatch = (type, file, dryRun) => send("POST", `/${type}/batch`, { json: { ...readJson(file), dry_run: dryRun } });

/** The evidence records that lack something a reader would see. */
async function findGaps() {
  const records = await send("GET", "/evidence/admin");
  if (!records.length) return [];
  // The server says which categories take a pin. This tool does not load the
  // Maps model, which opens the database.
  const { pinnable_categories: pinnable } = await send("GET", `/maps/places/${records[0].id}`);
  return records.flatMap((record) => {
    const missing = [
      !record.timeline_era && "era",
      pinnable.includes(record.gospel_category) && !record.has_pin && "pin",
      !record.source_count && "source",
      record.image && !record.image_alt && "alt text",
    ].filter(Boolean);
    return missing.length ? [{ id: record.id, title: record.title, missing }] : [];
  });
}

// The body that the ai-* commands mark, for each type whose page has an AI line.
const AI_BODIES = {
  evidence: "description",
  essays: "essay_content",
  responses: "response_content",
  "blog-posts": "blog_content",
};

async function readForMarks(type, id) {
  if (!Object.hasOwn(AI_BODIES, type)) {
    throw new Error(`${type} takes no AI mark. One of: ${Object.keys(AI_BODIES).join(", ")}, pictures`);
  }
  const record = await send("GET", recordPath(type, id));
  const stored = record[AI_BODIES[type]];
  return {
    record,
    body: typeof stored === "string" && stored ? JSON.parse(stored) : (stored || { version: 1, blocks: [] }),
    parts: record.ai_parts ? JSON.parse(record.ai_parts) : {},
  };
}

/** What a mark can point at, and what is marked now. */
async function listMarks(type, id) {
  if (type === "pictures") return { ai_uses: (await send("GET", recordPath(type, id))).ai_uses };
  const { record, body, parts } = await readForMarks(type, id);
  return { ai_uses: record.ai_uses, parts, blocks: listBlocks(body) };
}

const changeList = (uses, use, on) => (on ? [...new Set([...uses, use])] : uses.filter((key) => key !== use));

async function setMark(type, id, use, target, on) {
  if (!AI_USE_KEYS.includes(use)) throw new Error(`${use} is not an AI use. One of: ${AI_USE_KEYS.join(", ")}`);
  if (type === "pictures") {
    if (target !== "all") throw new Error('a picture is marked whole: give "all"');
    const picture = await send("GET", recordPath(type, id));
    const uses = changeList(picture.ai_uses ? picture.ai_uses.split(",") : [], use, on);
    return send("PUT", `/pictures/${id}`, { json: { ai_uses: uses.join(",") || null } });
  }
  const { record, body, parts } = await readForMarks(type, id);
  const [kind, ...rest] = target.split(":");
  const value = rest.join(":");
  const json = {};
  if (kind === "block") json[AI_BODIES[type]] = markBlock(body, Number(value), use, on);
  else if (kind === "words") json[AI_BODIES[type]] = markWords(body, value, use, on);
  else if (kind === "part" && AI_PART_KEYS.includes(value)) {
    const uses = changeList(parts[value] ?? [], use, on);
    if (uses.length) parts[value] = uses;
    else delete parts[value];
    json.ai_parts = Object.keys(parts).length ? JSON.stringify(parts) : null;
  } else {
    throw new Error(`${target} is not a target. Use block:<number>, words:<exact words> or part:${AI_PART_KEYS.join("|")}`);
  }
  withVersion(type, record, json);
  await send("PUT", `/${type}/${id}`, { json });
  return listMarks(type, id);
}

// The same seven fields that admin/evidence/edit-[id].html sends for a picture.
async function setPicture(evidenceId, pictureId) {
  const picture = await send("GET", `/pictures/${pictureId}`);
  return send("PUT", `/evidence/${evidenceId}`, {
    json: {
      image: picture.image_path,
      image_alt: picture.alt || null,
      image_caption: picture.caption || null,
      thumbnail_path: picture.thumb_path || null,
      image_width: picture.width ?? null,
      image_height: picture.height ?? null,
      image_display_path: picture.display_path ?? null,
    },
  });
}

// Each command's parameter names are its usage line. A test reads the routes
// from these calls (api/tests/guide-agent-tool.test.js).
const COMMANDS = {
  find: { params: ["words"], run: (words) => send("GET", `/content?search=${encodeURIComponent(words)}`) },
  list: { params: ["type"], run: (type) => send("GET", listPath(type)) },
  get: { params: ["type", "id"], run: (type, id) => send("GET", recordPath(type, id)) },
  create: { params: ["type", "json-file"], run: (type, file) => send("POST", `/${type}`, { json: readJson(file) }) },
  update: {
    params: ["type", "id", "json-file"],
    run: (type, id, file) => send("PUT", `/${type}/${id}`, { json: readJson(file) }),
  },
  text: { params: ["type", "id", "field", "text-file"], run: replaceText },
  // Both call POST /evidence/batch of routes/evidence.js with {changes: [...]}.
  preview: { params: ["json-file"], run: (file) => sendBatch("evidence", file, true) },
  batch: { params: ["json-file"], run: (file) => sendBatch("evidence", file, false) },
  // The same for POST /timeline-data/batch of routes/timeline-data.js.
  "td-preview": { params: ["json-file"], run: (file) => sendBatch("timeline-data", file, true) },
  "td-batch": { params: ["json-file"], run: (file) => sendBatch("timeline-data", file, false) },
  gaps: { params: [], run: findGaps },
  pin: {
    params: ["evidence-id", "json-file"],
    run: (id, file) => send("PUT", `/maps/places/${id}`, { json: readJson(file) }),
  },
  upload: {
    params: ["picture-file"],
    run: (file) => send("POST", `/uploads?name=${encodeURIComponent(path.basename(file))}`, { bytes: fs.readFileSync(file) }),
  },
  "set-picture": { params: ["evidence-id", "picture-id"], run: setPicture },
  "ai-list": { params: ["type", "id"], run: listMarks },
  "ai-mark": { params: ["type", "id", "use", "target"], run: (type, id, use, target) => setMark(type, id, use, target, true) },
  "ai-unmark": { params: ["type", "id", "use", "target"], run: (type, id, use, target) => setMark(type, id, use, target, false) },
  publish: { params: ["type", "id"], run: (type, id) => send("POST", `/publish/${type}/${id}`) },
  unpublish: { params: ["type", "id"], run: (type, id) => send("DELETE", `/publish/${type}/${id}`) },
};

const usage = () =>
  Object.entries(COMMANDS)
    .map(([name, { params }]) => ["  agent.js", name, ...params.map((param) => `<${param}>`)].join(" "))
    .join("\n");

/**
 * @param {string[]} argv - The command and its arguments.
 * @returns {Promise<number>} The exit code.
 */
async function main(argv) {
  const [name, ...args] = argv;
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  if (!command || args.length !== command.params.length) {
    console.error(`Usage:\n${usage()}`);
    return 2;
  }
  if (!process.env.AGENT_KEY) {
    console.error("AGENT_KEY is not set in .env.");
    return 1;
  }
  console.log(JSON.stringify(await command.run(...args), null, 2));
  return 0;
}

if (require.main === module) {
  const loadEnv = require("../config/load-env");
  loadEnv();
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (error) => {
      console.error(`agent failed: ${error.message}`);
      process.exitCode = 1;
    },
  );
}

module.exports = { main };
