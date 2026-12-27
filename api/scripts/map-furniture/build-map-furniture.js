#!/usr/bin/env node
// build-map-furniture.js — writes the furniture of every site map: the double
// frame, the latitude and longitude lines, the key (symbols, scale bars, north
// arrow and sources) and the title cartouche.
//
// The map art in frontend/assets/images/maps/<key>.svg is drawn by hand and
// never generated (D-128). This script rewrites only the block between the
// START and END markers at the end of each SVG, and, for a map with `print`
// in its config, the width and height on its <svg> tag, so it can run any
// number of times without touching the art. What the block holds comes from
// map-furniture-config.js; the look comes from furniture-symbols.js; the
// scale bars come from the bounds in api/lib/map-geo.js through
// furniture-scale.js. api/tests/guide-maps.test.js (row 8) fails when an SVG
// holds a block that this script would now write differently, and row 4 of
// the same test then asks for the ?v= bump that every changed SVG needs.
//
// Run:  npm run maps:furniture   (from api/)   or   node scripts/map-furniture/build-map-furniture.js

const fs = require("fs");
const path = require("path");
const { MAP_VIEWBOXES } = require("../../lib/map-geo");
const { MAP_FURNITURE } = require("./map-furniture-config");
const { scaleBars, printSize, formatRatio } = require("./furniture-scale");
const { PALETTE, KEY, n, text, textWidth, drawSymbol, drawNorthArrow } = require("./furniture-symbols");
const { drawGraticule } = require("./furniture-graticule");

const ROOT_DIR = path.resolve(__dirname, "..", "..", "..");
const MAPS_DIR = path.join(ROOT_DIR, "frontend", "assets", "images", "maps");

const START = "<!-- map-furniture:start · written by api/scripts/map-furniture/build-map-furniture.js from map-furniture-config.js; edit the config and re-run, not this block -->";
const END = "<!-- map-furniture:end -->";

/** Gap between the key and the edge of the viewBox; the frame's inner rule sits at 16. */
const EDGE = 24;
const CARTOUCHE = { width: 380, height: 50, bottom: 20 };

function frame({ width, height }) {
  return [
    `<rect x="12" y="12" width="${width - 24}" height="${height - 24}" fill="none" stroke="${PALETTE.ink}" stroke-width="2"/>`,
    `<rect x="16" y="16" width="${width - 32}" height="${height - 32}" fill="none" stroke="${PALETTE.ink}" stroke-width="0.8"/>`,
  ].join("\n");
}

/** Gap kept between the title cartouche and the key when the cartouche has to make room. */
const PANEL_GAP = 12;
const CARTOUCHE_PAD = 24;

function overlaps(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * Where the title cartouche goes: centred along the bottom at its standard
 * width, unless that would run into the key, as it does on a narrow map. Then
 * it shrinks to fit its lettering and, if it must, slides clear of the key.
 */
function cartoucheRect(config, { width, height }, keyRect) {
  const y = height - CARTOUCHE.bottom - CARTOUCHE.height;
  const standard = { x: (width - CARTOUCHE.width) / 2, y, width: CARTOUCHE.width, height: CARTOUCHE.height };
  if (!overlaps(standard, keyRect)) return standard;
  const fitted = Math.ceil(Math.max(textWidth(config.title, 16), textWidth(config.subtitle, 9)) + 2 * CARTOUCHE_PAD);
  const rect = { x: (width - fitted) / 2, y, width: fitted, height: CARTOUCHE.height };
  if (!overlaps(rect, keyRect)) return rect;
  const keyOnRight = keyRect.x + keyRect.width / 2 > width / 2;
  rect.x = keyOnRight ? keyRect.x - PANEL_GAP - fitted : keyRect.x + keyRect.width + PANEL_GAP;
  if (rect.x < EDGE || rect.x + fitted > width - EDGE) {
    throw new Error(`The title of ${config.title} does not fit beside its key. Move the key (key.corner) or narrow it (key.width) in map-furniture-config.js.`);
  }
  return rect;
}

function cartouche(config, box, keyRect) {
  const rect = cartoucheRect(config, box, keyRect);
  const centre = rect.x + rect.width / 2;
  const svg = [
    `<rect x="${n(rect.x)}" y="${n(rect.y)}" width="${rect.width}" height="${rect.height}" rx="4" fill="${PALETTE.panel}" stroke="${PALETTE.rule}" stroke-width="1"/>`,
    text(centre, rect.y + 22, config.title, { size: 16, bold: true, anchor: "middle" }),
    text(centre, rect.y + 40, config.subtitle, { size: 9, italic: true, fill: PALETTE.muted, anchor: "middle" }),
  ].join("\n");
  return { svg, rect };
}

function rowLines(row) {
  return Array.isArray(row.label) ? row.label : [row.label];
}

function rowHeight(row) {
  return KEY.rowHeight + (rowLines(row).length - 1) * KEY.lineHeight;
}

function splitColumns(rows, columns) {
  const perColumn = Math.ceil(rows.length / columns);
  const out = [];
  for (let i = 0; i < rows.length; i += perColumn) out.push(rows.slice(i, i + perColumn));
  return out;
}

/** Throw when a line will not fit, so an edit to the config fails at build time instead of spilling over the map. */
function assertFits(mapKey, line, size, available, where) {
  const needed = textWidth(line, size);
  if (needed > available) {
    throw new Error(
      `${mapKey}: "${line}" in the key ${where} needs about ${Math.ceil(needed)} units and has ${Math.floor(available)}. ` +
        `Widen key.width, add a column, or split the label into lines in map-furniture-config.js.`,
    );
  }
}

function keyRows(mapKey, keyConfig, left, top, innerWidth) {
  const columns = splitColumns(keyConfig.rows, keyConfig.columns ?? 1);
  const columnWidth = (innerWidth - KEY.columnGap * (columns.length - 1)) / columns.length;
  const textOffset = KEY.sampleWidth + KEY.sampleGap;
  const parts = [];
  let bottom = top;
  columns.forEach((column, index) => {
    const x = left + index * (columnWidth + KEY.columnGap);
    let y = top;
    for (const row of column) {
      const centre = y + KEY.rowHeight / 2;
      if (row.symbol.kind === "lettering") assertFits(mapKey, row.symbol.sample, row.symbol.size, KEY.sampleWidth + KEY.sampleGap / 2, "samples");
      parts.push(drawSymbol(row.symbol, x, centre));
      rowLines(row).forEach((line, lineIndex) => {
        assertFits(mapKey, line, KEY.rowSize, columnWidth - textOffset, "rows");
        parts.push(text(x + textOffset, centre + 3.3 + lineIndex * KEY.lineHeight, line, { size: KEY.rowSize, fill: PALETTE.inkSoft }));
      });
      y += rowHeight(row);
    }
    bottom = Math.max(bottom, y);
  });
  return { svg: parts.join("\n"), bottom };
}

/**
 * Scale bars. One bar when the map's scale is the same both ways; otherwise
 * one bar per direction (furniture-scale.js), each named on its left, so a
 * reader measures with the bar for the way they measure. A map with `print`
 * in its config states under the bars the ratio it prints at and how long
 * the bar is on paper, so a reader can check their printer kept the size.
 */
function scaleSection(mapKey, left, top, innerWidth, box, print) {
  const directionRoom = 24;
  const endLabelRoom = 36;
  const barLeft = left + directionRoom;
  const scale = scaleBars(mapKey, innerWidth - directionRoom - endLabelRoom, box);
  const end = `${scale.distance} ${scale.unit}`;
  assertFits(mapKey, end, KEY.noteSize, endLabelRoom - 4, "scale");
  assertFits(mapKey, scale.caption, KEY.noteSize, innerWidth, "scale");
  const parts = [text(left, top + 7, scale.caption, { size: KEY.noteSize, italic: true, fill: PALETTE.muted })];
  let y = top + 11;
  for (const bar of scale.bars) {
    if (bar.direction) parts.push(text(left, y + 5.5, bar.direction, { size: KEY.noteSize, fill: PALETTE.rule }));
    const segment = bar.width / scale.segments;
    for (let i = 0; i < scale.segments; i += 1) {
      const fill = i % 2 === 0 ? PALETTE.rule : PALETTE.paper;
      parts.push(`<rect x="${n(barLeft + i * segment)}" y="${n(y)}" width="${n(segment)}" height="4" fill="${fill}" stroke="${PALETTE.rule}" stroke-width="0.6"/>`);
    }
    parts.push(text(barLeft + bar.width + 4, y + 5.5, end, { size: KEY.noteSize, fill: PALETTE.rule }));
    y += 12;
  }
  if (print) {
    const metres = scale.unit === "m" ? scale.distance : scale.distance * 1000;
    const lines = [
      `On ${print.paper} at actual size: 1:${formatRatio(print.ratio)} · 1 mm = ${print.metresPerMm} m`,
      `The ${end} bar prints ${Math.round(metres / print.metresPerMm)} mm long.`,
    ];
    for (const line of lines) {
      assertFits(mapKey, line, KEY.noteSize, innerWidth, "scale");
      y += KEY.noteLineHeight;
      parts.push(text(left, y - 2, line, { size: KEY.noteSize, italic: true, fill: PALETTE.muted }));
    }
  }
  return { svg: parts.join("\n"), bottom: y };
}

function rule(left, y, width) {
  return `<line x1="${n(left)}" y1="${n(y)}" x2="${n(left + width)}" y2="${n(y)}" stroke="${PALETTE.rule}" stroke-width="0.5" stroke-opacity="0.5"/>`;
}

/** A key at least this wide sets its sources beside the scale instead of under it, so a wide, short key fits a strip of the map. */
const SIDE_BY_SIDE_WIDTH = 340;

function sourceLines(mapKey, lines, left, top, width) {
  let y = top;
  const parts = [];
  for (const line of lines) {
    assertFits(mapKey, line, KEY.noteSize, width, "sources");
    y += KEY.noteLineHeight;
    parts.push(text(left, y, line, { size: KEY.noteSize, italic: true, fill: PALETTE.muted }));
  }
  return { svg: parts.join("\n"), bottom: y };
}

/** Lay the key out at the origin, then place it in its corner once its height is known. */
function keyPanel(mapKey, keyConfig, box, print) {
  const { width, height } = box;
  const innerWidth = keyConfig.width - 2 * KEY.pad;
  const left = KEY.pad;
  let y = KEY.pad;
  const parts = [
    text(keyConfig.width / 2, y + 13, "KEY", { size: KEY.titleSize, bold: true, spacing: "0.15em", anchor: "middle" }),
    drawNorthArrow(left + innerWidth - 8, y - 2, 13),
  ];
  y += 22;
  parts.push(rule(left, y, innerWidth));
  const rows = keyRows(mapKey, keyConfig, left, y + 5, innerWidth);
  parts.push(rows.svg);
  y = rows.bottom + 4;
  parts.push(rule(left, y, innerWidth));
  if (keyConfig.width >= SIDE_BY_SIDE_WIDTH) {
    const half = (innerWidth - KEY.columnGap) / 2;
    const scale = scaleSection(mapKey, left, y + 5, half, box, print);
    const sources = sourceLines(mapKey, keyConfig.sources, left + half + KEY.columnGap, y + 3, half);
    parts.push(`<line x1="${n(left + half + KEY.columnGap / 2)}" y1="${n(y + 5)}" x2="${n(left + half + KEY.columnGap / 2)}" y2="${n(Math.max(scale.bottom, sources.bottom))}" stroke="${PALETTE.rule}" stroke-width="0.5" stroke-opacity="0.5"/>`);
    parts.push(scale.svg, sources.svg);
    y = Math.max(scale.bottom, sources.bottom + 3);
  } else {
    const scale = scaleSection(mapKey, left, y + 5, innerWidth, box, print);
    parts.push(scale.svg);
    y = scale.bottom + 5;
    parts.push(rule(left, y, innerWidth));
    const sources = sourceLines(mapKey, keyConfig.sources, left, y + 4, innerWidth);
    parts.push(sources.svg);
    y = sources.bottom;
  }
  const panelHeight = y + KEY.pad - 2;

  const [vertical, horizontal] = keyConfig.corner.split("-");
  const x = horizontal === "left" ? EDGE : width - EDGE - keyConfig.width;
  const top = vertical === "top" ? EDGE : height - EDGE - panelHeight;
  const svg = [
    `<g id="map-key" transform="translate(${n(x)} ${n(top)})">`,
    `<rect x="0" y="0" width="${keyConfig.width}" height="${n(panelHeight)}" rx="4" fill="${PALETTE.panel}" stroke="${PALETTE.rule}" stroke-width="1"/>`,
    ...parts,
    "</g>",
  ].join("\n");
  return { svg, rect: { x, y: top, width: keyConfig.width, height: panelHeight } };
}

/**
 * Lay out the furniture of one map.
 * @param {string} mapKey a key of MAP_FURNITURE and of MAP_VIEWBOXES
 * The rects it returns are in the furniture's own units: the viewBox divided by
 * the map's `scale`.
 * @returns {{block: string, key: {x: number, y: number, width: number, height: number}, cartouche: {x: number, y: number, width: number, height: number}}}
 */
function layoutFurniture(mapKey) {
  const config = MAP_FURNITURE[mapKey];
  const viewBox = MAP_VIEWBOXES[mapKey];
  if (!config || !viewBox) throw new Error(`Map "${mapKey}" needs an entry in MAP_FURNITURE and in MAP_VIEWBOXES.`);
  // A map drawn larger than the others lays its furniture out in a box `scale`
  // times smaller and enlarges the block, so its key, title and frame show at
  // the same size on the page as on every other map.
  const scale = config.scale ?? 1;
  const box = { width: viewBox.width / scale, height: viewBox.height / scale };
  const print = config.print ? printSize(mapKey, config.print) : null;
  const key = keyPanel(mapKey, config.key, box, print);
  const title = cartouche(config, box, key.rect);
  const group = scale === 1 ? `<g id="map-furniture">` : `<g id="map-furniture" transform="scale(${scale})">`;
  // The graticule comes first so the key and title panels cover it.
  const block = [START, group, drawGraticule(mapKey, config.graticule, box), frame(box), key.svg, title.svg, "</g>", END].join("\n");
  return { block, key: key.rect, cartouche: title.rect, print };
}

/**
 * Size the SVG in millimetres, so that opened on its own and printed at
 * actual size it keeps the ratio its key states. The viewBox stays as it is:
 * pins are stored as a share of it, and the site's <img> sets its own width
 * (setup/ARCHITECTURE/maps.md row 5), so only printing sees this size.
 * @param {string} svgText
 * @param {{width: number, height: number}} print in mm, from printSize()
 * @param {string} mapKey for the error message
 * @returns {string}
 */
function setPrintSize(svgText, print, mapKey) {
  const open = svgText.match(/<svg\b[^>]*>/);
  if (!open || !/\swidth="[^"]*"/.test(open[0]) || !/\sheight="[^"]*"/.test(open[0])) {
    throw new Error(`${mapKey}.svg needs width and height on its <svg> tag for the build to set its printed size.`);
  }
  const sized = open[0]
    .replace(/\swidth="[^"]*"/, ` width="${print.width.toFixed(1)}mm"`)
    .replace(/\sheight="[^"]*"/, ` height="${print.height.toFixed(1)}mm"`);
  return svgText.replace(open[0], sized);
}

/**
 * Put a furniture block into an SVG in place of the one between the markers.
 * @param {string} svgText
 * @param {string} block
 * @param {string} mapKey for the error message
 * @returns {string}
 */
function replaceFurniture(svgText, block, mapKey) {
  const start = svgText.indexOf(START);
  const end = svgText.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${mapKey}.svg has no furniture markers. Put "${START}" and "${END}" on their own lines just before </svg>.`);
  }
  return svgText.slice(0, start) + block + svgText.slice(end + END.length);
}

/**
 * The furniture block that an SVG holds now, or null if it has none.
 * @param {string} svgText
 * @returns {string|null}
 */
function currentFurniture(svgText) {
  const start = svgText.indexOf(START);
  const end = svgText.indexOf(END);
  return start === -1 || end === -1 ? null : svgText.slice(start, end + END.length);
}

function main() {
  for (const mapKey of Object.keys(MAP_FURNITURE)) {
    const file = path.join(MAPS_DIR, `${mapKey}.svg`);
    const before = fs.readFileSync(file, "utf8");
    const { block, print } = layoutFurniture(mapKey);
    const furnished = replaceFurniture(before, block, mapKey);
    const after = print ? setPrintSize(furnished, print, mapKey) : furnished;
    if (after === before) {
      console.log(`${mapKey}.svg: furniture already current`);
      continue;
    }
    fs.writeFileSync(file, after);
    console.log(`${mapKey}.svg: furniture rewritten. Bump its ?v= in a new migration (setup/ARCHITECTURE/maps.md row 4).`);
  }
}

module.exports = { START, END, MAPS_DIR, layoutFurniture, replaceFurniture, currentFurniture, setPrintSize };

if (require.main === module) main();
