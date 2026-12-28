// The commands of scripts/agent.js against the real routes on a test server.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("fs");
const os = require("os");
const path = require("path");
const sharp = require("sharp");
const { removeStoredImage } = require("../lib/image-intake");
const { createTestDb } = require("./helpers/db");

const db = createTestDb();
const configPath = require.resolve("../config");
require.cache[configPath] = { id: configPath, filename: configPath, loaded: true, exports: db };

const { main } = require("../scripts/agent");
const { recordTried, allowTried } = require("../models/agent-network.model");
recordTried(4, "127.0.0.1");
allowTried("127.0.0.1");
const { createTestServer, closeTestServer } = require("./helpers/test-server");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "agent-test-"));
const file = (name, content) => {
  fs.writeFileSync(path.join(folder, name), content);
  return path.join(folder, name);
};
let server;
// The upload route writes under public/uploads and takes no other folder, so
// each stored path is kept here and removed at the end.
const uploaded = [];

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/content", require("../routes/content"));
  app.use("/uploads", require("../routes/uploads"));
  app.use("/pictures", require("../routes/pictures"));
  app.use("/evidence", require("../routes/evidence"));
  app.use("/publish", require("../routes/publish"));
  app.use("/maps", require("../routes/maps"));
  const started = await createTestServer(app);
  server = started.server;
  process.env.AGENT_KEY = "invented-test-key-0123456789abcdef";
  process.env.AGENT_BASE_URL = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  delete process.env.AGENT_KEY;
  delete process.env.AGENT_BASE_URL;
  fs.rmSync(folder, { recursive: true, force: true });
  removeStoredImage(uploaded);
  await closeTestServer(server);
});

/** Run one command and return what it printed, parsed. */
async function run(t, ...argv) {
  const log = t.mock.method(console, "log", () => {});
  assert.equal(await main(argv), 0);
  const output = JSON.parse(log.mock.calls.at(-1).arguments[0]);
  log.mock.restore();
  return output;
}

const stored = (id) => db.prepare("SELECT description_plain, published_draft FROM evidence WHERE id = ?").get(id);

test("create, text, publish and unpublish change the record", async (t) => {
  const { id } = await run(t, "create", "evidence", file("new.json", '{"title":"Invented","slug":"invented"}'));
  await run(t, "text", "evidence", String(id), "description", file("a.txt", "Invented words."));
  assert.equal(stored(id).description_plain, "Invented words.");
  await run(t, "publish", "evidence", String(id));
  assert.equal(stored(id).published_draft, 1);
  await run(t, "unpublish", "evidence", String(id));
  assert.equal(stored(id).published_draft, 0);
});

test("text refuses to erase formatting", async (t) => {
  const bold = { version: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "Bold", marks: [{ type: "bold" }] }] }] };
  const record = { title: "Rich", slug: "rich", description: bold };
  const { id } = await run(t, "create", "evidence", file("rich.json", JSON.stringify(record)));
  await assert.rejects(main(["text", "evidence", String(id), "description", file("b.txt", "Plain.")]), /would erase/);
  assert.equal(stored(id).description_plain, "Bold");
});

test("a wrong command shows the usage and sends nothing", async (t) => {
  t.mock.method(console, "error", () => {});
  assert.equal(await main(["delete", "evidence", "1"]), 2);
});

test("the key is not sent without https", async (t) => {
  const local = process.env.AGENT_BASE_URL;
  t.after(() => { process.env.AGENT_BASE_URL = local; });
  const sent = t.mock.method(globalThis, "fetch");
  process.env.AGENT_BASE_URL = "http://example.invalid";
  await assert.rejects(main(["list", "evidence"]), /not https/);
  assert.equal(sent.mock.callCount(), 0);
});

test("preview writes nothing, even if the file says so, and batch saves", async (t) => {
  const { id } = await run(t, "create", "evidence", file("many.json", '{"title":"Many","slug":"many"}'));
  const changes = file("changes.json", JSON.stringify({ dry_run: false, changes: [{ id, set: { timeline_era: "Life" } }] }));
  const era = () => db.prepare("SELECT timeline_era FROM evidence WHERE id = ?").get(id).timeline_era;

  assert.deepEqual((await run(t, "preview", changes)).records[0].changes.timeline_era, { from: null, to: "Life" });
  assert.equal(era(), null);
  assert.deepEqual((await run(t, "batch", changes)).saved, [id]);
  assert.equal(era(), "Life");
});

test("gaps lists what a record lacks, and pin fills the pin", async (t) => {
  const record = { title: "Gap place", slug: "gap-place", gospel_category: "places", timeline_era: "Life" };
  const { id } = await run(t, "create", "evidence", file("place.json", JSON.stringify(record)));
  const missing = async () => (await run(t, "gaps")).find((gap) => gap.id === id).missing;

  assert.deepEqual(await missing(), ["pin", "source"]);
  await run(t, "pin", String(id), file("pin.json", '{"lat":32.8811,"lng":35.5751,"map_keys":["galilee"]}'));
  assert.deepEqual(await missing(), ["source"]);
});

test("ai-mark marks words and a part, and refuses words that are not there", async (t) => {
  const { id } = await run(t, "create", "evidence", file("ai.json", '{"title":"Marked","slug":"marked"}'));
  await run(t, "text", "evidence", String(id), "description", file("ai.txt", "Some invented words."));
  const marked = await run(t, "ai-mark", "evidence", String(id), "generation", "words:invented");
  assert.deepEqual(marked.blocks[0].uses, ["generation"]);
  const part = await run(t, "ai-mark", "evidence", String(id), "search", "part:sources");
  assert.deepEqual(part.parts, { sources: ["search"] });
  await assert.rejects(main(["ai-mark", "evidence", String(id), "search", "words:absent"]), /occurs 0 times/);
});

test("find, list, get and update reach a draft", async (t) => {
  const { id } = await run(t, "create", "evidence", file("read.json", '{"title":"Findable","slug":"findable"}'));
  const holds = (result) => JSON.stringify(result).includes("Findable");

  assert.ok(holds(await run(t, "find", "Findable")));
  assert.ok(holds(await run(t, "list", "evidence")));
  assert.equal((await run(t, "get", "evidence", String(id))).title, "Findable");
  await run(t, "update", "evidence", String(id), file("update.json", '{"title":"Renamed"}'));
  assert.equal((await run(t, "get", "evidence", String(id))).title, "Renamed");
});

test("upload stores a picture and set-picture puts it on a record", async (t) => {
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#123456" } }).png().toBuffer();
  const picture = await run(t, "upload", file("invented.png", png));
  uploaded.push(picture.image_path, picture.thumb_path, picture.display_path);
  const { id } = await run(t, "create", "evidence", file("shown.json", '{"title":"Shown","slug":"shown"}'));

  await run(t, "set-picture", String(id), String(picture.id));
  assert.equal((await run(t, "get", "evidence", String(id))).image, picture.image_path);
});
