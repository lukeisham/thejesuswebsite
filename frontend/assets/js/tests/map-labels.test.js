import test from "node:test";
import assert from "node:assert/strict";
import { filterLabels } from "../map-labels.js";

const records = [
  {
    popular_name: "Capernaum",
    pleiades_number: "678460",
    map_keys: "galilee,levant",
  },
  {
    popular_name: "Jerusalem",
    pleiades_number: "678420",
    map_keys: "judea,jerusalem",
  },
  {
    popular_name: "Bethsaida",
    pleiades_number: null,
    map_keys: "galilee",
  },
];

test("filterLabels imports and returns every record in All mode", () => {
  assert.deepEqual(filterLabels(records), records);
});

test("Map mode returns only records containing the selected map key", () => {
  assert.deepEqual(
    filterLabels(records, { mode: "map", mapKey: "galilee" }).map(
      (record) => record.popular_name,
    ),
    ["Capernaum", "Bethsaida"],
  );
});

test("Pleiades number mode matches a numeric prefix against trailing digits", () => {
  assert.deepEqual(
    filterLabels(records, { mode: "pleiades", pleiadesPrefix: "6784" }).map(
      (record) => record.popular_name,
    ),
    ["Capernaum", "Jerusalem"],
  );
});

test("No Pleiades number mode returns records without trailing digits", () => {
  assert.deepEqual(
    filterLabels(records, { mode: "no-pleiades" }).map(
      (record) => record.popular_name,
    ),
    ["Bethsaida"],
  );
});
