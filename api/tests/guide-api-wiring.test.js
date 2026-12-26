// Guide test for setup/ARCHITECTURE/api-wiring.md ("Cross-module behaviour", rows 1 to 4).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const { execFileSync } = require("child_process");
const path = require("path");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/api-wiring.md";
const SERVER = "api/server.js";
const PM2 = "scripts/pm2-apply.js";
const ECOSYSTEM = "ecosystem.config.js";
const NGINX = "deploy/nginx.conf";

const routeFiles = () =>
  execFileSync("git", ["ls-files", "api/routes/*.js"], { cwd: REPO, encoding: "utf8" }).split("\n").filter(Boolean);

function uploadsFirst(server) {
  const uploads = server.indexOf('app.use("/uploads", require("./routes/uploads"))');
  const parser = server.indexOf("app.use(express.json(");
  return uploads !== -1 && parser !== -1 && uploads < parser;
}

/** Row 2: route files that the server does not mount, or that the guide does not list. */
// Files in routes/ that are not mounted, each with its reason.
const UNMOUNTED = {
  "api/routes/record-router.js": "builds the router that the three record route files mount",
};

const unwired = (files, server, guide) =>
  files.filter((f) => !Object.hasOwn(UNMOUNTED, f)).filter((f) => !server.includes(`require("./routes/${path.basename(f, ".js")}")`) || !guide.includes(`\`${f}\``));

function healthHolds(server, pm2, nginx, ecosystem) {
  const port = server.match(/const PORT = process\.env\.PORT \|\| (\d+);/)?.[1];
  return (
    port !== undefined &&
    server.includes('app.get("/health"') &&
    pm2.includes(`"thejesuswebsite-api": "http://127.0.0.1:${port}/health"`) &&
    new RegExp(`location /api/ \\{[\\s\\S]*?proxy_pass http://127\\.0\\.0\\.1:${port}/;`).test(nginx) &&
    ecosystem.includes("/api/server.js")
  );
}

const devLoginGuarded = (server) =>
  /if \(process\.env\.ADMIN_DEV_BYPASS === "1"\) \{\s*if \(process\.env\.NODE_ENV === "production"\) \{[\s\S]*?process\.exit\(1\);\s*\}\s*app\.use\("\/auth", require\("\.\/routes\/dev-bypass"\)\);/.test(server) &&
  server.split('require("./routes/dev-bypass")').length === 2;

describe(`${GUIDE} cross-module behaviour`, () => {
  test("row 1: uploads mount before the global body parser", () => {
    assert.ok(uploadsFirst(read(SERVER)), `${SERVER} must mount /uploads before express.json. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: each unmounted exception still exists", () => {
    assert.deepEqual(Object.keys(UNMOUNTED).filter((file) => !routeFiles().includes(file)), []);
  });

  test("row 2: each route file is mounted and listed", () => {
    assert.ok(routeFiles().length > 0, "No route file found.");
    assert.deepEqual(unwired(routeFiles(), read(SERVER), read(GUIDE)), [], `Mount each route in ${SERVER} and list it in ${GUIDE}, row 2.`);
  });

  test("row 3: the health check, the proxy and the process list agree with the server", () => {
    assert.ok(healthHolds(read(SERVER), read(PM2), read(NGINX), read(ECOSYSTEM)), `${SERVER}, ${PM2}, ${NGINX} and ${ECOSYSTEM} disagree. Rule: ${GUIDE}, row 3.`);
  });

  test("row 4: the dev login needs the flag and stops in production", () => {
    assert.ok(devLoginGuarded(read(SERVER)), `${SERVER} must guard the dev-bypass mount. Rule: ${GUIDE}, row 4.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a parser mounted first is rejected", () => {
    assert.ok(!uploadsFirst(`app.use(express.json());\n${read(SERVER)}`));
  });

  test("row 2: an unmounted route is reported", () => {
    assert.deepEqual(unwired(["api/routes/new-thing.js"], read(SERVER), read(GUIDE)), ["api/routes/new-thing.js"]);
  });

  test("row 3: another port in the health check is rejected", () => {
    const pm2 = read(PM2).replace("127.0.0.1:3000/health", "127.0.0.1:3001/health");
    assert.ok(!healthHolds(read(SERVER), pm2, read(NGINX), read(ECOSYSTEM)));
  });

  test("row 4: a mount with no production exit is rejected", () => {
    assert.ok(!devLoginGuarded(read(SERVER).replace("process.exit(1);", "")));
  });
});

// ── Manuscripts ──────────────────────────────────────────────────
const fsMs = require("fs");
const pathMs = require("path");
const readMs = (rel) => {
  const full = pathMs.resolve(__dirname, "..", "..", rel);
  return fsMs.existsSync(full) ? fsMs.readFileSync(full, "utf8") : "";
};
const lineMs = (text, needle) => {
  const at = text.indexOf(needle);
  return at === -1 ? "not found" : text.slice(0, at).split("\n").length;
};
const msgMs = (rule, file, text, needle) =>
  `${file}:${lineMs(text, needle)} lacks "${needle}". Rule: ${GUIDE}, ${rule}.`;

const manuscriptsMounted = (server) =>
  /app\.use\("\/manuscripts",\s*publicReadLimit,\s*require\("\.\/routes\/manuscripts"\)\)/.test(server);

describe(`${GUIDE} row 5: manuscripts mount`, () => {
  test("api/server.js mounts /manuscripts behind publicReadLimit and the guide lists it", () => {
    const server = readMs(SERVER);
    assert.ok(manuscriptsMounted(server), msgMs("row 5", SERVER, server, "/manuscripts"));
    assert.deepEqual(unwired(["api/routes/manuscripts.js"], server, read(GUIDE)), [], `Rule: ${GUIDE}, rows 2 and 5.`);
  });
  test("an unmounted or unrate-limited manuscripts router is rejected", () => {
    const server = readMs(SERVER);
    assert.ok(!manuscriptsMounted(server.replace('"/manuscripts", publicReadLimit,', '"/manuscripts",')));
    assert.ok(!manuscriptsMounted(server.replaceAll("manuscripts", "manual-list")));
  });
});

// ── Pictures guide rows ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/api-wiring.md";
  const FILES_PIC = {"server": "api/server.js", "modules": "setup/ARCHITECTURE/modules.json", "guide": "setup/ARCHITECTURE/api-wiring.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.server.indexOf('app.use("/uploads"') > -1 &&
    t.server.indexOf('app.use("/uploads"') < t.server.indexOf("app.use(express.json") &&
    t.server.indexOf('app.use("/pictures"') > -1 &&
    t.server.indexOf('app.use("/pictures"') < t.server.indexOf("app.use(express.json") &&
    JSON.parse(t.modules).modules.find((m) => m.name === "Pictures").files.includes("api/routes/pictures.js") &&
    t.guide.includes("both owned by Pictures"));
  describe(`${GUIDE_PIC} rows 1 and 6: both picture routers before the JSON parser, owned by Pictures`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, rows 1 and 6: both picture routers before the JSON parser, owned by Pictures.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, rows 1 and 6: both picture routers before the JSON parser, owned by Pictures.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["server", "app.use(\"/pictures\"", "app.use(\"/media\""]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, rows 1 and 6: both picture routers before the JSON parser, owned by Pictures.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, rows 1 and 6: both picture routers before the JSON parser, owned by Pictures.`);
      }
    });
  });
}
