// Re-export only — no logic here. See ARCHITECTURE/visual-placement.md, Cross-module behaviour.
/**
 * Admin timeline bridge.
 *
 * Publishes the timeline modules of frontend/assets/js/ — cluster-density,
 * manual-placement, event-squares, period-layout, timeline-offsets,
 * timeline-era-heading-placement, timeline-period-captions, timeline-dates,
 * timeline-dot-category, utils/format and diagram-gestures/pan-zoom —
 * as the `window.Admin*` globals that the classic admin scripts read:
 * timeline-events.js, timeline-axis.js (period layout), timeline-zoom.js (pan and zoom), timeline-node-drag.js
 * (offsets, density), timeline-node-bounds.js (offsets) and
 * timeline-tooltip.js (verse format). The public renderer imports the same
 * modules, so a node dropped in the editor shows at the same spot on the
 * public timeline.
 *
 * Must load before those scripts (admin/diagrams/timeline.html).
 *
 * @module cluster-logic-bridge/timeline-bridge
 */

import { DENSITY_SPREAD, getClusterDensity } from "/assets/js/cluster-logic/cluster-density.js";
import { placeNode } from "/assets/js/cluster-logic/manual-placement.js";
import { sizeEventSquares } from "/assets/js/cluster-logic/event-squares.js";
import { computePeriodLayout, periodCentre } from "/assets/js/cluster-logic/period-layout.js";
import { offsetXToPixels, pixelsToOffsetX, offsetYToPixels, pixelsToOffsetY, boxPixelsToCrossAxisPixels, crossAxisToTopPercent, topPercentToCrossAxis, clampToPeriod, clampDragOffsetX, clampOffsetY } from "/assets/js/cluster-logic/timeline-offsets.js";
import { computeEraBandLayout } from "/assets/js/timeline/timeline-era-heading-placement.js";
import { computePeriodCaptionLayout, PERIOD_LABELS } from "/assets/js/timeline/timeline-period-captions.js";
import { ERA_DATES, PERIOD_DATES } from "/assets/js/timeline/timeline-dates.js";
import { dotCategoryClass } from "/assets/js/timeline/timeline-dot-category.js";
import { mountPanZoom } from "/assets/js/diagram-gestures/pan-zoom.js";
import { formatVerse } from "/assets/js/utils/format.js";

window.AdminTimelineClusterDensity = {
  DENSITY_SPREAD,
  getClusterDensity,
};

window.AdminTimelinePlacement = { placeNode };

window.AdminTimelineEventSquares = { sizeEventSquares };

window.AdminTimelinePeriodLayout = {
  computePeriodLayout,
  periodCentre,
  clampToPeriod,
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

window.AdminTimelineDates = { ERA_DATES, PERIOD_DATES };

window.AdminTimelineDotCategory = { dotCategoryClass };

window.AdminTimelinePanZoom = { mountPanZoom };

window.AdminTimelineText = { formatVerse };
