import test from "node:test";
import assert from "node:assert/strict";
import { filterPlaces } from "../places.js";

const records = [
  {
    resource_title: "Capernaum",
    pleiades_number: "678460",
    map_keys: "galilee,levant",
  },
  {
    resource_title: "Jerusalem",
    pleiades_number: "678420",
    map_keys: "judea,jerusalem",
  },
  {
    resource_title: "Bethsaida",
    pleiades_number: null,
    map_keys: "galilee",
  },
];

test("filterPlaces imports and returns every record in All mode", () => {
  assert.deepEqual(filterPlaces(records), records);
});

test("Map mode returns only records containing the selected map key", () => {
  assert.deepEqual(
    filterPlaces(records, { mode: "map", mapKey: "galilee" }).map(
      (record) => record.resource_title,
    ),
    ["Capernaum", "Bethsaida"],
  );
});

test("Pleiades number mode matches a numeric prefix against trailing digits", () => {
  assert.deepEqual(
    filterPlaces(records, { mode: "pleiades", pleiadesPrefix: "6784" }).map(
      (record) => record.resource_title,
    ),
    ["Capernaum", "Jerusalem"],
  );
});

test("No Pleiades number mode returns records without trailing digits", () => {
  assert.deepEqual(
    filterPlaces(records, { mode: "no-pleiades" }).map(
      (record) => record.resource_title,
    ),
    ["Bethsaida"],
  );
});
