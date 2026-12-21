// The latitude and longitude of every place that a map's art marks with a
// dot or ring and a name, so a place can be drawn where it really is and
// check-map-places.js can find one that is not. place-on-map.js reads this
// list to turn a name into a position on each map.
//
// `name` and `also` are the names exactly as the art labels the place, on
// any map; case and a trailing "?" do not matter. `source` is where the
// coordinates come from: OpenBible.info Bible-Geocoding-Data (CC BY 4.0),
// its first-choice identification unless `note` says otherwise, for places
// a map labels with a name the Bible uses; Pleiades (CC BY,
// pleiades.stoa.org/places/<id>) for the rest. `note` gives the reason for any other choice. Ancient sites are
// spread over hundreds of metres, which is why the check allows 1 km.
//
// A new place on a map needs a row here in the same commit, or the check
// fails on it.

/** @type {Array<{name: string, also?: string[], lat: number, lng: number, source: string, note?: string}>} */
const MAP_PLACES = [
  { name: "Abel-beth-maachah", lat: 33.25805, lng: 35.58101, source: "OpenBible: Abel-beth-maacah" },
  { name: "Abila", lat: 32.68241, lng: 35.8689, source: "Pleiades: 677992" },
  { name: "Achzib", lat: 33.04828, lng: 35.10265, source: "OpenBible: Achzib 2" },
  { name: "Acrabeta", lat: 32.12722, lng: 35.34285, source: "Pleiades: 687820" },
  { name: "Adora", lat: 31.50658, lng: 35.02726, source: "Pleiades: 687810" },
  { name: "Alexandria", lat: 31.1825, lng: 29.8965, source: "OpenBible: Alexandria" },
  { name: "Alexandrium", lat: 32.0962, lng: 35.46177, source: "Pleiades: 688023" },
  { name: "Amathus", lat: 32.28122, lng: 35.61637, source: "Pleiades: 678015", note: "Pleiades marks this identification uncertain" },
  { name: "Ancyra", lat: 39.94379, lng: 32.85933, source: "Pleiades: 619103" },
  { name: "Antioch", also: ["Antiochia"], lat: 36.22669, lng: 36.17174, source: "OpenBible: Antioch 1" },
  { name: "Antipatris", lat: 32.10524, lng: 34.93097, source: "Pleiades: 687996" },
  { name: "Apollonia", lat: 32.1964, lng: 34.81076, source: "Pleiades: 678025" },
  { name: "Aquileia", lat: 45.76963, lng: 13.37095, source: "Pleiades: 187290" },
  { name: "Arbela", lat: 32.81514, lng: 35.48381, source: "OpenBible: Arbela" },
  { name: "Archelais", lat: 31.96941, lng: 35.47298, source: "Pleiades: 687831" },
  { name: "Arimathea", lat: 32.02806, lng: 35.01944, source: "OpenBible: Arimathea" },
  { name: "Ashkelon", also: ["Ascalon"], lat: 31.66389, lng: 34.54583, source: "OpenBible: Ashkelon" },
  { name: "Athenae", lat: 37.97185, lng: 23.72674, source: "OpenBible: Athens" },
  { name: "Azotus", lat: 31.7572, lng: 34.6578, source: "OpenBible: Ashdod" },
  { name: "Beersheba", lat: 31.24472, lng: 34.84083, source: "OpenBible: Beersheba 1" },
  { name: "Berytus", lat: 33.89859, lng: 35.51124, source: "Pleiades: 678060" },
  { name: "Beth-horon", lat: 31.87921, lng: 35.12412, source: "Pleiades: 687857", note: "Upper Beth-horon, on the ridge road" },
  { name: "Beth-nimrah", lat: 31.90911, lng: 35.63872, source: "OpenBible: Beth-nimrah" },
  { name: "Beth-zur", lat: 31.58938, lng: 35.09416, source: "OpenBible: Beth-zur" },
  { name: "Bethany", lat: 31.77166, lng: 35.2559, source: "OpenBible: Bethany 1" },
  { name: "Bethel", lat: 31.92278, lng: 35.24139, source: "OpenBible: Bethel 1" },
  { name: "Bethlehem", lat: 31.70431, lng: 35.20764, source: "OpenBible: Bethlehem 1" },
  { name: "Bethsaida", lat: 32.91038, lng: 35.63096, source: "OpenBible: Bethsaida 1" },
  { name: "Bostra", lat: 32.52045, lng: 36.4813, source: "Pleiades: 678073" },
  { name: "Brundisium", lat: 40.63866, lng: 17.94291, source: "Pleiades: 442509" },
  { name: "Burdigala", lat: 44.8372, lng: -0.57653, source: "Pleiades: 138248" },
  { name: "Byzantium", lat: 41.0059, lng: 28.97388, source: "Pleiades: 520985" },
  { name: "Cabul", lat: 32.86833, lng: 35.21139, source: "OpenBible: Cabul 1" },
  { name: "Caesarea", lat: 32.5, lng: 34.89167, source: "OpenBible: Caesarea" },
  { name: "Caesarea Philippi", lat: 33.24611, lng: 35.69333, source: "OpenBible: Caesarea Philippi" },
  { name: "Callirrhoe", lat: 31.59574, lng: 35.55874, source: "Pleiades: 697677" },
  { name: "Cana", lat: 32.8222, lng: 35.30269, source: "OpenBible: Cana" },
  { name: "Capernaum", lat: 32.88111, lng: 35.575, source: "OpenBible: Capernaum" },
  { name: "Carthago", lat: 36.85306, lng: 10.32306, source: "Pleiades: 314921" },
  { name: "Carthago Nova", lat: 37.60279, lng: -0.98795, source: "Pleiades: 265849" },
  { name: "Chorazin", lat: 32.91139, lng: 35.56389, source: "OpenBible: Chorazin" },
  { name: "Corduba", lat: 37.88468, lng: -4.77917, source: "Pleiades: 256128" },
  { name: "Corinthus", lat: 37.90579, lng: 22.87874, source: "OpenBible: Corinth" },
  { name: "Cyrene", lat: 32.82095, lng: 21.85123, source: "OpenBible: Cyrene" },
  { name: "Damascus", lat: 33.51111, lng: 36.30639, source: "OpenBible: Damascus" },
  { name: "Dan", lat: 33.249, lng: 35.652, source: "OpenBible: Dan" },
  { name: "Dyrrachium", lat: 41.31634, lng: 19.44736, source: "Pleiades: 481818" },
  { name: "Ekron", lat: 31.7775, lng: 34.85194, source: "OpenBible: Ekron" },
  { name: "Emerita", lat: 38.91766, lng: -6.34103, source: "Pleiades: 256155" },
  { name: "Emesa", lat: 34.73766, lng: 36.71932, source: "Pleiades: 668261" },
  { name: "Emmaus", lat: 31.8393, lng: 34.98941, source: "Pleiades: 687891", note: "Emmaus Nicopolis; OpenBible's first choice is Qalunya, nearer Jerusalem" },
  { name: "En-gedi", lat: 31.45, lng: 35.38333, source: "OpenBible: Engedi" },
  { name: "Endor", lat: 32.64361, lng: 35.39022, source: "OpenBible: En-dor" },
  { name: "Ephesus", lat: 37.93912, lng: 27.3407, source: "OpenBible: Ephesus" },
  { name: "Ephraim", lat: 31.95444, lng: 35.30028, source: "OpenBible: Ephraim 1" },
  { name: "Gadara", lat: 32.656, lng: 35.67935, source: "OpenBible: Gadara" },
  { name: "Gades", lat: 36.52928, lng: -6.29312, source: "Pleiades: 256177" },
  { name: "Gamla", lat: 32.9014, lng: 35.73789, source: "Pleiades: 678146" },
  { name: "Gath-hepher", lat: 32.73806, lng: 35.31972, source: "OpenBible: Gath-hepher" },
  { name: "Gaza", lat: 31.504, lng: 34.4644, source: "OpenBible: Gaza" },
  { name: "Gerasa", lat: 32.27228, lng: 35.8914, source: "OpenBible: Gerasa" },
  { name: "Gergesa", lat: 32.82609, lng: 35.65038, source: "OpenBible: Gergesa" },
  { name: "Gezer", lat: 31.85917, lng: 34.91917, source: "OpenBible: Gezer" },
  { name: "Gibeon", lat: 31.84745, lng: 35.18335, source: "OpenBible: Gibeon" },
  { name: "Ginae", lat: 32.46185, lng: 35.30246, source: "Pleiades: 678163" },
  { name: "Gischala", lat: 33.02472, lng: 35.44831, source: "Pleiades: 678165" },
  { name: "Gophna", lat: 31.96226, lng: 35.21523, source: "Pleiades: 687910" },
  { name: "Gortyna", lat: 35.06211, lng: 24.94694, source: "Pleiades: 589796" },
  { name: "Hazor", lat: 33.01833, lng: 35.56917, source: "OpenBible: Hazor 1" },
  { name: "Hebron", lat: 31.52509, lng: 35.10222, source: "OpenBible: Hebron" },
  { name: "Heliopolis", lat: 34.00638, lng: 36.20385, source: "Pleiades: 678179" },
  { name: "Herodium", lat: 31.66567, lng: 35.24181, source: "Pleiades: 687916" },
  { name: "Hippos", lat: 32.77856, lng: 35.65982, source: "Pleiades: 678185" },
  { name: "Jamnia", lat: 31.87646, lng: 34.73842, source: "Pleiades: 687925" },
  { name: "Japhia", lat: 32.68702, lng: 35.27535, source: "OpenBible: Japhia" },
  { name: "Jericho", lat: 31.85187, lng: 35.43624, source: "OpenBible: Jericho 2", note: "New Testament Jericho at Tell el-Alayiq, not the older city at Tell es-Sultan" },
  { name: "Jerusalem", also: ["Hierosolyma"], lat: 31.77667, lng: 35.23417, source: "OpenBible: Jerusalem" },
  { name: "Jezreel", lat: 32.55785, lng: 35.32795, source: "OpenBible: Jezreel 2" },
  { name: "Joppa", lat: 32.05448, lng: 34.75304, source: "OpenBible: Joppa" },
  { name: "Jotapata", lat: 32.83227, lng: 35.27762, source: "Pleiades: 678201" },
  { name: "Kanatha", lat: 32.7542, lng: 36.61836, source: "Pleiades: 678082" },
  { name: "Kedesh", lat: 33.11164, lng: 35.52952, source: "OpenBible: Kedesh 1" },
  { name: "Kefar Hananya", lat: 32.91954, lng: 35.41469, source: "Pleiades: 678230" },
  { name: "Laodicea", lat: 35.51892, lng: 35.77663, source: "Pleiades: 668290" },
  { name: "Leptis Magna", lat: 32.63645, lng: 14.29709, source: "Pleiades: 344448" },
  { name: "Livias", lat: 31.83385, lng: 35.67251, source: "Pleiades: 697697" },
  { name: "Lugdunum", lat: 45.75887, lng: 4.81948, source: "Pleiades: 167717" },
  { name: "Lutetia", lat: 48.85441, lng: 2.34617, source: "Pleiades: 109126" },
  { name: "Lydda", lat: 31.95, lng: 34.9, source: "OpenBible: Lod" },
  { name: "Machaerus", lat: 31.56737, lng: 35.62411, source: "Pleiades: 697700" },
  { name: "Magdala", lat: 32.82707, lng: 35.51355, source: "OpenBible: Magdala" },
  { name: "Marisa", lat: 31.59296, lng: 34.89824, source: "OpenBible: Mareshah" },
  { name: "Masada", lat: 31.31636, lng: 35.35371, source: "Pleiades: 687968" },
  { name: "Massilia", lat: 43.29685, lng: 5.3825, source: "Pleiades: 148127" },
  { name: "Mediolanum", lat: 45.46375, lng: 9.18806, source: "Pleiades: 383706" },
  { name: "Megiddo", lat: 32.58528, lng: 35.18444, source: "OpenBible: Megiddo" },
  { name: "Memphis", lat: 29.8488, lng: 31.253, source: "OpenBible: Memphis" },
  { name: "Michmash", lat: 31.87282, lng: 35.27686, source: "OpenBible: Michmash" },
  { name: "Modein", lat: 31.9302, lng: 35.00015, source: "Pleiades: 687977" },
  { name: "Mogontiacum", lat: 49.99891, lng: 8.27387, source: "Pleiades: 109169" },
  { name: "Mt. Ebal", lat: 32.234, lng: 35.2733, source: "OpenBible: Mount Ebal" },
  { name: "Mt. Gerizim", lat: 32.19944, lng: 35.27278, source: "OpenBible: Mount Gerizim" },
  { name: "Mt. Nebo", lat: 31.76796, lng: 35.72568, source: "Pleiades: 697721", note: "Siyagha, the traditional summit; OpenBible's point is 2 km east of it" },
  { name: "Mt. of Olives", lat: 31.77795, lng: 35.24569, source: "OpenBible: Mount of Olives" },
  { name: "Nain", lat: 32.63069, lng: 35.35014, source: "OpenBible: Nain" },
  { name: "Narbo", lat: 43.18362, lng: 3.0042, source: "Pleiades: 246347" },
  { name: "Nazareth", lat: 32.70214, lng: 35.29769, source: "OpenBible: Nazareth" },
  { name: "Olisipo", lat: 38.70717, lng: -9.13551, source: "Pleiades: 256338" },
  { name: "Palmyra", lat: 34.55281, lng: 38.26487, source: "Pleiades: 668331" },
  { name: "Paphos", lat: 34.75567, lng: 32.40417, source: "OpenBible: Paphos" },
  { name: "Pella", lat: 32.4495, lng: 35.61492, source: "Pleiades: 678326" },
  { name: "Pelusium", lat: 31.04251, lng: 32.54614, source: "OpenBible: Pelusium" },
  { name: "Petra", lat: 30.32861, lng: 35.44194, source: "Wikipedia: Petra", note: "Pleiades' point for Petra lies 6 km west of the city" },
  { name: "Phasaelis", lat: 32.02751, lng: 35.44336, source: "Pleiades: 688003" },
  { name: "Philadelphia", lat: 31.95495, lng: 35.93462, source: "Pleiades: 697728" },
  { name: "Philippi", lat: 41.01207, lng: 24.28458, source: "OpenBible: Philippi" },
  { name: "Ptolemais", lat: 32.9214, lng: 35.0692, source: "OpenBible: Ptolemais" },
  { name: "Ramah", lat: 31.85434, lng: 35.23161, source: "OpenBible: Ramah 1" },
  { name: "Rhinocolura", lat: 31.11175, lng: 33.79693, source: "Pleiades: 688016" },
  { name: "Roma", lat: 41.8922, lng: 12.4852, source: "OpenBible: Rome" },
  { name: "Salamis", lat: 35.18494, lng: 33.90194, source: "OpenBible: Salamis" },
  { name: "Salona", lat: 43.53944, lng: 16.48306, source: "OpenBible: Salona" },
  { name: "Scythopolis", lat: 32.5037, lng: 35.50309, source: "Pleiades: 678378" },
  { name: "Sebaste", also: ["Samaria (Sebaste)"], lat: 32.27611, lng: 35.195, source: "OpenBible: Samaria 1" },
  { name: "Seleucia", lat: 36.124, lng: 35.922, source: "OpenBible: Seleucia" },
  { name: "Sepphoris", lat: 32.75315, lng: 35.27887, source: "Pleiades: 678387" },
  { name: "Shechem", lat: 32.21361, lng: 35.28194, source: "OpenBible: Shechem" },
  { name: "Shunem", lat: 32.60563, lng: 35.33431, source: "OpenBible: Shunem" },
  { name: "Sidon", lat: 33.56099, lng: 35.37194, source: "OpenBible: Sidon" },
  { name: "Sinope", lat: 42.02578, lng: 35.14304, source: "Pleiades: 857321" },
  { name: "Syracusae", lat: 37.06389, lng: 15.29306, source: "OpenBible: Syracuse" },
  { name: "Taanach", lat: 32.52153, lng: 35.21912, source: "OpenBible: Taanach" },
  { name: "Tarraco", lat: 41.11689, lng: 1.25834, source: "Pleiades: 246349" },
  { name: "Tarsus", lat: 36.91303, lng: 34.89206, source: "OpenBible: Tarsus" },
  { name: "Tekoa", lat: 31.63247, lng: 35.21048, source: "OpenBible: Tekoa" },
  { name: "Thamna", lat: 32.0086, lng: 35.10791, source: "Pleiades: 688040" },
  { name: "Thessalonica", lat: 40.63777, lng: 22.94577, source: "OpenBible: Thessalonica" },
  { name: "Tiberias", lat: 32.77361, lng: 35.54417, source: "OpenBible: Tiberias" },
  { name: "Tingis", lat: 35.78755, lng: -5.81023, source: "Pleiades: 275736" },
  { name: "Tyre", lat: 33.27083, lng: 35.19611, source: "OpenBible: Tyre" },
];

function placeKey(name) {
  return name.replace(/\?/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

const PLACES_BY_NAME = new Map(
  MAP_PLACES.flatMap((place) => [place.name, ...(place.also ?? [])].map((name) => [placeKey(name), place])),
);

/**
 * The place a map label names, matched without regard to case or a "?".
 * @param {string} name a label as the art draws it
 * @returns {{name: string, also?: string[], lat: number, lng: number, source: string, note?: string}|undefined}
 */
function findPlace(name) {
  return PLACES_BY_NAME.get(placeKey(name));
}

module.exports = { MAP_PLACES, findPlace };
