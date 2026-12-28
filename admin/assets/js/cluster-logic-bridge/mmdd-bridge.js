// Re-export only — no logic here. See ARCHITECTURE/visual-placement.md, Cross-module behaviour.
/**
 * Admin MMDD bridge: publishes the public scene, which admin-mmdd-page.js hands
 * to admin-mmdd-canvas.js, so that the editor draws what a visitor sees.
 * admin/diagrams/mmdd.html loads it before the page script.
 *
 * @module cluster-logic-bridge/mmdd-bridge
 */

import { createStage } from "/assets/js/mmdd/scene/mmdd-stage.js";
import { project } from "/assets/js/mmdd/scene/mmdd-projection.js";
import { mountPanZoom } from "/assets/js/diagram-gestures/pan-zoom.js";

window.AdminMmddScene = { createStage, project, mountPanZoom };
