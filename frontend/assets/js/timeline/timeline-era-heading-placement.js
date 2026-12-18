/**
 * Timeline era heading placement module.
 *
 * Pure, DOM-free layout of the era headings. It takes the period layout
 * (cluster-logic/period-layout.js), because periods differ in width. The
 * admin editor reaches `computeEraBandLayout` through
 * admin/assets/js/cluster-logic-bridge/timeline-bridge.js, which loads this
 * file as an ES module, so every import here must resolve under /assets/js/
 * too.
 *
 * Headings sit in a reserved band above the dots, in screen pixels, in up
 * to three lanes. A heading that is wider than its era, or that sits below
 * the first lane, gets a leader line down to the era bar. Called by
 * timeline-render.js and by the admin editor's timeline-events.js.
 *
 * @module timeline/timeline-era-heading-placement
 */

/**
 * World pixels that an era covers along the time axis, or null when its bounds
 * do not name periods of the layout.
 *
 * @param {{start:number, end:number}} bounds - first and last period index
 * @param {{starts:number[], widths:number[]}} periodLayout
 * @returns {{start:number, end:number}|null}
 */
function eraSpan(bounds, periodLayout) {
  const start = periodLayout.starts[bounds?.start];
  const end = periodLayout.starts[bounds?.end] + periodLayout.widths[bounds?.end];
  return Number.isFinite(start) && Number.isFinite(end) ? { start, end } : null;
}

// ── Era band layout ──────────────────────────────────────────────

/** Number of heading lanes in the band. The `--timeline-heading-band-height`
 * token (variables.css and admin timeline-tokens.css) and the lane count in
 * both timeline-era-headings.css files must hold this many lanes plus the era
 * bar, or a lane is cut off. api/tests/guide-timeline.test.js row 4 checks it. */
export const ERA_BAND_LANES = 3;

/** Space between the left edge of an era and the start of its heading (px). */
const BAND_TEXT_INSET = 4;

/** Space kept free after a heading in its lane, before the next heading (px). */
const BAND_LANE_GAP = 10;

/**
 * Lay out the era headings in the reserved band.
 *
 * Each era takes the first lane whose last heading ends before the era starts.
 * A heading gets a leader when it does not fit inside its own era, or when it
 * is not in the first lane. All values are screen pixels measured from the left
 * edge of the world, so a caller shifts the whole band by the current pan.
 * The heading size does not change with zoom, so `textWidths` stay valid when
 * only the zoom changes.
 *
 * @param {Object<string,{start:number,end:number,label?:string}>} eraBoundaries
 *   Era key -> first and last period index (inclusive).
 * @param {{starts:number[], widths:number[]}} periodLayout - world pixels
 * @param {number} scale - current zoom scale
 * @param {Object<string,number>} textWidths - measured heading width in px, by era key
 * @returns {Array<{era:string, x:number, width:number, textX:number, lane:number, leader:boolean}>}
 *   One entry per era, in the order of `eraBoundaries`. `x` is the left edge of
 *   the era (also the left edge of the bar), `width` is the era span, and
 *   `textX` is the left edge of the heading text.
 */
export function computeEraBandLayout(eraBoundaries, periodLayout, scale, textWidths) {
  if (!eraBoundaries || typeof eraBoundaries !== "object") {
    console.warn("timeline-era-heading-placement: eraBoundaries is missing or invalid");
    return [];
  }
  if (!periodLayout?.starts || !Number.isFinite(scale) || scale <= 0) {
    console.warn("timeline-era-heading-placement: invalid period layout or scale", { scale });
    return [];
  }

  const laneEnds = new Array(ERA_BAND_LANES).fill(-Infinity);
  const result = [];

  for (const [era, bounds] of Object.entries(eraBoundaries)) {
    const span = eraSpan(bounds, periodLayout);
    if (!span) {
      console.warn("timeline-era-heading-placement: skipping an era with invalid bounds", { era, bounds });
      continue;
    }

    const x = span.start * scale;
    const width = (span.end - span.start) * scale;
    // An era with no measured width takes no space in its lane.
    const textWidth = textWidths && Number.isFinite(textWidths[era]) ? textWidths[era] : 0;
    const textLeft = x + BAND_TEXT_INSET;

    let lane = laneEnds.findIndex((end) => end <= textLeft);
    if (lane === -1) {
      lane = ERA_BAND_LANES - 1;
      console.warn(
        "timeline-era-heading-placement: no free heading lane; this heading overlaps the previous one",
        { era },
      );
    }
    laneEnds[lane] = textLeft + textWidth + BAND_LANE_GAP;

    result.push({
      era,
      x,
      width,
      textX: textLeft,
      lane,
      leader: lane > 0 || textWidth + BAND_TEXT_INSET * 2 > width,
    });
  }

  return result;
}
