// Re-export only — no logic here. See ARCHITECTURE/visual-placement.md, Cross-module behaviour.
/**
 * Admin timeline bridge.
 *
 * Publishes the eight timeline modules of frontend/assets/js/ — cluster-density,
 * cluster-placement, cluster-labels, cluster-label-layout, period-layout,
 * timeline-offsets, timeline-era-heading-placement and timeline-period-captions
 * — as the `window.Admin*`
 * globals that the classic admin scripts read: timeline-events.js (all of them),
 * timeline-axis.js (period layout), timeline-node-drag.js (offsets, density) and
 * timeline-node-bounds.js (offsets). The public renderer imports the same
 * modules, so a node dropped in the editor shows at the same spot on the
 * public timeline.
 *
 * Must load before those scripts (admin/diagrams/timeline.html).
 *
 * @module cluster-logic-bridge/timeline-bridge
 */

import { DENSITY_SPREAD, getClusterDensity } from "/assets/js/cluster-logic/cluster-density.js";
import { computeDotPositions } from "/assets/js/cluster-logic/cluster-placement.js";
import { computeLabelModes, DENSE_LABEL_SCALE } from "/assets/js/cluster-logic/cluster-labels.js";
import { DOT_CLEARANCE_PX, layoutLabelsBesideNodes, computeLeaderLine } from "/assets/js/cluster-logic/cluster-label-layout.js";
import { computePeriodLayout, periodCentre, isDensePeriod } from "/assets/js/cluster-logic/period-layout.js";
import { offsetXToPixels, pixelsToOffsetX, offsetYToPixels, pixelsToOffsetY, boxPixelsToCrossAxisPixels, crossAxisToTopPercent, topPercentToCrossAxis, clampToPeriod, clampDragOffsetX, clampOffsetY } from "/assets/js/cluster-logic/timeline-offsets.js";
import { computeEraBandLayout } from "/assets/js/timeline/timeline-era-heading-placement.js";
import { computePeriodCaptionLayout, PERIOD_LABELS } from "/assets/js/timeline/timeline-period-captions.js";

window.AdminTimelineClusterDensity = {
  DENSITY_SPREAD,
  getClusterDensity,
};

window.AdminTimelineClusterPlacement = { computeDotPositions };

window.AdminTimelineClusterLabels = { computeLabelModes, DENSE_LABEL_SCALE };

window.AdminTimelinePeriodLayout = {
  computePeriodLayout,
  periodCentre,
  isDensePeriod,
  clampToPeriod,
};

window.AdminTimelineClusterLabelLayout = {
  DOT_CLEARANCE_PX,
  layoutLabelsBesideNodes,
  computeLeaderLine,
};

window.AdminTimelineOffsets = {
  offsetXToPixels,
  pixelsToOffsetX,
  offsetYToPixels,
  pixelsToOffsetY,
  boxPixelsToCrossAxisPixels,
  crossAxisToTopPercent,
  topPercentToCrossAxis,
  clampDragOffsetX,
  clampOffsetY,
};

window.AdminTimelineEraHeadingPlacement = { computeEraBandLayout };

window.AdminTimelinePeriodCaptions = { computePeriodCaptionLayout, PERIOD_LABELS };
