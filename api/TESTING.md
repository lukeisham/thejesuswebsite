# API Test Suite — Developer Guide

Keep new API tests reliable and isolated, so that a failure means the code is wrong and not that the test is flaky.

## 1. Running the tests

```bash
cd api && npm test
```

All tests use Node's built-in `node:test` + `node:assert/strict` with an
in-memory SQLite database. No external test runner or database server is
required.

## 2. Server lifecycle

A test that sends HTTP requests to an Express app uses the shared
`createTestServer` / `closeTestServer` helpers in
`api/tests/helpers/test-server.js`:

```js
const { createTestServer, closeTestServer } = require("./helpers/test-server");

// Start the Express app on an ephemeral port:
const { server, port } = await createTestServer(app);

// Make requests to 127.0.0.1 on `port`...

// Release the port when done:
await closeTestServer(server);
```

`closeTestServer` is safe to call on a closed or null server.

### 2.1 Mistakes the helpers prevent

| Mistake | Effect |
| :-- | :-- |
| `server.address()` read before the listener is ready | The port is `null` |
| `server.close()` not awaited | The next test starts while the server is still open |
| `listen()` with no host | On macOS, another process on `127.0.0.1` can answer the requests |

### 2.2 One server for each request

```js
async function request(app, { method, path, body, headers }) {
  const { server, port } = await createTestServer(app);
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port, ... }, (res) => {
      // read response...
      res.on("end", () => {
        closeTestServer(server).then(() => resolve(result));
      });
    });
    req.on("error", (err) => {
      closeTestServer(server).then(() => reject(err));
    });
    // ...
  });
}
```

### 2.3 One server for a test file

```js
let server, port;

before(async () => {
  const created = await createTestServer(app);
  server = created.server;
  port = created.port;
});

after(async () => {
  await closeTestServer(server);
});
```

## 3. Session isolation

Sessions are rows in the database, so a session in one test file's in-memory
database cannot reach another file. It can reach a later test in the same
file. Where a test must start with no session, call `clearAuthSessions()`:

```js
const { clearAuthSessions } = require("./helpers/test-setup");
beforeEach(() => clearAuthSessions());
```

## 4. In-memory database

`createTestDb()` in `api/tests/helpers/db.js` creates a `:memory:` database
from `database/schema.sql`, with no content records. Put it in the Node module
cache before you load the code under test, so that `require("../config")`
returns the test database and not the real one.

```js
const { createTestDb } = require("./helpers/db");
const testDb = createTestDb();

const configPath = require.resolve(path.resolve(__dirname, "..", "config"));
Module._cache[configPath] = { ... testDb ... };
```

## 5. Adding a new test file

1. Place it at `api/tests/<name>.test.js`. The test of a shared helper goes
   beside it, at `api/tests/helpers/<name>.test.js`. `npm test` runs the
   `*.test.js` files in those two folders only.
2. If your tests need an HTTP server, use the helpers in section 2.
3. If a test must start with no session, see section 3.
4. If your tests need a database, see section 4.
5. Use `node:test` and `node:assert/strict`, with no other test dependencies.
