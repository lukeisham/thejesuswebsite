// Re-export only — no logic here. See ARCHITECTURE/visual-placement.md, Cross-module behaviour.
/**
 * The arbor editor's bridge to the public diagram's scripts.
 *
 * Publishes `computeEdgePath` from frontend/assets/js/cluster-logic/edge-path.js
 * as `window.AdminArborComputeEdgePath` for admin-arbor/arbor-edges.js. Both
 * that file and the public arbor-render.js pass `edge.waypoints`, so an edge
 * takes the same route in the editor and on the public page.
 *
 * Publishes `subheadingColumns` from frontend/assets/js/arbor/arbor-subheadings.js
 * as `window.AdminArborSubheadingColumns` for admin-arbor-subheadings.js.
 *
 * Must load before arbor-edges.js and admin-arbor-subheadings.js
 * (admin/diagrams/arbor.html).
 *
 * @module cluster-logic-bridge/edge-path-bridge
 */

import { computeEdgePath } from "/assets/js/cluster-logic/edge-path.js";
import { subheadingColumns } from "/assets/js/arbor/arbor-subheadings.js";

window.AdminArborComputeEdgePath = computeEdgePath;
window.AdminArborSubheadingColumns = subheadingColumns;
