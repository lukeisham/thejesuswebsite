// The geometry of Jerusalem in about AD 30, as data. build-jerusalem.js draws
// the views of frontend/evidence/jerusalem-diagram.html from it.
//
// Plan units are those of frontend/assets/images/maps/jerusalem.svg: x runs
// east, y runs south, and one unit is about 1.3 m. Walls, pools and buildings
// are copied from that map, so a change to the map's plan does not reach here
// by itself. Heights are metres above sea level.

// The corners of the block of ground that is drawn.
const EXTENT = { x0: 610, x1: 1720, y0: 550, y1: 1600 };

// [x, y, height]. The spot heights of the map, then points that hold the floors
// of the valleys and the tops of the hills between them.
const HEIGHTS = [
    [669, 187, 783], [1489, 173, 712], [1343, 337, 748], [1445, 893, 681], [1309, 1151, 648], [1656, 705, 745],
    [1758, 697, 769], [1845, 743, 805], [1513, 1634, 712], [722, 1562, 695], [898, 1577, 698], [842, 1082, 777],
    [407, 1768, 744], [620, 1695, 757], [745, 1787, 776], [261, 973, 777], [100, 1059, 794],
    [1400, 700, 695], [1430, 1010, 678], [1390, 1250, 645], [1340, 1420, 625], [1250, 1530, 622], [1000, 1610, 648],
    [720, 1470, 690], [640, 1200, 752], [860, 1200, 772], [950, 1150, 765], [990, 880, 758], [1100, 900, 728],
    [1130, 1150, 712], [1190, 1360, 662], [1210, 1210, 694], [1230, 860, 742], [1680, 830, 806], [1800, 1000, 808],
    [900, 640, 768], [1120, 600, 752], [1600, 1300, 740],
];

const FIRST_WALL = [[756, 963], [844, 963], [925, 967], [987, 970], [1037, 956], [1088, 933], [1142, 919]];
const SOUTH_WALL = [[756, 963], [744, 1059], [738, 1163], [731, 1259], [744, 1356], [769, 1400], [844, 1444], [938, 1467],
    [1031, 1474], [1125, 1474], [1198, 1468], [1236, 1446], [1238, 1385], [1231, 1319], [1250, 1222], [1275, 1133],
    [1300, 1074], [1325, 1037]];
const SECOND_WALL = [[781, 956], [775, 844], [888, 844], [900, 726], [987, 681], [1088, 700]];

const WALL_TOWERS = [[756, 963], [787, 956], [819, 954], [744, 1111], [731, 1259], [769, 1400], [938, 1467], [1125, 1481],
    [1231, 1319], [1275, 1133], [900, 726], [987, 681], [775, 844]];

// South-west, south-east, north-east, north-west corners of the platform.
const TEMPLE_MOUNT = { corners: [[1144, 1000], [1325, 1037], [1331, 726], [1138, 674]], height: 743 };

// [x0, y0, x1, y1]
const BUILDINGS = {
    sanctuary: [1169, 807, 1275, 889],
    antonia: [1088, 692, 1200, 744],
    herodPalace: [738, 985, 813, 1170],
    hasmonean: [1012, 985, 1050, 1015],
};

const POOLS = [
    [1206, 563, 1231, 615], [1231, 570, 1256, 622], [787, 867, 831, 911], [631, 1252, 675, 1363],
    [1178, 1396, 1222, 1433], [1056, 652, 1081, 682],
];

// Where houses stand: inside the First Wall circuit, and the Second Quarter.
const QUARTERS = [
    [...FIRST_WALL, [1144, 1000], [1325, 1037], ...[...SOUTH_WALL].reverse()],
    [...SECOND_WALL, [1138, 700], [1138, 915], ...[...FIRST_WALL].reverse().slice(0, -1)],
];

// Hezekiah's Tunnel, from the Gihon Spring to the Pool of Siloam.
const TUNNEL = [[1274, 1228], [1244, 1252], [1259, 1296], [1225, 1333], [1237, 1363], [1200, 1400]];

// The numbered places, in the order of the key on the page: [x, y, metres above
// the ground where the leader line ends].
const PLACES = [
    [1222, 848, 62], [1165, 930, 2], [1230, 1012, 34], [1322, 860, 16], [1232, 1030, -8], [1144, 718, 44],
    [1231, 592, 2], [940, 780, 10], [940, 702, 14], [850, 822, 14], [809, 889, 2], [756, 956, 46],
    [776, 1075, 26], [915, 967, 14], [900, 1180, 10], [1031, 1000, 20], [1112, 1060, 2], [815, 1311, 14],
    [653, 1307, 2], [1105, 1300, 8], [1225, 1190, 6], [1274, 1228, 2], [1200, 1415, 2], [760, 1540, 2],
    [1055, 1562, 2], [1410, 1100, 2], [1443, 965, 22], [1464, 747, 8], [1670, 830, 8],
];

module.exports = {
    EXTENT, HEIGHTS, FIRST_WALL, SOUTH_WALL, SECOND_WALL, WALL_TOWERS, TEMPLE_MOUNT, BUILDINGS, POOLS, QUARTERS,
    TUNNEL, PLACES,
};
