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
// pleiades.stoa.org/places/<id>) for the rest. `note` gives the reason for
// any other choice. Ancient sites are spread over hundreds of metres, which
// is why the check allows 1 km.
//
// `pleiades` is the place's Pleiades page, the gazetteer's stable ID for it,
// or null where Pleiades has no entry; `pleiadesNote` then says so.
// `pleiadesMatch` is how sure the identification is: "sure" when Pleiades
// names the same place within 3 km of ours, "likely" when it names it under
// another name or a nearby point, "doubtful" when Pleiades itself marks it
// uncertain or gives only a rough point. map-areas.js holds the same for
// the regions, waters and hills the maps name.
//
// A new place on a map needs a row here in the same commit, or the check
// fails on it.

/** @typedef {{name: string, also?: string[], lat: number, lng: number, source: string, note?: string, pleiades: string|null, pleiadesMatch?: "sure"|"likely"|"doubtful", pleiadesNote?: string}} MapPlace */

/** @type {MapPlace[]} */
const MAP_PLACES = [
  { name: "Abel-beth-maachah", lat: 33.25805, lng: 35.58101, source: "OpenBible: Abel-beth-maacah", pleiades: null, pleiadesNote: "Pleiades has no entry for the Old Testament town" },
  { name: "Abila", lat: 32.68241, lng: 35.8689, source: "Pleiades: 677992", pleiades: "https://pleiades.stoa.org/places/677992", pleiadesMatch: "sure" },
  { name: "Achzib", lat: 33.04828, lng: 35.10265, source: "OpenBible: Achzib 2", pleiades: "https://pleiades.stoa.org/places/678128", pleiadesMatch: "sure", pleiadesNote: "Pleiades names it Ekdippa" },
  { name: "Acrabeta", lat: 32.12722, lng: 35.34285, source: "Pleiades: 687820", pleiades: "https://pleiades.stoa.org/places/687820", pleiadesMatch: "sure" },
  { name: "Adora", lat: 31.50658, lng: 35.02726, source: "Pleiades: 687810", pleiades: "https://pleiades.stoa.org/places/687810", pleiadesMatch: "sure" },
  { name: "Alexandria", lat: 31.1825, lng: 29.8965, source: "OpenBible: Alexandria", pleiades: "https://pleiades.stoa.org/places/727070", pleiadesMatch: "sure" },
  { name: "Alexandrium", lat: 32.0962, lng: 35.46177, source: "Pleiades: 688023", pleiades: "https://pleiades.stoa.org/places/688023", pleiadesMatch: "sure" },
  { name: "Amathus", lat: 32.28122, lng: 35.61637, source: "Pleiades: 678015", note: "Pleiades marks this identification uncertain", pleiades: "https://pleiades.stoa.org/places/678015", pleiadesMatch: "doubtful" },
  { name: "Ancyra", lat: 39.94379, lng: 32.85933, source: "Pleiades: 619103", pleiades: "https://pleiades.stoa.org/places/619103", pleiadesMatch: "sure" },
  { name: "Antioch", also: ["Antiochia"], lat: 36.20066, lng: 36.16532, source: "Pleiades: 658381", note: "The DARE point on the ancient walled city; OpenBible's point is 2.7 km north of it", pleiades: "https://pleiades.stoa.org/places/658381", pleiadesMatch: "sure" },
  { name: "Antipatris", lat: 32.10524, lng: 34.93097, source: "Pleiades: 687996", pleiades: "https://pleiades.stoa.org/places/687996", pleiadesMatch: "sure" },
  { name: "Apollonia", lat: 32.1964, lng: 34.81076, source: "Pleiades: 678025", pleiades: "https://pleiades.stoa.org/places/678025", pleiadesMatch: "sure" },
  { name: "Aquileia", lat: 45.76963, lng: 13.37095, source: "Pleiades: 187290", pleiades: "https://pleiades.stoa.org/places/187290", pleiadesMatch: "sure" },
  { name: "Arbela", lat: 32.81514, lng: 35.48381, source: "OpenBible: Arbela", pleiades: "https://pleiades.stoa.org/places/678029", pleiadesMatch: "sure" },
  { name: "Archelais", lat: 31.96941, lng: 35.47298, source: "Pleiades: 687831", pleiades: "https://pleiades.stoa.org/places/687831", pleiadesMatch: "sure" },
  { name: "Arimathea", lat: 32.02806, lng: 35.01944, source: "OpenBible: Arimathea", pleiades: "https://pleiades.stoa.org/places/688014", pleiadesMatch: "sure", pleiadesNote: "Pleiades: Ramathaim/Arimathaia" },
  { name: "Ashkelon", also: ["Ascalon"], lat: 31.66389, lng: 34.54583, source: "OpenBible: Ashkelon", pleiades: "https://pleiades.stoa.org/places/687839", pleiadesMatch: "sure" },
  { name: "Athenae", lat: 37.97185, lng: 23.72674, source: "OpenBible: Athens", pleiades: "https://pleiades.stoa.org/places/579885", pleiadesMatch: "sure" },
  { name: "Azotus", lat: 31.7572, lng: 34.6578, source: "OpenBible: Ashdod", pleiades: "https://pleiades.stoa.org/places/687838", pleiadesMatch: "sure" },
  { name: "Beersheba", lat: 31.24472, lng: 34.84083, source: "OpenBible: Beersheba 1", pleiades: "https://pleiades.stoa.org/places/687846", pleiadesMatch: "sure" },
  { name: "Berytus", lat: 33.89859, lng: 35.51124, source: "Pleiades: 678060", pleiades: "https://pleiades.stoa.org/places/678060", pleiadesMatch: "sure" },
  { name: "Beth-horon", lat: 31.88583, lng: 35.11417, source: "OpenBible: Beit Ur al Fauqa", note: "Upper Beth-horon, on the ridge road; the Pleiades point is 1.1 km from the village", pleiades: "https://pleiades.stoa.org/places/687857", pleiadesMatch: "sure" },
  { name: "Beth-nimrah", lat: 31.90911, lng: 35.63872, source: "OpenBible: Beth-nimrah", pleiades: "https://pleiades.stoa.org/places/697642", pleiadesMatch: "likely", pleiadesNote: "Pleiades: Bethennabris, the same town under its Greek name; its point is 3 km from ours" },
  { name: "Beth-zur", lat: 31.58938, lng: 35.09416, source: "OpenBible: Beth-zur", pleiades: "https://pleiades.stoa.org/places/687859", pleiadesMatch: "sure" },
  { name: "Bethany", lat: 31.77166, lng: 35.2559, source: "OpenBible: Bethany 1", pleiades: "https://pleiades.stoa.org/places/156668177", pleiadesMatch: "sure" },
  { name: "Bethany beyond the Jordan", lat: 31.83722, lng: 35.55028, source: "Wikipedia: Al-Maghtas", note: "The modern baptism site; the ancient one is disputed", pleiades: null, pleiadesNote: "No Pleiades page is confirmed for it" },
  { name: "Bethphage", lat: 31.7772, lng: 35.2508, source: "Wikipedia: Bethphage", note: "The traditional site at at-Tur; some place it at Abu Dis", pleiades: null, pleiadesNote: "No Pleiades page is confirmed for it" },
  { name: "Bethel", lat: 31.92278, lng: 35.24139, source: "OpenBible: Bethel 1", pleiades: "https://pleiades.stoa.org/places/260940008", pleiadesMatch: "likely", pleiadesNote: "Pleiades files it under the modern village, Beitin" },
  { name: "Bethlehem", lat: 31.70431, lng: 35.20764, source: "OpenBible: Bethlehem 1", pleiades: "https://pleiades.stoa.org/places/687856", pleiadesMatch: "sure" },
  { name: "Bethsaida", lat: 32.91038, lng: 35.63096, source: "OpenBible: Bethsaida 1", pleiades: "https://pleiades.stoa.org/places/678065", pleiadesMatch: "likely", pleiadesNote: "Pleiades follows a source that marks Bethsaida uncertain, and its point is 2 km from the et-Tell site" },
  { name: "Bostra", lat: 32.52045, lng: 36.4813, source: "Pleiades: 678073", pleiades: "https://pleiades.stoa.org/places/678073", pleiadesMatch: "sure" },
  { name: "Brundisium", lat: 40.63866, lng: 17.94291, source: "Pleiades: 442509", pleiades: "https://pleiades.stoa.org/places/442509", pleiadesMatch: "sure" },
  { name: "Burdigala", lat: 44.8372, lng: -0.57653, source: "Pleiades: 138248", pleiades: "https://pleiades.stoa.org/places/138248", pleiadesMatch: "sure" },
  { name: "Byzantium", lat: 41.0059, lng: 28.97388, source: "Pleiades: 520985", pleiades: "https://pleiades.stoa.org/places/520985", pleiadesMatch: "sure" },
  { name: "Cabul", lat: 32.86833, lng: 35.21139, source: "OpenBible: Cabul 1", pleiades: "https://pleiades.stoa.org/places/500223767", pleiadesMatch: "doubtful", pleiadesNote: "Pleiades' entry is a rough grid point 14 km from the site" },
  { name: "Caesarea", lat: 32.5, lng: 34.89167, source: "OpenBible: Caesarea", pleiades: "https://pleiades.stoa.org/places/678401", pleiadesMatch: "sure" },
  { name: "Caesarea Philippi", lat: 33.24611, lng: 35.69333, source: "OpenBible: Caesarea Philippi", pleiades: "https://pleiades.stoa.org/places/678324", pleiadesMatch: "sure" },
  { name: "Callirrhoe", lat: 31.59574, lng: 35.55874, source: "Pleiades: 697677", pleiades: "https://pleiades.stoa.org/places/697677", pleiadesMatch: "sure" },
  { name: "Cana", lat: 32.8222, lng: 35.30269, source: "OpenBible: Cana", pleiades: "https://pleiades.stoa.org/places/678220", pleiadesMatch: "doubtful", pleiadesNote: "Pleiades marks this Kana uncertain and gives only a rough point" },
  { name: "Capernaum", lat: 32.88111, lng: 35.575, source: "OpenBible: Capernaum", pleiades: "https://pleiades.stoa.org/places/678231", pleiadesMatch: "sure" },
  { name: "Carthago", lat: 36.85306, lng: 10.32306, source: "Pleiades: 314921", pleiades: "https://pleiades.stoa.org/places/314921", pleiadesMatch: "sure" },
  { name: "Carthago Nova", lat: 37.60279, lng: -0.98795, source: "Pleiades: 265849", pleiades: "https://pleiades.stoa.org/places/265849", pleiadesMatch: "sure" },
  { name: "Chorazin", lat: 32.91139, lng: 35.56389, source: "OpenBible: Chorazin", pleiades: "https://pleiades.stoa.org/places/678091", pleiadesMatch: "sure" },
  { name: "Corduba", lat: 37.88468, lng: -4.77917, source: "Pleiades: 256128", pleiades: "https://pleiades.stoa.org/places/256128", pleiadesMatch: "sure" },
  { name: "Corinthus", lat: 37.90579, lng: 22.87874, source: "OpenBible: Corinth", pleiades: "https://pleiades.stoa.org/places/570182", pleiadesMatch: "sure" },
  { name: "Cyrene", lat: 32.82095, lng: 21.85123, source: "OpenBible: Cyrene", pleiades: "https://pleiades.stoa.org/places/373778", pleiadesMatch: "sure" },
  { name: "Damascus", lat: 33.51111, lng: 36.30639, source: "OpenBible: Damascus", pleiades: "https://pleiades.stoa.org/places/678106", pleiadesMatch: "sure" },
  { name: "Dan", lat: 33.249, lng: 35.652, source: "OpenBible: Dan", pleiades: "https://pleiades.stoa.org/places/678109", pleiadesMatch: "sure" },
  { name: "Dibon", lat: 31.50224, lng: 35.77657, source: "OpenBible: Dibon 1", pleiades: "https://pleiades.stoa.org/places/697654", pleiadesMatch: "sure" },
  { name: "Dyrrachium", lat: 41.31634, lng: 19.44736, source: "Pleiades: 481818", pleiades: "https://pleiades.stoa.org/places/481818", pleiadesMatch: "sure" },
  { name: "Ekron", lat: 31.7775, lng: 34.85194, source: "OpenBible: Ekron", pleiades: "https://pleiades.stoa.org/places/687888", pleiadesMatch: "sure" },
  { name: "Emerita", lat: 38.91766, lng: -6.34103, source: "Pleiades: 256155", pleiades: "https://pleiades.stoa.org/places/256155", pleiadesMatch: "sure" },
  { name: "Emesa", lat: 34.73766, lng: 36.71932, source: "Pleiades: 668261", pleiades: "https://pleiades.stoa.org/places/668261", pleiadesMatch: "sure" },
  { name: "Emmaus", lat: 31.8393, lng: 34.98941, source: "Pleiades: 687891", note: "Emmaus Nicopolis; OpenBible's first choice is Qalunya, nearer Jerusalem", pleiades: "https://pleiades.stoa.org/places/687891", pleiadesMatch: "sure" },
  { name: "En-gedi", lat: 31.46147, lng: 35.3925, source: "Wikipedia: he:בית הכנסת העתיק בעין גדי", note: "The ancient village beside Tel Goren; OpenBible's is a rounded point for the oasis", pleiades: "https://pleiades.stoa.org/places/687893", pleiadesMatch: "sure" },
  { name: "Endor", lat: 32.64361, lng: 35.39022, source: "OpenBible: En-dor", pleiades: null, pleiadesNote: "Pleiades has no entry for the town" },
  { name: "Ephesus", lat: 37.93912, lng: 27.3407, source: "OpenBible: Ephesus", pleiades: "https://pleiades.stoa.org/places/599612", pleiadesMatch: "sure" },
  { name: "Ephraim", lat: 31.95444, lng: 35.30028, source: "OpenBible: Ephraim 1", pleiades: "https://pleiades.stoa.org/places/687896", pleiadesMatch: "sure" },
  { name: "Gadara", lat: 32.656, lng: 35.67935, source: "OpenBible: Gadara", pleiades: "https://pleiades.stoa.org/places/678142", pleiadesMatch: "sure" },
  { name: "Gades", lat: 36.52928, lng: -6.29312, source: "Pleiades: 256177", pleiades: "https://pleiades.stoa.org/places/256177", pleiadesMatch: "sure" },
  { name: "Gadora", lat: 32.02234, lng: 35.71699, source: "Pleiades: 697665", note: "Josephus' Gadara of Perea, its chief town, not the Gadara of the Decapolis; the site near es-Salt is not certain", pleiades: "https://pleiades.stoa.org/places/697665", pleiadesMatch: "likely", pleiadesNote: "Pleiades names it Gadara" },
  { name: "Gamla", lat: 32.9014, lng: 35.73789, source: "Pleiades: 678146", pleiades: "https://pleiades.stoa.org/places/678146", pleiadesMatch: "sure" },
  { name: "Gath-hepher", lat: 32.73806, lng: 35.31972, source: "OpenBible: Gath-hepher", pleiades: null, pleiadesNote: "Pleiades has no entry for the town" },
  { name: "Gaza", lat: 31.504, lng: 34.4644, source: "OpenBible: Gaza", pleiades: "https://pleiades.stoa.org/places/687902", pleiadesMatch: "sure" },
  { name: "Gerasa", lat: 32.27228, lng: 35.8914, source: "OpenBible: Gerasa", pleiades: "https://pleiades.stoa.org/places/678158", pleiadesMatch: "sure" },
  { name: "Gergesa", lat: 32.82609, lng: 35.65038, source: "OpenBible: Gergesa", pleiades: "https://pleiades.stoa.org/places/678093", pleiadesMatch: "likely", pleiadesNote: "Pleiades: Chorsia (Kursi), the traditional site of Gergesa" },
  { name: "Gezer", lat: 31.85917, lng: 34.91917, source: "OpenBible: Gezer", pleiades: "https://pleiades.stoa.org/places/687904", pleiadesMatch: "sure" },
  { name: "Gibeon", lat: 31.84745, lng: 35.18335, source: "OpenBible: Gibeon", pleiades: "https://pleiades.stoa.org/places/687900", pleiadesMatch: "sure" },
  { name: "Ginae", lat: 32.46185, lng: 35.30246, source: "Pleiades: 678163", pleiades: "https://pleiades.stoa.org/places/678163", pleiadesMatch: "sure" },
  { name: "Gischala", lat: 33.02472, lng: 35.44831, source: "Pleiades: 678165", pleiades: "https://pleiades.stoa.org/places/678165", pleiadesMatch: "sure" },
  { name: "Gophna", lat: 31.96226, lng: 35.21523, source: "Pleiades: 687910", pleiades: "https://pleiades.stoa.org/places/687910", pleiadesMatch: "sure" },
  { name: "Gortyna", lat: 35.06211, lng: 24.94694, source: "Pleiades: 589796", pleiades: "https://pleiades.stoa.org/places/589796", pleiadesMatch: "sure" },
  { name: "Hazor", lat: 33.01833, lng: 35.56917, source: "OpenBible: Hazor 1", pleiades: "https://pleiades.stoa.org/places/779967430", pleiadesMatch: "sure" },
  { name: "Hebron", lat: 31.52509, lng: 35.10222, source: "OpenBible: Hebron", pleiades: "https://pleiades.stoa.org/places/687915", pleiadesMatch: "sure" },
  { name: "Heliopolis", lat: 34.00638, lng: 36.20385, source: "Pleiades: 678179", pleiades: "https://pleiades.stoa.org/places/678179", pleiadesMatch: "sure" },
  { name: "Herodium", lat: 31.66567, lng: 35.24181, source: "Pleiades: 687916", pleiades: "https://pleiades.stoa.org/places/687916", pleiadesMatch: "sure" },
  { name: "Heshbon", also: ["Esbus"], lat: 31.80081, lng: 35.80906, source: "OpenBible: Heshbon", note: "Tell Hesban, OpenBible's first choice; the Pleiades point is 1.7 km south-west", pleiades: "https://pleiades.stoa.org/places/697662", pleiadesMatch: "sure", pleiadesNote: "Pleiades names it Esbous" },
  { name: "Hippos", lat: 32.77856, lng: 35.65982, source: "Pleiades: 678185", pleiades: "https://pleiades.stoa.org/places/678185", pleiadesMatch: "sure" },
  { name: "Jamnia", lat: 31.87646, lng: 34.73842, source: "Pleiades: 687925", pleiades: "https://pleiades.stoa.org/places/687925", pleiadesMatch: "sure" },
  { name: "Japhia", lat: 32.68702, lng: 35.27535, source: "OpenBible: Japhia", pleiades: null, pleiadesNote: "Pleiades has no entry for the village" },
  { name: "Jericho", lat: 31.85187, lng: 35.43624, source: "OpenBible: Jericho 2", note: "New Testament Jericho at Tell el-Alayiq, not the older city at Tell es-Sultan", pleiades: "https://pleiades.stoa.org/places/687917", pleiadesMatch: "likely", pleiadesNote: "Pleiades' point is the older city at Tell es-Sultan, 2 km from New Testament Jericho" },
  { name: "Jerusalem", also: ["Hierosolyma"], lat: 31.77667, lng: 35.23417, source: "OpenBible: Jerusalem", pleiades: "https://pleiades.stoa.org/places/687928", pleiadesMatch: "sure" },
  { name: "Jezreel", lat: 32.55785, lng: 35.32795, source: "OpenBible: Jezreel 2", pleiades: "https://pleiades.stoa.org/places/678197", pleiadesMatch: "sure" },
  { name: "Joppa", lat: 32.05448, lng: 34.75304, source: "OpenBible: Joppa", pleiades: "https://pleiades.stoa.org/places/687931", pleiadesMatch: "sure" },
  { name: "Jotapata", lat: 32.83227, lng: 35.27762, source: "Pleiades: 678201", pleiades: "https://pleiades.stoa.org/places/678201", pleiadesMatch: "sure" },
  { name: "Kanatha", lat: 32.7542, lng: 36.61836, source: "Pleiades: 678082", pleiades: "https://pleiades.stoa.org/places/678082", pleiadesMatch: "sure" },
  { name: "Kedesh", lat: 33.11164, lng: 35.52952, source: "OpenBible: Kedesh 1", pleiades: "https://pleiades.stoa.org/places/678215", pleiadesMatch: "sure", pleiadesNote: "Pleiades names it Kadasa" },
  { name: "Kefar Hananya", lat: 32.91954, lng: 35.41469, source: "Pleiades: 678230", pleiades: "https://pleiades.stoa.org/places/678230", pleiadesMatch: "sure" },
  { name: "Laodicea", lat: 35.51892, lng: 35.77663, source: "Pleiades: 668290", pleiades: "https://pleiades.stoa.org/places/668290", pleiadesMatch: "sure" },
  { name: "Leptis Magna", lat: 32.63645, lng: 14.29709, source: "Pleiades: 344448", pleiades: "https://pleiades.stoa.org/places/344448", pleiadesMatch: "sure" },
  { name: "Livias", lat: 31.82556, lng: 35.64444, source: "OpenBible: Tall er Rama", note: "The traditional town site; the Pleiades point is 2.8 km east, and Tall el-Hammam is also proposed", pleiades: "https://pleiades.stoa.org/places/697697", pleiadesMatch: "sure" },
  { name: "Lugdunum", lat: 45.75887, lng: 4.81948, source: "Pleiades: 167717", pleiades: "https://pleiades.stoa.org/places/167717", pleiadesMatch: "sure" },
  { name: "Lutetia", lat: 48.85441, lng: 2.34617, source: "Pleiades: 109126", pleiades: "https://pleiades.stoa.org/places/109126", pleiadesMatch: "sure" },
  { name: "Lydda", lat: 31.95091, lng: 34.89307, source: "Pleiades: 687953", note: "The DARE point on the old town; OpenBible's is a rounded city point", pleiades: "https://pleiades.stoa.org/places/687953", pleiadesMatch: "sure" },
  { name: "Machaerus", lat: 31.56737, lng: 35.62411, source: "Pleiades: 697700", pleiades: "https://pleiades.stoa.org/places/697700", pleiadesMatch: "sure" },
  { name: "Magdala", lat: 32.82707, lng: 35.51355, source: "OpenBible: Magdala", pleiades: "https://pleiades.stoa.org/places/678272", pleiadesMatch: "sure", pleiadesNote: "Pleiades: Magdala/Taricheai" },
  { name: "Marisa", lat: 31.59296, lng: 34.89824, source: "OpenBible: Mareshah", pleiades: "https://pleiades.stoa.org/places/687966", pleiadesMatch: "sure" },
  { name: "Masada", lat: 31.31636, lng: 35.35371, source: "Pleiades: 687968", pleiades: "https://pleiades.stoa.org/places/687968", pleiadesMatch: "sure" },
  { name: "Massilia", lat: 43.29685, lng: 5.3825, source: "Pleiades: 148127", pleiades: "https://pleiades.stoa.org/places/148127", pleiadesMatch: "sure" },
  { name: "Medeba", lat: 31.71611, lng: 35.79548, source: "OpenBible: Medeba", pleiades: "https://pleiades.stoa.org/places/697701", pleiadesMatch: "sure", pleiadesNote: "Pleiades names it Madaba" },
  { name: "Mediolanum", lat: 45.46375, lng: 9.18806, source: "Pleiades: 383706", pleiades: "https://pleiades.stoa.org/places/383706", pleiadesMatch: "sure" },
  { name: "Megiddo", lat: 32.58528, lng: 35.18444, source: "OpenBible: Megiddo", pleiades: "https://pleiades.stoa.org/places/26356565", pleiadesMatch: "sure" },
  { name: "Memphis", lat: 29.8488, lng: 31.253, source: "OpenBible: Memphis", pleiades: "https://pleiades.stoa.org/places/736963", pleiadesMatch: "sure" },
  { name: "Michmash", lat: 31.87282, lng: 35.27686, source: "OpenBible: Michmash", pleiades: "https://pleiades.stoa.org/places/687957", pleiadesMatch: "sure" },
  { name: "Modein", lat: 31.9302, lng: 35.00015, source: "Pleiades: 687977", pleiades: "https://pleiades.stoa.org/places/687977", pleiadesMatch: "sure" },
  { name: "Mogontiacum", lat: 49.99891, lng: 8.27387, source: "Pleiades: 109169", pleiades: "https://pleiades.stoa.org/places/109169", pleiadesMatch: "sure" },
  { name: "Mt. Ebal", lat: 32.234, lng: 35.2733, source: "OpenBible: Mount Ebal", pleiades: "https://pleiades.stoa.org/places/296331453", pleiadesMatch: "sure" },
  { name: "Mt. Gerizim", lat: 32.19944, lng: 35.27278, source: "OpenBible: Mount Gerizim", pleiades: "https://pleiades.stoa.org/places/678147", pleiadesMatch: "sure" },
  { name: "Mt. Nebo", lat: 31.76796, lng: 35.72568, source: "Pleiades: 697721", note: "Siyagha, the traditional summit; OpenBible's point is 2 km east of it", pleiades: "https://pleiades.stoa.org/places/563265622", pleiadesMatch: "sure" },
  { name: "Mt. of Olives", lat: 31.77918, lng: 35.24767, source: "Ordnance Survey of Jerusalem (1864–65): summit, 2664.8 ft", note: "The summit; OpenBible's point is 230 m west-south-west of it, on the slope above the Kidron", pleiades: null, pleiadesNote: "Pleiades has no entry for the hill" },
  { name: "Nain", lat: 32.63069, lng: 35.35014, source: "OpenBible: Nain", pleiades: null, pleiadesNote: "Pleiades has no entry for the village" },
  { name: "Narbo", lat: 43.18362, lng: 3.0042, source: "Pleiades: 246347", pleiades: "https://pleiades.stoa.org/places/246347", pleiadesMatch: "sure" },
  { name: "Nazareth", lat: 32.70214, lng: 35.29769, source: "OpenBible: Nazareth", pleiades: "https://pleiades.stoa.org/places/678299", pleiadesMatch: "sure" },
  { name: "Olisipo", lat: 38.70717, lng: -9.13551, source: "Pleiades: 256338", pleiades: "https://pleiades.stoa.org/places/256338", pleiadesMatch: "sure" },
  { name: "Palmyra", lat: 34.55281, lng: 38.26487, source: "Pleiades: 668331", pleiades: "https://pleiades.stoa.org/places/668331", pleiadesMatch: "sure" },
  { name: "Paphos", lat: 34.75567, lng: 32.40417, source: "OpenBible: Paphos", pleiades: "https://pleiades.stoa.org/places/707586", pleiadesMatch: "sure" },
  { name: "Pella", lat: 32.4495, lng: 35.61492, source: "Pleiades: 678326", pleiades: "https://pleiades.stoa.org/places/678326", pleiadesMatch: "sure" },
  { name: "Pelusium", lat: 31.04251, lng: 32.54614, source: "OpenBible: Pelusium", pleiades: "https://pleiades.stoa.org/places/727192", pleiadesMatch: "sure" },
  { name: "Petra", lat: 30.32861, lng: 35.44194, source: "Wikipedia: Petra", note: "Pleiades' point for Petra lies 6 km west of the city", pleiades: "https://pleiades.stoa.org/places/697725", pleiadesMatch: "likely" },
  { name: "Phasaelis", lat: 32.02751, lng: 35.44336, source: "Pleiades: 688003", pleiades: "https://pleiades.stoa.org/places/688003", pleiadesMatch: "sure" },
  { name: "Philadelphia", lat: 31.95495, lng: 35.93462, source: "Pleiades: 697728", pleiades: "https://pleiades.stoa.org/places/697728", pleiadesMatch: "sure" },
  { name: "Philippi", lat: 41.01207, lng: 24.28458, source: "OpenBible: Philippi", pleiades: "https://pleiades.stoa.org/places/501482", pleiadesMatch: "sure" },
  { name: "Ptolemais", lat: 32.9214, lng: 35.0692, source: "OpenBible: Ptolemais", pleiades: "https://pleiades.stoa.org/places/678010", pleiadesMatch: "sure" },
  { name: "Ramah", lat: 31.85434, lng: 35.23161, source: "OpenBible: Ramah 1", pleiades: null, pleiadesNote: "Pleiades has no entry for the town" },
  { name: "Rhinocolura", lat: 31.11175, lng: 33.79693, source: "Pleiades: 688016", pleiades: "https://pleiades.stoa.org/places/688016", pleiadesMatch: "sure" },
  { name: "Roma", lat: 41.8922, lng: 12.4852, source: "OpenBible: Rome", pleiades: "https://pleiades.stoa.org/places/423025", pleiadesMatch: "sure" },
  { name: "Salamis", lat: 35.18494, lng: 33.90194, source: "OpenBible: Salamis", pleiades: "https://pleiades.stoa.org/places/707617", pleiadesMatch: "sure" },
  { name: "Salona", lat: 43.53944, lng: 16.48306, source: "OpenBible: Salona", pleiades: "https://pleiades.stoa.org/places/197488", pleiadesMatch: "sure" },
  { name: "Scythopolis", lat: 32.5037, lng: 35.50309, source: "Pleiades: 678378", pleiades: "https://pleiades.stoa.org/places/678378", pleiadesMatch: "sure" },
  { name: "Sebaste", also: ["Samaria (Sebaste)"], lat: 32.27611, lng: 35.195, source: "OpenBible: Samaria 1", pleiades: "https://pleiades.stoa.org/places/678370", pleiadesMatch: "sure" },
  { name: "Seleucia", lat: 36.124, lng: 35.922, source: "OpenBible: Seleucia", pleiades: "https://pleiades.stoa.org/places/658483", pleiadesMatch: "sure" },
  { name: "Sepphoris", lat: 32.75315, lng: 35.27887, source: "Pleiades: 678387", pleiades: "https://pleiades.stoa.org/places/678387", pleiadesMatch: "sure" },
  { name: "Shechem", lat: 32.21361, lng: 35.28194, source: "OpenBible: Shechem", pleiades: "https://pleiades.stoa.org/places/678403", pleiadesMatch: "sure" },
  { name: "Sychar", lat: 32.21986, lng: 35.29744, source: "Wikipedia: Askar Camp", note: "The village of Askar, the usual identification; some read Shechem", pleiades: null, pleiadesNote: "No Pleiades page is confirmed for it" },
  { name: "Shunem", lat: 32.60563, lng: 35.33431, source: "OpenBible: Shunem", pleiades: null, pleiadesNote: "Pleiades has no entry for the village" },
  { name: "Sidon", lat: 33.56099, lng: 35.37194, source: "OpenBible: Sidon", pleiades: "https://pleiades.stoa.org/places/678393", pleiadesMatch: "sure" },
  { name: "Sinope", lat: 42.02578, lng: 35.14304, source: "Pleiades: 857321", pleiades: "https://pleiades.stoa.org/places/857321", pleiadesMatch: "sure" },
  { name: "Syracusae", lat: 37.06389, lng: 15.29306, source: "OpenBible: Syracuse", pleiades: "https://pleiades.stoa.org/places/462503", pleiadesMatch: "sure" },
  { name: "Taanach", lat: 32.52153, lng: 35.21912, source: "OpenBible: Taanach", pleiades: "https://pleiades.stoa.org/places/678418", pleiadesMatch: "sure" },
  { name: "Tarraco", lat: 41.11689, lng: 1.25834, source: "Pleiades: 246349", pleiades: "https://pleiades.stoa.org/places/246349", pleiadesMatch: "sure" },
  { name: "Tarsus", lat: 36.91303, lng: 34.89206, source: "OpenBible: Tarsus", pleiades: "https://pleiades.stoa.org/places/648789", pleiadesMatch: "sure" },
  { name: "Tekoa", lat: 31.63247, lng: 35.21048, source: "OpenBible: Tekoa", pleiades: "https://pleiades.stoa.org/places/688041", pleiadesMatch: "sure" },
  { name: "Thamna", lat: 32.0086, lng: 35.10791, source: "Pleiades: 688040", pleiades: "https://pleiades.stoa.org/places/688040", pleiadesMatch: "sure" },
  { name: "Thessalonica", lat: 40.63777, lng: 22.94577, source: "OpenBible: Thessalonica", pleiades: "https://pleiades.stoa.org/places/491741", pleiadesMatch: "sure" },
  { name: "Tiberias", lat: 32.77361, lng: 35.54417, source: "OpenBible: Tiberias", pleiades: "https://pleiades.stoa.org/places/678431", pleiadesMatch: "sure" },
  { name: "Tingis", lat: 35.78755, lng: -5.81023, source: "Pleiades: 275736", pleiades: "https://pleiades.stoa.org/places/275736", pleiadesMatch: "sure" },
  { name: "Tyre", lat: 33.27083, lng: 35.19611, source: "OpenBible: Tyre", pleiades: "https://pleiades.stoa.org/places/678437", pleiadesMatch: "sure" },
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
 * @returns {MapPlace|undefined}
 */
function findPlace(name) {
  return PLACES_BY_NAME.get(placeKey(name));
}

module.exports = { MAP_PLACES, findPlace };
