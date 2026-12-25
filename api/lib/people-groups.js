// The headings of the People list, in the order the page shows them.
// models/resource.model.js builds the headings from evidence.people_group, and
// routes/evidence.js refuses any other key. The people_group CHECK in
// database/schema.sql and GROUP_LABELS in
// admin/assets/js/admin-resource-lists-field.js hold the same keys
// (api/tests/guide-resource-records.test.js).

const PEOPLE_GROUPS = [
    { key: 'family-and-birth', title: 'Family and birth' },
    { key: 'twelve-and-followers', title: 'The Twelve and followers' },
    { key: 'healed', title: 'The healed' },
    { key: 'gentiles-and-samaritans', title: 'Gentiles and Samaritans' },
    { key: 'children-and-others', title: 'Children and others he met' },
    { key: 'rulers-priests-and-trial', title: 'Rulers, priests and the trial' },
];

module.exports = { PEOPLE_GROUPS };
