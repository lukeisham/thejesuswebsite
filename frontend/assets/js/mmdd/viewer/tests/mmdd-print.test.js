// Smoke test of mmdd-print.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mountPrintSnapshot } from "../mmdd-print.js";

test("print holds the box at its screen size, then lets it go", () => {
  const listeners = {};
  const vars = {};
  const box = {
    clientWidth: 1360,
    clientHeight: 700,
    style: {
      setProperty: (name, value) => (vars[name] = value),
      removeProperty: (name) => delete vars[name],
    },
  };
  const frozen = [];
  mountPrintSnapshot({
    box,
    stage: { freeze: (value) => frozen.push(value) },
    win: { addEventListener: (type, listener) => (listeners[type] = listener) },
  });

  listeners.beforeprint();
  assert.deepEqual([box.style.width, box.style.height, vars["--mmdd-print-scale"]], ["1360px", "700px", "0.5"]);
  listeners.afterprint();
  assert.deepEqual([box.style.width, box.style.height, vars["--mmdd-print-scale"]], ["", "", undefined]);
  assert.deepEqual(frozen, [true, false]);
});
