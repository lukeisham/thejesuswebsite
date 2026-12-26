// The subcategories of an event record, in the order of A.T. Robertson, A Harmony
// of the Gospels (1922). routes/evidence.js refuses any other key. The
// event_group CHECK in database/schema.sql and GROUP_LABELS in
// admin/assets/js/admin-event-group-field.js hold the same keys
// (api/tests/guide-evidence-records.test.js). A new or renamed key needs a
// migration that rebuilds the CHECK.

const EVENT_GROUPS = [
    { key: "birth-and-childhood", title: "Birth and Childhood" },
    { key: "beginnings-of-ministry", title: "Beginnings of the Baptist’s and Christ’s Ministries" },
    { key: "great-galilean-ministry", title: "The Great Galilean Ministry" },
    { key: "training-of-the-twelve", title: "The Special Training of the Twelve" },
    { key: "later-judean-and-perean", title: "The Later Judean and Perean Ministries" },
    { key: "last-ministry-in-jerusalem", title: "The Last Public Ministry in Jerusalem" },
    { key: "in-the-shadow", title: "In the Shadow with Jesus" },
    { key: "arrest-trial-and-crucifixion", title: "Arrest, Trial, Crucifixion and Burial" },
    { key: "resurrection-and-ascension", title: "Resurrection, Appearances and Ascension" },
];

module.exports = { EVENT_GROUPS };
