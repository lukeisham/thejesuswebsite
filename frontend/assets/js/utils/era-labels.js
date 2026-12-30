/**
 * The names of the eras. timeline/timeline-data.js and evidence-site-map.js
 * import them, so the Timeline and the evidence map head an era the same way.
 *
 * @module utils/era-labels
 */

/**
 * Mapping from timeline_era values to their display labels.
 *
 * A new era also needs an `--era-*` token in both variables.css files, an
 * `era--<kebab>` rule in each stylesheet that has them, a chip and a page in
 * frontend/evidence/timeline/, and the lists that setup/ARCHITECTURE/timeline.md
 * rows 9 and 16 name. Without them the era has no colour or no way in.
 *
 * @type {Object<string, string>}
 */
export const ERA_LABELS = {
  PreIncarnation: "Pre-Incarnation",
  OldTestament: "Old Testament",
  EarlyLife: "Early Life",
  Life: "Life",
  GalileeMinistry: "Galilean Ministry",
  JudeanMinistry: "Judean Ministry",
  PassionWeek: "Passion Week",
  "Post-Passion": "Post-Passion",
};
