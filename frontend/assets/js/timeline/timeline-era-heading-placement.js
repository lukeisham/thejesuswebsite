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
 * @param {Object<string,number>} [dateWidths] - extra width in px of the date
 *   after each name, by era key
 * @returns {Array<{era:string, x:number, width:number, textX:number, lane:number, leader:boolean, showDate:boolean}>}
 *   One entry per era, in the order of `eraBoundaries`. `x` is the left edge of
 *   the era (also the left edge of the bar), `width` is the era span, and
 *   `textX` is the left edge of the heading text. A date never pushes a name
 *   into an overlap: where the dates do not all fit, each date shows only if
 *   it ends before the next heading of its lane.
 */
export function computeEraBandLayout(eraBoundaries, periodLayout, scale, textWidths, dateWidths) {
  if (!eraBoundaries || typeof eraBoundaries !== "object") {
    console.warn("timeline-era-heading-placement: eraBoundaries is missing or invalid");
    return [];
  }
  if (!periodLayout?.starts || !Number.isFinite(scale) || scale <= 0) {
    console.warn("timeline-era-heading-placement: invalid period layout or scale", { scale });
    return [];
  }

  const spans = [];
  for (const [era, bounds] of Object.entries(eraBoundaries)) {
    const span = eraSpan(bounds, periodLayout);
    if (!span) {
      console.warn("timeline-era-heading-placement: skipping an era with invalid bounds", { era, bounds });
      continue;
    }
    spans.push({ era, x: span.start * scale, width: (span.end - span.start) * scale });
  }

  // An era with no measured width takes no space in its lane.
  const widthOf = (widths, era) => (Number.isFinite(widths?.[era]) ? widths[era] : 0);
  const nameWidth = (era) => widthOf(textWidths, era);
  const dateWidth = (era) => widthOf(dateWidths, era);

  const dated = assignLanes(spans, (era) => nameWidth(era) + dateWidth(era));
  const allDatesFit = dated.every((entry) => !entry.overlaps);
  const placed = allDatesFit ? dated : assignLanes(spans, nameWidth);

  return placed.map(({ era, x, width, textX, lane, overlaps }, i) => {
    if (overlaps) {
      console.warn(
        "timeline-era-heading-placement: no free heading lane; this heading overlaps the previous one",
        { era },
      );
    }
    const next = placed.slice(i + 1).find((other) => other.lane === lane);
    const showDate =
      dateWidth(era) > 0 &&
      (allDatesFit || !next || textX + nameWidth(era) + dateWidth(era) + BAND_LANE_GAP <= next.textX);
    const shownWidth = nameWidth(era) + (showDate ? dateWidth(era) : 0);

    return {
      era,
      x,
      width,
      textX,
      lane,
      leader: lane > 0 || shownWidth + BAND_TEXT_INSET * 2 > width,
      showDate,
    };
  });
}

/**
 * Give each heading the first lane that is free where its era starts, or the
 * last lane, marked as overlapping, when none is.
 *
 * @param {Array<{era:string, x:number, width:number}>} spans - screen px, in era order
 * @param {(era:string) => number} widthFor - heading width in px
 * @returns {Array<{era:string, x:number, width:number, textX:number, lane:number, overlaps:boolean}>}
 */
function assignLanes(spans, widthFor) {
  const laneEnds = new Array(ERA_BAND_LANES).fill(-Infinity);
  return spans.map((span) => {
    const textX = span.x + BAND_TEXT_INSET;
    let lane = laneEnds.findIndex((end) => end <= textX);
    const overlaps = lane === -1;
    if (overlaps) lane = ERA_BAND_LANES - 1;
    laneEnds[lane] = textX + widthFor(span.era) + BAND_LANE_GAP;
    return { ...span, textX, lane, overlaps };
  });
}
