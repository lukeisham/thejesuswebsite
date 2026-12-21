// The drawing vocabulary of the map furniture: the shared palette, the
// lettering of the frame, key and title, and one drawer per kind of key
// symbol. build-map-furniture.js calls these for every map, so all five maps
// share one look; a key row in map-furniture-config.js names a kind here and
// copies the style of the art it explains, so the sample matches the map.

const FONT = "Georgia, 'Times New Roman', serif";

/** Colours of the furniture itself (frame, panel, key text), from the parchment palette of the art. */
const PALETTE = {
  ink: "#5C4E3D",
  inkSoft: "#6E5F51",
  rule: "#8B7D6B",
  muted: "#9A8A75",
  panel: "rgba(248,245,240,0.92)",
  paper: "#F8F5F0",
  land: "#F1EDE4",
  arrowSouth: "#B8A68E",
};

/** Sizes of the key panel, in viewBox units. */
const KEY = {
  pad: 9,
  titleSize: 10,
  rowSize: 9.5,
  rowHeight: 14,
  lineHeight: 11,
  sampleWidth: 26,
  sampleHeight: 10,
  sampleGap: 8,
  columnGap: 14,
  noteSize: 7.5,
  noteLineHeight: 9.5,
};

/**
 * Escape text for an SVG text node or attribute.
 * @param {string} text
 * @returns {string}
 */
function esc(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Round to 0.1 so the written SVG stays short and stable between runs. */
function n(value) {
  return Number(value.toFixed(1)).toString();
}

/**
 * Approximate advance width of a line of Georgia text, used to check that
 * key text fits its panel. Georgia's capitals and figures are wide, its
 * lower case about half an em.
 * @param {string} text
 * @param {number} size font size in viewBox units
 * @param {number} [letterSpacingEm]
 * @returns {number}
 */
function textWidth(text, size, letterSpacingEm = 0) {
  let em = 0;
  for (const ch of text) {
    if (/[A-Z]/.test(ch)) em += 0.7;
    else if (/[0-9]/.test(ch)) em += 0.58;
    else if (/[mw]/.test(ch)) em += 0.8;
    else if (/[ijlft.,;:'’!|() ]/.test(ch)) em += 0.3;
    else em += 0.52;
  }
  return (em + letterSpacingEm * text.length) * size;
}

/**
 * One line of furniture text.
 * @param {number} x
 * @param {number} y baseline
 * @param {string} content
 * @param {{size: number, fill?: string, anchor?: string, italic?: boolean, bold?: boolean, spacing?: string, halo?: string}} style
 *   `halo` outlines the letters in that colour so text stays legible where it crosses the art.
 * @returns {string}
 */
function text(x, y, content, style) {
  const attrs = [
    `x="${n(x)}"`,
    `y="${n(y)}"`,
    style.anchor ? `text-anchor="${style.anchor}"` : "",
    `font-family="${FONT}"`,
    `font-size="${style.size}"`,
    style.italic ? `font-style="italic"` : "",
    style.bold ? `font-weight="bold"` : "",
    style.spacing ? `letter-spacing="${style.spacing}"` : "",
    `fill="${style.fill ?? PALETTE.ink}"`,
    style.halo ? `paint-order="stroke" stroke="${style.halo}" stroke-width="2.4" stroke-linejoin="round" stroke-opacity="0.9"` : "",
  ].filter(Boolean);
  return `<text ${attrs.join(" ")}>${esc(content)}</text>`;
}

function strokeAttrs(s) {
  return [
    `stroke="${s.stroke}"`,
    `stroke-width="${s.width ?? 1}"`,
    s.dash ? `stroke-dasharray="${s.dash}"` : "",
    s.cap ? `stroke-linecap="${s.cap}"` : "",
    s.opacity !== undefined ? `stroke-opacity="${s.opacity}"` : "",
  ].filter(Boolean).join(" ");
}

function fillAttrs(s) {
  return [`fill="${s.fill}"`, s.fillOpacity !== undefined ? `fill-opacity="${s.fillOpacity}"` : ""].filter(Boolean).join(" ");
}

/**
 * Draw one key sample in a box of KEY.sampleWidth by KEY.sampleHeight whose
 * left edge is x and whose vertical centre is cy.
 *
 * Kinds: `line` (a stroke, optionally under a wide band), `area` (a swatch,
 * optionally on a base fill), `hill` (a dashed ellipse), `point` (circles,
 * centre last), `glyph` (a named mark the art draws by hand) and `lettering`
 * (a sample word in the art's own type style).
 * @param {object} symbol the `symbol` of a key row in map-furniture-config.js
 * @param {number} x
 * @param {number} cy
 * @returns {string}
 */
function drawSymbol(symbol, x, cy) {
  const w = KEY.sampleWidth;
  const h = KEY.sampleHeight;
  const mid = x + w / 2;
  switch (symbol.kind) {
    case "line": {
      const band = symbol.band
        ? `<line x1="${n(x + 2)}" y1="${n(cy)}" x2="${n(x + w - 2)}" y2="${n(cy)}" stroke="${symbol.band.stroke}" stroke-width="${symbol.band.width}" stroke-linecap="round"/>`
        : "";
      return `${band}<line x1="${n(x)}" y1="${n(cy)}" x2="${n(x + w)}" y2="${n(cy)}" fill="none" ${strokeAttrs(symbol)}/>`;
    }
    case "area": {
      const box = `x="${n(x)}" y="${n(cy - h / 2)}" width="${w}" height="${h}"`;
      const base = symbol.base ? `<rect ${box} fill="${symbol.base}"/>` : "";
      const edge = symbol.stroke ? ` ${strokeAttrs(symbol)}` : "";
      return `${base}<rect ${box} ${fillAttrs(symbol)}${edge}/>`;
    }
    case "hill":
      return `<ellipse cx="${n(mid)}" cy="${n(cy)}" rx="${n(w / 2 - 1)}" ry="${n(h / 2)}" ${fillAttrs(symbol)} ${strokeAttrs(symbol)}/>`;
    case "point":
      return symbol.circles
        .map((c) => {
          const edge = c.stroke ? ` ${strokeAttrs(c)}` : "";
          return `<circle cx="${n(mid)}" cy="${n(cy)}" r="${c.r}" ${fillAttrs(c)}${edge}/>`;
        })
        .join("");
    case "glyph":
      return drawGlyph(symbol, mid, cy);
    case "lettering":
      return text(mid, cy + symbol.size * 0.35, symbol.sample, {
        size: symbol.size,
        fill: symbol.fill,
        anchor: "middle",
        italic: symbol.italic,
        bold: symbol.bold,
        spacing: symbol.spacing,
      });
    default:
      throw new Error(`Unknown key symbol kind "${symbol.kind}".`);
  }
}

/** The hand-drawn marks that no plain shape covers, copied from the art. */
function drawGlyph(symbol, cx, cy) {
  const stroke = symbol.stroke ?? PALETTE.rule;
  switch (symbol.name) {
    case "cross":
      return `<g fill="none" stroke="${stroke}" stroke-width="${symbol.width ?? 1.2}" stroke-linecap="round"><line x1="${n(cx - 4)}" y1="${n(cy)}" x2="${n(cx + 4)}" y2="${n(cy)}"/><line x1="${n(cx)}" y1="${n(cy - 4)}" x2="${n(cx)}" y2="${n(cy + 4)}"/></g>`;
    case "circled-cross":
      return `${drawGlyph({ ...symbol, name: "cross", width: 1.5 }, cx, cy)}<circle cx="${n(cx)}" cy="${n(cy)}" r="5" fill="none" stroke="${stroke}" stroke-width="0.8"/>`;
    case "marsh":
      return `<path d="M${n(cx - 6)},${n(cy + 3)}h10M${n(cx - 4)},${n(cy)}v3M${n(cx - 1)},${n(cy - 1)}v4M${n(cx + 2)},${n(cy)}v3" fill="none" stroke="${stroke}" stroke-width="${symbol.width ?? 0.7}"/>`;
    case "escarpment":
      return `<path d="M${n(cx - 10)},${n(cy - 3)} l5,1 M${n(cx - 4)},${n(cy - 1)} l5,1 M${n(cx + 2)},${n(cy + 1)} l5,1" fill="none" stroke="${stroke}" stroke-width="${symbol.width ?? 0.7}"/>`;
    case "tower":
      return `<line x1="${n(cx - 12)}" y1="${n(cy)}" x2="${n(cx + 12)}" y2="${n(cy)}" stroke="${stroke}" stroke-width="2.2"/><rect x="${n(cx - 3)}" y="${n(cy - 3)}" width="6" height="6" fill="${PALETTE.land}" stroke="${stroke}" stroke-width="1"/>`;
    case "square":
      return `<rect x="${n(cx - symbol.size / 2)}" y="${n(cy - symbol.size / 2)}" width="${symbol.size}" height="${symbol.size}" ${fillAttrs(symbol)} stroke="${stroke}" stroke-width="${symbol.width ?? 0.6}"${symbol.dash ? ` stroke-dasharray="${symbol.dash}"` : ""}/>`;
    case "arrow":
      return `<g fill="none" stroke="${stroke}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><line x1="${n(cx - 10)}" y1="${n(cy)}" x2="${n(cx + 9)}" y2="${n(cy)}"/><polyline points="${n(cx + 4)},${n(cy - 4)} ${n(cx + 10)},${n(cy)} ${n(cx + 4)},${n(cy + 4)}"/></g>`;
    default:
      throw new Error(`Unknown key glyph "${symbol.name}".`);
  }
}

/**
 * The north arrow: true north is straight up on every map, because the maps
 * are drawn equirectangular with meridians vertical (api/lib/map-geo.js).
 * @param {number} cx
 * @param {number} top y of the top of the "N"
 * @param {number} length length of the needle
 * @returns {string}
 */
function drawNorthArrow(cx, top, length) {
  const tip = top + 10;
  const centre = tip + length / 2;
  const tail = tip + length;
  return [
    text(cx, top + 8, "N", { size: 8.5, bold: true, fill: PALETTE.rule, anchor: "middle" }),
    `<polygon points="${n(cx)},${n(tip)} ${n(cx - 5)},${n(centre)} ${n(cx + 5)},${n(centre)}" fill="${PALETTE.rule}"/>`,
    `<polygon points="${n(cx)},${n(tail)} ${n(cx - 5)},${n(centre)} ${n(cx + 5)},${n(centre)}" fill="${PALETTE.arrowSouth}"/>`,
  ].join("");
}

module.exports = { FONT, PALETTE, KEY, esc, n, text, textWidth, drawSymbol, drawNorthArrow };
