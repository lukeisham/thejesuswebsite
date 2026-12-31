// The ID index: one plain HTML table of every published ID, for AI agents.
// Mounted at /id-index by api/server.js. No page links to it and it is not in
// the sitemap. frontend/llms.txt is how agents find it. It is drawn here on
// each request, so a save in the admin shows at once with no page rebuild.

const express = require("express");
const { getIdIndex, lookupId } = require("../models/id-index.model");
const { escapeHTML } = require("../lib/escape-html");
const ERRORS = require("../lib/error-codes");
const { sendError, sendValidationError } = require("../lib/error-handler");
const { validatePageParams } = require("../lib/request-params");

const router = express.Router();

// The same addresses as REGISTRIES in frontend/assets/js/utils/rich-text.js,
// which this CommonJS server cannot load. guide-identifier-index.test.js
// fails when the two differ.
const REGISTRIES = {
  pleiades_number: [/^\d+$/, (v) => `https://pleiades.stoa.org/places/${v}`],
  viaf_number: [/^\d+$/, (v) => `https://viaf.org/viaf/${v}`],
  orcid_id: [/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/, (v) => `https://orcid.org/${v}`],
  wikidata_id: [/^Q\d+$/, (v) => `https://www.wikidata.org/wiki/${v}`],
  trismegistos_number: [/^\d+$/, (v) => `https://www.trismegistos.org/text/${v}`],
  trismegistos_person_number: [/^\d+$/, (v) => `https://www.trismegistos.org/person/${v}`],
  isbn: [/^(?:[\d -]{9,}[\dXx])$/, (v) => `https://search.worldcat.org/isbn/${v.replace(/[ -]/g, "")}`],
  manuscript_ga_number: [
    /^(?:P[1-9]\d{0,2}|0[1-9]\d{0,3}|[1-9]\d{0,3}|L[1-9]\d{0,3})$/,
    (v) => {
      const group = v.startsWith("P") ? 1 : v.startsWith("L") ? 4 : v.startsWith("0") ? 2 : 3;
      return `https://ntvmr.uni-muenster.de/manuscript-workspace?docID=${group}${String(Number(v.replace(/^[PL]/, ""))).padStart(4, "0")}`;
    },
  ],
  edh_id: [/^HD\d{6}$/, (v) => `https://edh.ub.uni-heidelberg.de/edh/inschrift/${v}`],
  phi_number: [/^\d+$/, (v) => `https://inscriptions.packhum.org/text/${v}`],
  edr_id: [/^EDR\d{6}$/, (v) => `http://www.edr-edr.it/edr_programmi/res_complex_comune.php?do=book&id_nr=${v}`],
  edb_number: [/^\d+$/, (v) => `https://www.edb.uniba.it/epigraph/${v}`],
  hgv_number: [/^\d+[a-z]?$/, (v) => `https://papyri.info/hgv/${v}`],
  ddbdp_id: [/^[a-z0-9.]+;[a-z0-9]*;[A-Za-z0-9._-]+$/, (v) => `https://papyri.info/ddbdp/${v}`],
  rpc_number: [/^\d+\/\d+$/, (v) => `https://rpc.ashmus.ox.ac.uk/coins/${v}`],
  diktyon_id: [/^\d+$/, (v) => `https://pinakes.irht.cnrs.fr/notices/cote/${v}/`],
  doi: [
    /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?10\.\d{4,9}\/\S+$/i,
    (v) => `https://doi.org/${v.slice(v.indexOf("10.")).split("/").map(encodeURIComponent).join("/")}`,
  ],
};

/**
 * @param {string} kind
 * @param {string} value
 * @returns {string} "" when the kind has no registry or the value is not one of its numbers.
 */
function registryAddress(kind, value) {
  const [shape, address] = REGISTRIES[kind] ?? [];
  return shape?.test(value) ? address(value) : "";
}

const link = (href, text) => `<a href="${escapeHTML(href)}">${escapeHTML(text)}</a>`;

// Slugs are the last part of a record path, and may hold characters that need encoding.
const pageHref = (path) => encodeURI(path);

function tableRow({ kind, label, value, names, externalUrl, links }) {
  // A typed address is shown only when it is a web address, never a script URL.
  const typed = /^https?:\/\//i.test(externalUrl ?? "") ? externalUrl : "";
  const outside = [...new Set([registryAddress(kind, value), typed].filter(Boolean))];
  const records = links.map(
    ({ type, title, path }) => `<li>${escapeHTML(type)}: ${link(pageHref(path), title || path)} (${escapeHTML(path)})</li>`,
  );
  return `<tr><td>${escapeHTML(label)}</td><td>${escapeHTML(value)}</td><td>${escapeHTML(names.join("; "))}</td>`
    + `<td>${records.length ? `<ul>${records.join("")}</ul>` : "None"}</td>`
    + `<td>${outside.map((href) => link(href, href)).join("<br>")}</td></tr>`;
}

function document({ items, total, page, totalPages }) {
  const pager = [
    page > 1 ? link(`?page=${page - 1}`, "Previous page") : "",
    page < totalPages ? link(`?page=${page + 1}`, "Next page") : "",
  ].filter(Boolean).join(" | ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>ID index — The Jesus Website</title>
</head>
<body>
<main>
<h1>ID index</h1>
<p>Every published ID on thejesuswebsite.org and what the site links it to. Record paths are relative to https://thejesuswebsite.org.</p>
<p>${total} IDs. Page ${page} of ${totalPages}. ${pager}</p>
<table>
<thead><tr><th>Kind</th><th>ID</th><th>Name</th><th>Linked records</th><th>Outside address</th></tr></thead>
<tbody>
${items.map(tableRow).join("\n")}
</tbody>
</table>
</main>
</body>
</html>
`;
}

const SITE = "https://thejesuswebsite.org";
const MAX_ID_LENGTH = 200;

// JSON for one ID, read by mcp-server/tools/lookupId.js, whose outputSchema
// names these fields.
router.get("/lookup", (req, res) => {
  try {
    const id = typeof req.query.id === "string" ? req.query.id.trim() : "";
    if (!id || id.length > MAX_ID_LENGTH) return sendValidationError(res, "id", ERRORS.INVALID_URL_PARAM);
    const matches = lookupId(id).map(({ kind, label, value, names, externalUrl, links }) => ({
      label,
      value,
      names,
      registry_url: registryAddress(kind, value) || (/^https?:\/\//i.test(externalUrl ?? "") ? externalUrl : null),
      records: links.map(({ type, title, path }) => ({ type, title, url: `${SITE}${encodeURI(path)}` })),
    }));
    res.set("X-Robots-Tag", "noindex");
    res.json({ matches });
  } catch (error) {
    console.error("GET /id-index/lookup failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

router.get("/", (req, res) => {
  try {
    if (!validatePageParams(req, res)) return;
    res.set("X-Robots-Tag", "noindex");
    const index = getIdIndex(Number(req.query.page ?? 1));
    if (index.page > index.totalPages) return sendError(res, ERRORS.ID_INDEX_PAGE_NOT_FOUND);
    res.type("html").send(document(index));
  } catch (error) {
    console.error("GET /id-index failed:", error);
    sendError(res, ERRORS.SQL_QUERY_FAILURE);
  }
});

module.exports = router;
module.exports.registryAddress = registryAddress;
