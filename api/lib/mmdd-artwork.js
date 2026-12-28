// The check that an uploaded MMDD diagram passes before routes/mmdd.js stores it.
// frontend/assets/js/mmdd/scene/mmdd-render-artwork.js draws the same shape types,
// and setup/STYLE_GUIDE/mmdd.md §15.9 tells an author the same limits.
// api/tests/guide-mmdd.test.js fails when the three differ.
//
// A file holds geometry and style names only, so that no upload can carry a
// script, a link or a colour into the page. An unknown field is refused.

const MAX_LAYERS = 6;
const MAX_SHAPES = 300;
const MAX_BYTES = 40960;
const MAX_TEXT = 80;
const DEPTH_RANGE = [-300, 2000];
const NUMBER_RANGE = [-2000, 3000];

const STYLES = ["line", "line-strong", "fill", "fill-alt", "water", "accent", "label", "label-small"];

const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\- ]+$/;
const POINTS = /^[0-9eE.,+\- ]+$/;

const SHAPE_FIELDS = {
  path: ["d"],
  line: ["x1", "y1", "x2", "y2"],
  rect: ["x", "y", "width", "height"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  polygon: ["points"],
  text: ["x", "y", "text"],
};

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const inRange = (value, [low, high]) => Number.isFinite(value) && value >= low && value <= high;

const extraKey = (object, allowed) => Object.keys(object).find((key) => !allowed.includes(key));

function isFieldValue(name, value) {
  if (name === "d") return typeof value === "string" && PATH_DATA.test(value);
  if (name === "points") return typeof value === "string" && POINTS.test(value);
  if (name === "text") return typeof value === "string" && value.length > 0 && value.length <= MAX_TEXT;
  return inRange(value, NUMBER_RANGE);
}

function findShapeFault(shape, where) {
  if (!isObject(shape)) return `${where} is not an object.`;
  const fields = Object.hasOwn(SHAPE_FIELDS, shape.type) ? SHAPE_FIELDS[shape.type] : null;
  if (!fields) return `${where} has an unknown type.`;
  if (!STYLES.includes(shape.style)) return `${where} has an unknown style.`;
  const extra = extraKey(shape, ["type", "style", ...fields]);
  if (extra) return `${where} has a field that is not allowed: ${extra.slice(0, 40)}.`;
  const bad = fields.find((name) => !isFieldValue(name, shape[name]));
  return bad ? `${where} has a bad value for ${bad}.` : null;
}

function findFault(input) {
  if (!isObject(input) || !Array.isArray(input.layers)) return "The file needs a list named layers.";
  if (extraKey(input, ["layers"])) return "The file holds layers only.";
  if (input.layers.length > MAX_LAYERS) return `At most ${MAX_LAYERS} layers.`;
  let count = 0;
  for (const [i, layer] of input.layers.entries()) {
    if (!isObject(layer) || !Array.isArray(layer.shapes) || extraKey(layer, ["depth", "shapes"])) {
      return `Layer ${i + 1} needs a depth and a list of shapes.`;
    }
    if (!inRange(layer.depth, DEPTH_RANGE)) return `Layer ${i + 1} needs a depth from ${DEPTH_RANGE.join(" to ")}.`;
    count += layer.shapes.length;
    if (count > MAX_SHAPES) return `At most ${MAX_SHAPES} shapes.`;
    for (const [j, shape] of layer.shapes.entries()) {
      const fault = findShapeFault(shape, `Layer ${i + 1}, shape ${j + 1}`);
      if (fault) return fault;
    }
  }
  return Buffer.byteLength(JSON.stringify(input)) > MAX_BYTES ? "The file is over 40 KB." : null;
}

/**
 * Check one diagram file.
 *
 * @param {unknown} input - The parsed JSON of the file.
 * @returns {{artwork: object, fault: null}|{artwork: null, fault: string}} The
 *   fault is a sentence for the admin who uploaded the file.
 */
function checkArtwork(input) {
  const fault = findFault(input);
  return fault ? { artwork: null, fault } : { artwork: input, fault: null };
}

module.exports = { checkArtwork, STYLES, SHAPE_FIELDS, MAX_LAYERS, MAX_SHAPES, MAX_BYTES };
