// What the furniture of each site map says: its title, where its key sits,
// the rows of the key and the sources. build-map-furniture.js reads this and
// writes the block at the end of frontend/assets/images/maps/<key>.svg.
//
// Each key row explains one symbol of that map's art, and its `symbol` copies
// the style the art draws with (colour, width, dash), so the sample looks like
// the thing on the map. When the art gains, loses or restyles a symbol,
// change the row here in the same commit and re-run the build.
//
// key.corner is top-left, top-right, bottom-left or bottom-right, chosen
// where the key covers the least of the map; key.width and key.columns size
// it. A label may be an array of lines. The build fails if a line does not
// fit. graticule.minutes is the spacing of the latitude and longitude lines
// (furniture-graticule.js), chosen so that every map gets several of each.
// scale, set only on a map whose viewBox is larger than the others', enlarges
// that map's furniture by the same factor, so its key and title show at the
// size they do on every other map; its key symbols are then drawn at the art's
// widths divided by scale.
// print, set only on a map meant to be printed to scale, gives the paper and
// the ratio it prints at (furniture-scale.js printSize): the build sizes the
// SVG in millimetres to match and the key states the ratio under its bar.
// The keys of MAP_FURNITURE match MAP_VIEWBOXES in api/lib/map-geo.js.

const SUBTITLE = "in the time of Jesus · c. AD 30";

/** Styles that several maps' art shares (see docs/maps/README.md, section 3). */
const ROAD = { kind: "line", stroke: "#A89680", width: 1.5, dash: "6,4" };
const DISTRICT_BOUNDARY = { kind: "line", stroke: "#C4B5A3", width: 0.8, dash: "2,4", cap: "round" };
const RIVER = { kind: "line", stroke: "#9FB0B6", width: 1.2, cap: "round" };
const LAKE = { kind: "area", fill: "#C9D4D8", stroke: "#9FB0B6", width: 1 };
const HILL = { kind: "hill", fill: "rgba(196,181,163,0.12)", stroke: "#C4B5A3", width: 0.8, dash: "3,2" };
const LAND = "#F1EDE4";

// Judea and Galilee are drawn at twice the size with `scale: 2`. Their art sets
// lines and dots 1.5 times the shared widths, so on the page they show at 3/4
// of the shared width, and these key samples copy that (art width / scale).
const HALF_ROAD = { kind: "line", stroke: "#A89680", width: 1.125, dash: "4.5,3" };
const HALF_BOUNDARY = { kind: "line", stroke: "#C4B5A3", width: 0.6, dash: "1.5,3", cap: "round" };
const HALF_RIVER = { kind: "line", stroke: "#9FB0B6", width: 0.9, cap: "round" };
const SEASONAL_STREAM = { kind: "line", stroke: "#9FB0B6", width: 0.55, dash: "2,1.5", cap: "round" };
const HALF_LAKE = { kind: "area", fill: "#C9D4D8", stroke: "#9FB0B6", width: 0.75 };
// The height layers of the Judea and Galilee art (SRTM), as drawn there.
const HEIGHT_ROWS = [
  { symbol: { kind: "area", base: LAND, fill: "rgba(156,132,102,0.16)" }, label: "Darker with each 200 m up" },
  { symbol: { kind: "line", stroke: "#CBBBA4", width: 0.4 }, label: "Height line, every 100 m" },
  { symbol: { kind: "line", stroke: "#B39C7E", width: 0.7 }, label: "Every 500 m" },
  { symbol: { kind: "area", base: LAND, fill: "rgba(159,176,182,0.16)", stroke: "#9FB0B6", width: 0.45, dash: "2,1.5" }, label: "Below sea level" },
  { symbol: { kind: "point", circles: [{ r: 1, fill: "#8B7A6D" }] }, label: "Spot height (m)" },
];
const DATA_SOURCES = ["AWMC, SRTM, Pleiades, OpenBible.info.", "Credits: About page."];

/** @type {Object<string, {title: string, subtitle: string, graticule: {minutes: number}, scale?: number, key: {corner: string, width: number, columns?: number, rows: Array<{symbol: object, label: string|string[]}>, sources: string[]}}>} */
const MAP_FURNITURE = {
  "roman-empire": {
    title: "Roman Empire",
    subtitle: SUBTITLE,
    graticule: { minutes: 300 },
    key: {
      corner: "bottom-left",
      width: 386,
      columns: 3,
      rows: [
        { symbol: { kind: "area", base: LAND, fill: "#8C6BA8", fillOpacity: 0.3, stroke: "#7A5A96", width: 0.6 }, label: "Roman province" },
        { symbol: { kind: "area", fill: "url(#client-hatch)", stroke: "#7A5A96", width: 0.8, dash: "3,2" }, label: "Client kingdom" },
        { symbol: { kind: "glyph", name: "square", size: 6.4, fill: "#62407D", stroke: "#F3EFE6", width: 0.8 }, label: "Roman colony" },
        { symbol: { kind: "area", base: LAND, fill: "#6E8B4E", fillOpacity: 0.26 }, label: "Germanic peoples" },
        { symbol: { kind: "area", base: LAND, fill: "#B5603A", fillOpacity: 0.26 }, label: "Parthian Empire" },
        { symbol: { kind: "area", fill: "url(#parthian-vassal-hatch)", stroke: "#B5603A", width: 0.8, dash: "3,2" }, label: "Parthian vassal" },
        { symbol: { kind: "line", stroke: "#8B7D6B", width: 1.6, dash: "8,3,1.5,3" }, label: "Frontier" },
        { symbol: { kind: "line", stroke: "#B8A68E", width: 1, dash: "2,3", cap: "round" }, label: "Province line" },
        { symbol: ROAD, label: "Roman road" },
        { symbol: RIVER, label: "River" },
        { symbol: LAKE, label: "Lake" },
        { symbol: HILL, label: "Mountains" },
        { symbol: { kind: "point", circles: [{ r: 2, fill: "#8B7D6B" }] }, label: "City" },
        { symbol: { kind: "point", circles: [{ r: 3.6, fill: "#F8F5F0", stroke: "#5C4E3D", width: 1.2 }, { r: 1.5, fill: "#5C4E3D" }] }, label: "Rome, capital" },
        { symbol: { kind: "lettering", sample: "Nilus", size: 10, fill: "#557687", italic: true }, label: "Latin name" },
      ],
      sources: [
        "After W. R. Shepherd (1911). Borders approx.",
        "Natural Earth, SRTM, Pleiades, OpenBible.info,",
        "Cliopatria (Seshat). Credits: About page.",
      ],
    },
  },

  levant: {
    title: "The Levant",
    subtitle: SUBTITLE,
    graticule: { minutes: 60 },
    scale: 2,
    key: {
      corner: "bottom-right",
      width: 176,
      rows: [
        { symbol: { kind: "area", base: LAND, fill: "#8C6BA8", fillOpacity: 0.14 }, label: "Ruled directly by Rome" },
        { symbol: { kind: "area", fill: "url(#realm-swatch)" }, label: ["Client king or tetrarch,", "each in its own colour"] },
        { symbol: { kind: "line", stroke: "#7A5A96", width: 1.8, cap: "round" }, label: "Judaea, a province AD 6" },
        { symbol: { kind: "line", stroke: "#7A5A96", width: 1.1, cap: "round" }, label: "Edge of a realm" },
        { symbol: { kind: "line", stroke: "#B5603A", width: 1.7, dash: "9,3,2,3", cap: "round", band: { stroke: "#F8F5F0", width: 4 } }, label: "Herod's kingdom to 4 BC" },
        { symbol: DISTRICT_BOUNDARY, label: "District boundary" },
        { symbol: { kind: "line", stroke: "#7E6248", width: 1.7, cap: "round" }, label: "Main route" },
        { symbol: { kind: "line", stroke: "#9C8670", width: 0.9, cap: "round" }, label: "Other route" },
        { symbol: { kind: "line", stroke: "#9FB0B6", width: 0.95, cap: "round" }, label: "River" },
        { symbol: { kind: "line", stroke: "#9FB0B6", width: 0.55, dash: "2,1.5", cap: "round" }, label: "Seasonal stream" },
        { symbol: LAKE, label: "Lake" },
        { symbol: HILL, label: "Mountain or range" },
        { symbol: { kind: "point", circles: [{ r: 3.2, fill: "#F8F5F0", stroke: "#5C4E3D", width: 1 }, { r: 1.4, fill: "#5C4E3D" }] }, label: "Chief city" },
        { symbol: { kind: "point", circles: [{ r: 2.2, fill: "#7A6B5D" }] }, label: "Town" },
        { symbol: { kind: "point", circles: [{ r: 1.7, fill: "#7A6B5D" }] }, label: "Smaller town or site" },
        { symbol: { kind: "point", circles: [{ r: 0.8, fill: "#8A7B6B" }] }, label: "Village or minor site" },
      ],
      sources: ["After C. F. Kent (1912) and Josephus.", "Borders approx. AWMC, SRTM, Pleiades,", "OpenBible.info. Credits: About page."],
    },
  },

  judea: {
    title: "Judea",
    subtitle: SUBTITLE,
    graticule: { minutes: 15 },
    scale: 2,
    key: {
      corner: "top-left",
      width: 190,
      rows: [
        { symbol: { kind: "point", circles: [{ r: 3.4, fill: "#F8F5F0", stroke: "#5C4E3D", width: 0.9 }, { r: 1.35, fill: "#5C4E3D" }] }, label: "Jerusalem" },
        { symbol: { kind: "point", circles: [{ r: 2.4, fill: "#F8F5F0", stroke: "#5C4E3D", width: 0.75 }] }, label: "City" },
        { symbol: { kind: "point", circles: [{ r: 1.95, fill: "#F8F5F0", stroke: "#5C4E3D", width: 0.75 }] }, label: "Town" },
        { symbol: { kind: "point", circles: [{ r: 1.5, fill: "#F8F5F0", stroke: "#5C4E3D", width: 0.6 }] }, label: "Village" },
        { symbol: HALF_ROAD, label: "Road" },
        { symbol: HALF_BOUNDARY, label: "District boundary (approx.)" },
        { symbol: HALF_RIVER, label: "River" },
        { symbol: SEASONAL_STREAM, label: "Seasonal stream" },
        { symbol: HALF_LAKE, label: "Dead Sea" },
        ...HEIGHT_ROWS,
        { symbol: { kind: "lettering", sample: "Name?", size: 7.1, fill: "#6E5F51", italic: true }, label: "Site uncertain" },
      ],
      sources: [
        "After G. A. Smith & J. G. Bartholomew (1915)",
        "and the Loeb Josephus map (1927).",
        ...DATA_SOURCES,
      ],
    },
  },

  galilee: {
    title: "Galilee",
    subtitle: SUBTITLE,
    graticule: { minutes: 15 },
    scale: 2,
    key: {
      corner: "bottom-right",
      width: 194,
      rows: [
        { symbol: { kind: "point", circles: [{ r: 2.7, fill: "#F8F5F0", stroke: "#5C4E3D", width: 0.75 }, { r: 1, fill: "#5C4E3D" }] }, label: "City" },
        { symbol: { kind: "point", circles: [{ r: 1.8, fill: "#F8F5F0", stroke: "#5C4E3D", width: 0.75 }] }, label: "Town or village" },
        { symbol: { kind: "lettering", sample: "Name?", size: 7.9, fill: "#5C4E3D" }, label: "Site uncertain" },
        { symbol: { kind: "lettering", sample: "(Name)", size: 6.4, fill: "#8B7A6D", italic: true }, label: "Other name" },
        { symbol: HALF_ROAD, label: "Roman-era road" },
        { symbol: HALF_BOUNDARY, label: "Boundary (approx.)" },
        { symbol: HALF_RIVER, label: "River" },
        { symbol: SEASONAL_STREAM, label: "Seasonal stream" },
        { symbol: HALF_LAKE, label: "Lake" },
        { symbol: { kind: "glyph", name: "marsh", stroke: "#9FB0B6" }, label: "Marsh" },
        ...HEIGHT_ROWS,
      ],
      sources: ["After Encyclopaedia Biblica (1903).", ...DATA_SOURCES],
    },
  },

  jerusalem: {
    title: "Jerusalem",
    subtitle: SUBTITLE,
    graticule: { minutes: 0.5 },
    scale: 2,
    print: { paper: "A3", ratio: 12500 },
    key: {
      corner: "top-left",
      width: 334,
      columns: 2,
      rows: [
        { symbol: { kind: "line", stroke: "#8B7D6B", width: 2.2 }, label: "First Wall" },
        { symbol: { kind: "line", stroke: "#A89680", width: 1.8, dash: "5,3" }, label: ["Second Wall", "(course debated)"] },
        { symbol: { kind: "glyph", name: "tower" }, label: "Tower" },
        { symbol: { kind: "point", circles: [{ r: 3.2, fill: "#F8F5F0", stroke: "#5C4E3D", width: 1 }] }, label: "Gate" },
        { symbol: { kind: "area", fill: "rgba(196,181,163,0.45)", stroke: "#8B7D6B", width: 1.2 }, label: "Palace or fortress" },
        { symbol: { kind: "line", stroke: "#A89680", width: 1.2, dash: "6,4", cap: "round" }, label: "Road (approximate)" },
        { symbol: { kind: "glyph", name: "arrow" }, label: "Road onward" },
        { symbol: { kind: "line", stroke: "#7A8B6D", width: 1.5, dash: "6,3", band: { stroke: "rgba(122,139,109,0.18)", width: 9 } }, label: "Valley floor" },
        { symbol: { kind: "line", stroke: "#CBBBA4", width: 0.6 }, label: "Height line, every 10 m" },
        { symbol: { kind: "line", stroke: "#B39C7E", width: 1 }, label: "Every 50 m, with height" },
        { symbol: { kind: "glyph", name: "escarpment", stroke: "#AE987C", width: 0.6 }, label: "Steep slope (hachures)" },
        { symbol: { kind: "point", circles: [{ r: 1.3, fill: "#8B7A6D" }] }, label: "Spot height (m), 1865" },
        { symbol: { kind: "area", fill: "#C9D4D8", stroke: "#9FB0B6", width: 0.8 }, label: "Pool or spring" },
        { symbol: { kind: "line", stroke: "#6B8B9A", width: 1.3, dash: "2,2" }, label: "Hezekiah’s Tunnel" },
        { symbol: { kind: "point", circles: [{ r: 4, fill: "none", stroke: "#8B7D6B", width: 1.2 }] }, label: "Traditional site" },
        { symbol: { kind: "point", circles: [{ r: 3, fill: "none", stroke: "#8B7D6B", width: 1, dash: "1.5,1.5" }] }, label: "Site uncertain" },
        { symbol: { kind: "glyph", name: "circled-cross" }, label: "Golgotha, by tradition" },
        { symbol: { kind: "glyph", name: "cross", stroke: "#8B7A6D" }, label: "Garden Tomb (alternative)" },
        { symbol: { kind: "glyph", name: "square", size: 5, fill: "#C4B5A3" }, label: "Tomb" },
      ],
      sources: [
        "Heights, shading: Ordnance Survey (Wilson, 1864–65), Copernicus WorldDEM-30.",
        "Walls after Shepherd and Britannica (both 1911). Buildings to true scale.",
        "Places: OpenBible.info, Pleiades, OpenStreetMap. Credits: About page.",
      ],
    },
  },
};

module.exports = { MAP_FURNITURE };
