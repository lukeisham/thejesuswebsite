// Draws the views of the Jerusalem diagram from jerusalem-model.js:
//   node api/scripts/diagrams/build-jerusalem.js
// It writes one SVG for each direction and state into
// frontend/assets/images/diagrams/jerusalem/, and the label points into
// frontend/assets/js/diagram-picture/jerusalem-labels.js. Commit what it
// writes, and raise VERSION: nginx serves the pictures as immutable.

const fs = require('fs');
const path = require('path');
const model = require('./jerusalem-model');

const FRONTEND = path.join(__dirname, '..', '..', '..', 'frontend', 'assets');
const VERSION = 1;

// The compass bearing from the city to the viewer. Each is turned a little off
// the cardinal point, so that two sides of a building show.
const DIRECTIONS = { south: 160, east: 70, north: 340, west: 250 };
const STATES = ['enclosed', 'cutaway'];

// The picture is WIDTH by HEIGHT. The city sits between the two label columns.
const WIDTH = 2000;
const HEIGHT = 1300;
const FRAME = { x0: 400, x1: 1600, y0: 20, y1: 1280 };
const PITCH = (36 * Math.PI) / 180;
const SEA_FLOOR = 590;
const CENTRE = { x: 1190, y: 1100 };

// The colours live in the pictures, because a picture cannot read the site's tokens.
const PALETTE = {
    ground: '#e6dcc0', 'ground-low': '#d5cba8', 'ground-high': '#eee6cd', 'earth-a': '#b59e78', 'earth-b': '#a38c68',
    top: '#f4ecd9', lit: '#ddd1b7', shade: '#b4a58a', wall: '#cfc0a0', 'wall-top': '#eadfc4', 'wall-side': '#a5957a',
    roof: '#c4684a', 'roof-side': '#9c4f39', gold: '#d9ab3f', 'gold-side': '#a9822a', water: '#8fbccc',
    tree: '#7f9455', floor: '#efe3c6', dark: '#5a4a38', veil: '#7b3f63', hole: '#3f352a',
};

function random(seed) {
    let state = seed;
    return () => {
        state = (state * 48271) % 2147483647;
        return state / 2147483647;
    };
}

function heightAt(x, y) {
    let sum = 0;
    let total = 0;
    for (const [px, py, h] of model.HEIGHTS) {
        const weight = 1 / (((x - px) ** 2 + (y - py) ** 2) ** 1.7 + 1);
        sum += h * weight;
        total += weight;
    }
    return sum / total;
}

const ground = (x, y) => heightAt(x, y) - SEA_FLOOR;

function inside([x, y], polygon) {
    let found = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [xi, yi] = polygon[i];
        const [xj, yj] = polygon[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) found = !found;
    }
    return found;
}

function distanceToLine([x, y], line) {
    let best = Infinity;
    for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1];
        const [dx, dy] = [line[i][0] - ax, line[i][1] - ay];
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    return best;
}

const rectangle = ([x0, y0, x1, y1]) => [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];
const inRect = ([x, y], [x0, y0, x1, y1], margin = 0) =>
    x > x0 - margin && x < x1 + margin && y > y0 - margin && y < y1 + margin;

/** The projection of one direction, fitted to FRAME. */
function camera(bearing) {
    const angle = (bearing * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const flat = (x, y, z) => {
        const east = x - CENTRE.x;
        const north = CENTRE.y - y;
        return [-east * cos + north * sin, (east * sin + north * cos) * Math.sin(PITCH) - z * Math.cos(PITCH)];
    };
    const { x0, x1, y0, y1 } = model.EXTENT;
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].flatMap(([x, y]) => [flat(x, y, 0), flat(x, y, 230)]);
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    const scale = Math.min(
        (FRAME.x1 - FRAME.x0) / (Math.max(...xs) - Math.min(...xs)),
        (FRAME.y1 - FRAME.y0) / (Math.max(...ys) - Math.min(...ys)),
    );
    const left = (FRAME.x0 + FRAME.x1) / 2 - ((Math.max(...xs) + Math.min(...xs)) / 2) * scale;
    const top = (FRAME.y0 + FRAME.y1) / 2 - ((Math.max(...ys) + Math.min(...ys)) / 2) * scale;
    return {
        scale,
        point: (x, y, z) => {
            const [u, v] = flat(x, y, z);
            return [Math.round(left + u * scale), Math.round(top + v * scale)];
        },
        // Larger is nearer to the viewer.
        depth: (x, y) => (x - CENTRE.x) * sin + (CENTRE.y - y) * cos,
        faces: (nx, ny) => nx * sin - ny * cos > 0,
        light: (nx) => (nx * cos > 0 ? 'lit' : 'shade'),
    };
}

/** Collects shapes with a depth, and writes them far to near. */
function canvas(view) {
    const shapes = [];
    const d = (points, close = true) => {
        let [px, py] = points[0];
        const steps = points.slice(1).map(([x, y]) => {
            const step = `${x - px} ${y - py}`;
            [px, py] = [x, y];
            return step;
        });
        return `M${points[0].join(' ')}l${steps.join(' ')}${close ? 'z' : ''}`;
    };
    const add = (depth, cls, points, extra = '') => shapes.push([depth, `<path class="${cls}" d="${d(points)}"${extra}/>`]);

    /** A solid on a footprint of plan points, from height z0 to z1. */
    function prism(footprint, z0, z1, { top = 'top', side, depth, lid = true } = {}) {
        const cx = footprint.reduce((s, p) => s + p[0], 0) / footprint.length;
        const cy = footprint.reduce((s, p) => s + p[1], 0) / footprint.length;
        const key = depth ?? view.depth(cx, cy);
        footprint.forEach(([ax, ay], i) => {
            const [bx, by] = footprint[(i + 1) % footprint.length];
            let [nx, ny] = [by - ay, ax - bx];
            if (nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0) [nx, ny] = [-nx, -ny];
            if (!view.faces(nx, ny)) return;
            const length = Math.hypot(nx, ny);
            const cls = side ?? view.light(nx / length);
            add(key, cls, [view.point(ax, ay, z0), view.point(bx, by, z0), view.point(bx, by, z1), view.point(ax, ay, z1)]);
        });
        if (lid) add(key, top, footprint.map(([x, y]) => view.point(x, y, z1)));
    }

    const box = (rect, z0, z1, options) => prism(rectangle(rect), z0, z1, options);
    const disc = (depth, cls, [x, y], r) => shapes.push([depth, `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`]);
    const line = (depth, cls, points) => shapes.push([depth, `<path class="${cls}" d="${d(points, false)}"/>`]);
    const write = () => shapes.sort((a, b) => a[0] - b[0]).map((shape) => shape[1]).join('');
    return { add, prism, box, disc, line, write };
}

function drawGround(view) {
    const layer = canvas(view);
    const { x0, x1, y0, y1 } = model.EXTENT;
    const step = 40;
    const xs = [];
    const ys = [];
    for (let x = x0; x < x1; x += step) xs.push(x);
    for (let y = y0; y < y1; y += step) ys.push(y);
    xs.push(x1);
    ys.push(y1);
    for (let i = 1; i < xs.length; i++) {
        for (let j = 1; j < ys.length; j++) {
            const corners = [[xs[i - 1], ys[j - 1]], [xs[i], ys[j - 1]], [xs[i], ys[j]], [xs[i - 1], ys[j]]];
            const height = heightAt((xs[i - 1] + xs[i]) / 2, (ys[j - 1] + ys[j]) / 2);
            const cls = height < 690 ? 'ground-low' : height > 760 ? 'ground-high' : 'ground';
            layer.add(view.depth(xs[i], ys[j]), cls, corners.map(([x, y]) => view.point(x, y, ground(x, y))));
        }
    }
    // The cut sides of the block of ground, in layers of rock.
    const edges = [
        [xs.map((x) => [x, y0]), 0, -1], [xs.map((x) => [x, y1]), 0, 1],
        [ys.map((y) => [x0, y]), -1, 0], [ys.map((y) => [x1, y]), 1, 0],
    ];
    for (const [points, nx, ny] of edges) {
        if (!view.faces(nx, ny)) continue;
        const floor = -30;
        [1, 0.66, 0.33].forEach((share, band) => {
            layer.add(1e6 + band, band % 2 ? 'earth-b' : 'earth-a', [
                ...points.map(([x, y]) => view.point(x, y, floor + (ground(x, y) - floor) * share)),
                ...[...points].reverse().map(([x, y]) => view.point(x, y, floor)),
            ]);
        });
    }
    return layer.write();
}

function drawWalls(city, line, height) {
    for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1];
        const [bx, by] = line[i];
        const pieces = Math.ceil(Math.hypot(bx - ax, by - ay) / 24);
        for (let k = 0; k < pieces; k++) {
            const at = (t) => [ax + (bx - ax) * t, ay + (by - ay) * t];
            const from = at(k / pieces);
            const to = at((k + 1) / pieces);
            const length = Math.hypot(bx - ax, by - ay);
            const [ox, oy] = [(-(by - ay) / length) * 3.5, ((bx - ax) / length) * 3.5];
            const footprint = [[from[0] + ox, from[1] + oy], [to[0] + ox, to[1] + oy], [to[0] - ox, to[1] - oy], [from[0] - ox, from[1] - oy]];
            const base = Math.min(ground(...from), ground(...to));
            city.prism(footprint, base, base + height, { top: 'wall-top' });
        }
    }
}

function drawHouses(view, city) {
    const next = random(30);
    const clear = [model.BUILDINGS.herodPalace, model.BUILDINGS.hasmonean, model.BUILDINGS.antonia, ...model.POOLS];
    const walls = [model.FIRST_WALL, model.SOUTH_WALL, model.SECOND_WALL];
    for (let x = 700; x < 1340; x += 17) {
        for (let y = 660; y < 1480; y += 17) {
            const spot = [x + next() * 6, y + next() * 6];
            const [w, deep, h] = [9 + next() * 5, 9 + next() * 5, 6 + next() * 7];
            if (!model.QUARTERS.some((quarter) => inside(spot, quarter)) || next() < 0.08) continue;
            if (inside(spot, model.TEMPLE_MOUNT.corners) || clear.some((rect) => inRect(spot, rect, 12))) continue;
            // Streets: along the walls, down the central valley and round Golgotha.
            if (walls.some((wall) => distanceToLine(spot, wall) < 14)) continue;
            if (distanceToLine(spot, [[1125, 920], [1120, 1100], [1180, 1390]]) < 14) continue;
            if (Math.hypot(spot[0] - 850, spot[1] - 822) < 34) continue;
            const base = ground(...spot);
            city.box([spot[0] - w / 2, spot[1] - deep / 2, spot[0] + w / 2, spot[1] + deep / 2], base, base + h);
        }
    }
}

function drawTrees(view, city) {
    const next = random(7);
    const { x0, x1, y0, y1 } = model.EXTENT;
    const free = (spot) =>
        !model.QUARTERS.some((quarter) => inside(spot, quarter)) &&
        !inside(spot, model.TEMPLE_MOUNT.corners) &&
        !model.POOLS.some((pool) => inRect(spot, pool, 8));
    const tree = ([x, y]) => city.disc(view.depth(x, y), 'tree', view.point(x, y, ground(x, y) + 4), Math.round(4 * view.scale + next()));
    for (let i = 0; i < 900; i++) {
        const spot = [x0 + next() * (x1 - x0), y0 + next() * (y1 - y0)];
        // Thicker east of the Kidron, on the Mount of Olives.
        if (free(spot) && (spot[0] > 1440 || next() < 0.35)) tree(spot);
    }
    for (let i = 0; i < 90; i++) tree([1440 + next() * 55, 720 + next() * 55]);
}

function drawTemple(view, city, cut) {
    const { corners } = model.TEMPLE_MOUNT;
    const level = model.TEMPLE_MOUNT.height - SEA_FLOOR;
    const centre = view.depth(1232, 860);
    // Everything on the platform is drawn after it.
    const on = (x, y) => centre + 2000 + view.depth(x, y);
    city.prism(corners, level - 55, level, { depth: centre, top: 'floor' });
    const block = (rect, z0, z1, options = {}) =>
        city.box(rect, level + z0, level + z1, { depth: on((rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2), ...options });

    const column = (x, y, high) => block([x - 2, y - 2, x + 2, y + 2], 0, high);
    // Royal Stoa, along the south side.
    for (let x = 1155; x <= 1312; x += 13) {
        const y = 978 + (x - 1155) * 0.2;
        column(x, y, 20);
        column(x, y + 22, 20);
    }
    if (!cut) city.prism([[1150, 1000], [1320, 1033], [1320, 1004], [1150, 970]], level + 20, level + 30, { top: 'roof', side: 'roof-side', depth: on(1235, 1003) });
    // Porches on the east, north and west sides.
    for (let y = 700; y <= 975; y += 15) {
        column(1322, y + 30, 14);
        column(1148, y, 14);
    }
    for (let x = 1210; x <= 1310; x += 15) column(x, 700 + (x - 1138) * 0.27, 14);
    if (!cut) {
        block([1314, 726, 1328, 1012], 14, 18, { top: 'roof', side: 'roof-side' });
        block([1141, 700, 1154, 975], 14, 18, { top: 'roof', side: 'roof-side' });
    }

    // The inner court and the sanctuary, which faces east.
    const [x0, y0, x1, y1] = model.BUILDINGS.sanctuary;
    block([x0 - 8, y0 - 8, x1 + 22, y1 + 8], 0, 5, { top: 'floor' });
    const walls = [
        { rect: [x0, y0, x1 + 16, y0 + 5], normal: [0, -1], high: 16 }, { rect: [x0, y1 - 5, x1 + 16, y1], normal: [0, 1], high: 16 },
        { rect: [x0, y0, x0 + 5, y1], normal: [-1, 0], high: 16 }, { rect: [x1 + 11, y0, x1 + 16, y1], normal: [1, 0], high: 16 },
        { rect: [1176, 828, 1232, 833], normal: [0, -1], high: 46 }, { rect: [1176, 865, 1232, 870], normal: [0, 1], high: 46 },
        { rect: [1176, 828, 1181, 870], normal: [-1, 0], high: 46 }, { rect: [1232, 820, 1242, 878], normal: [1, 0], high: 58 },
    ];
    for (const wall of walls) {
        // A cutaway lowers each wall that faces the viewer.
        const high = cut && view.faces(...wall.normal) ? 7 : wall.high;
        block(wall.rect, 5, 5 + high, { top: wall.high > 50 ? 'gold' : 'wall-top' });
    }
    if (cut) {
        block([1191, 833, 1194, 865], 5, 30, { top: 'veil', side: 'veil' });
        block([1212, 838, 1217, 843], 5, 16, { top: 'gold', side: 'gold-side' });
        block([1212, 855, 1220, 861], 5, 11, { top: 'gold', side: 'gold-side' });
    } else {
        block([1176, 828, 1232, 870], 51, 56);
        block([1232, 820, 1242, 878], 63, 68, { top: 'gold', side: 'gold-side' });
    }
    // Altar.
    block([1252, 838, 1270, 858], 5, 16, { top: 'dark' });
}

function drawLandmarks(view, city, cut) {
    const { antonia, herodPalace, hasmonean } = model.BUILDINGS;
    const roofed = { top: 'roof', side: 'roof-side' };

    const fort = ground(1144, 718);
    const fortDepth = view.depth(1144, 718) + 2600;
    city.box(antonia, fort, fort + (cut ? 14 : 34), { depth: fortDepth, top: cut ? 'floor' : 'top' });
    for (const [x, y] of [[1088, 692], [1186, 692], [1088, 730], [1186, 730]]) {
        city.box([x, y, x + 14, y + 14], fort, fort + 46, { depth: fortDepth + 1 + view.depth(x, y) / 1000 });
    }

    const [px0, py0, px1, py1] = herodPalace;
    const palace = ground(776, 1075);
    for (const [y, end] of [[py0, py0 + 45], [py1 - 45, py1]]) {
        if (cut) {
            for (const rect of [[px0, y, px1, y + 4], [px0, end - 4, px1, end], [px0, y, px0 + 4, end], [px1 - 4, y, px1, end],
                [px0 + 25, y, px0 + 28, end], [px0 + 50, y, px0 + 53, end]]) city.box(rect, palace, palace + 12);
        } else {
            city.box([px0, y, px1, end], palace, palace + 24);
            city.box([px0 + 4, y + 4, px1 - 4, end - 4], palace + 24, palace + 28, roofed);
        }
    }
    for (let y = py0 + 55; y < py1 - 50; y += 14) {
        city.box([px0 + 3, y, px0 + 6, y + 3], palace, palace + 12);
        city.box([px1 - 6, y, px1 - 3, y + 3], palace, palace + 12);
    }
    city.box(hasmonean, ground(1031, 1000), ground(1031, 1000) + 20, roofed);

    // The three towers of Herod, and the towers of the walls.
    [[752, 952, 52], [770, 950, 44], [788, 950, 38]].forEach(([x, y, high]) =>
        city.box([x - 7, y - 7, x + 7, y + 7], ground(x, y), ground(x, y) + high));
    for (const [x, y] of model.WALL_TOWERS) city.box([x - 8, y - 8, x + 8, y + 8], ground(x, y), ground(x, y) + 22);

    for (const pool of model.POOLS) {
        const [x0, y0, x1, y1] = pool;
        const z = ground((x0 + x1) / 2, (y0 + y1) / 2);
        city.box([x0 - 3, y0 - 3, x1 + 3, y1 + 3], z, z + 4, { top: 'wall-top' });
        city.add(view.depth((x0 + x1) / 2, (y0 + y1) / 2) + 0.5, 'water', rectangle(pool).map(([x, y]) => view.point(x, y, z + 4)));
    }
    // Gihon Spring, Upper Room, the Kidron tombs and Golgotha.
    city.disc(view.depth(1274, 1228), 'water', view.point(1274, 1228, ground(1274, 1228) + 2), Math.round(7 * view.scale));
    city.box([803, 1300, 827, 1322], ground(815, 1311), ground(815, 1311) + 14, roofed);
    for (const [x, y] of [[1430, 924], [1445, 1002]]) {
        city.box([x, y, x + 12, y + 12], ground(x, y), ground(x, y) + 14);
        city.box([x + 3, y + 3, x + 9, y + 9], ground(x, y) + 14, ground(x, y) + 24, roofed);
    }
    const hill = ground(850, 822);
    city.box([836, 808, 864, 836], hill, hill + 8, { top: 'wall-top' });
    for (const x of [843, 850, 857]) city.box([x - 1, 821, x + 1, 823], hill + 8, hill + 22, { top: 'dark', side: 'dark' });
}

/** The tunnel is under the ground, so only a cutaway shows it, over everything. */
function drawTunnel(view) {
    const layer = canvas(view);
    const points = model.TUNNEL.map(([x, y]) => view.point(x, y, ground(x, y) - 6));
    layer.line(0, 'tunnel', points);
    return layer.write();
}

/**
 * One view of the city.
 *
 * @param {keyof typeof DIRECTIONS} direction
 * @param {'enclosed'|'cutaway'} state
 * @returns {{svg: string, points: Array<[number, number]>}} The picture, and
 *   the point of each numbered place in it.
 */
function buildView(direction, state) {
    const view = camera(DIRECTIONS[direction]);
    const cut = state === 'cutaway';
    const city = canvas(view);
    drawWalls(city, model.FIRST_WALL, 16);
    drawWalls(city, model.SOUTH_WALL, 16);
    drawWalls(city, model.SECOND_WALL, 14);
    drawHouses(view, city);
    drawTrees(view, city);
    drawTemple(view, city, cut);
    drawLandmarks(view, city, cut);

    const fills = Object.entries(PALETTE).map(([name, colour]) => `.${name}{fill:${colour}}`).join('');
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">` +
        `<style>${fills}path,circle{stroke:#6d5c45;stroke-width:.6;stroke-linejoin:round}` +
        `.ground,.ground-low,.ground-high{stroke:none}.tunnel{fill:none;stroke:#2f6d86;stroke-width:4;stroke-dasharray:8 6}</style>` +
        `<rect width="${WIDTH}" height="${HEIGHT}" fill="#fff"/>` +
        drawGround(view) + city.write() + (cut ? drawTunnel(view) : '') +
        '</svg>\n';
    const points = model.PLACES.map(([x, y, up]) => view.point(x, y, ground(x, y) + up));
    return { svg, points };
}

function main() {
    const pictures = path.join(FRONTEND, 'images', 'diagrams', 'jerusalem');
    fs.mkdirSync(pictures, { recursive: true });
    const points = {};
    for (const direction of Object.keys(DIRECTIONS)) {
        for (const state of STATES) {
            const view = buildView(direction, state);
            fs.writeFileSync(path.join(pictures, `${direction}-${state}.svg`), view.svg);
            points[`${direction}-${state}`] = view.points;
        }
    }
    const rows = Object.entries(points).map(([name, list]) => `    "${name}": ${JSON.stringify(list)},`).join('\n');
    fs.writeFileSync(
        path.join(FRONTEND, 'js', 'diagram-picture', 'jerusalem-labels.js'),
        '// Written by api/scripts/diagrams/build-jerusalem.js. Do not edit it here.\n' +
            '// diagram-views.js reads it: the point of each numbered place in each view,\n' +
            '// in the order of the key on the page.\n\n' +
            `export const PICTURE_VERSION = ${VERSION};\n\n` +
            '/** @type {Record<string, Array<[number, number]>>} */\n' +
            `export const VIEW_POINTS = {\n${rows}\n};\n`,
    );
}

if (require.main === module) main();

module.exports = { buildView, DIRECTIONS, STATES, WIDTH, HEIGHT };
