/**
 * Timeline period caption placement.
 *
 * Pure, DOM-free layout of the small period names (for example "Psalms 1–41")
 * that sit under the era band, one over each named period's dot columns, so a
 * reader knows which books a column holds without opening a dot. Captions keep
 * a fixed screen size while the world zooms, so a caption that no longer fits
 * its period, or would touch the caption before it, is hidden rather than
 * overlapped.
 *
 * Called by timeline-render.js (renderPeriodBand / syncPeriodBand). The names
 * come from `PERIOD_LABELS` in timeline-data.js; the period widths come from
 * cluster-logic/period-layout.js, because a dense period is wider than a base
 * slot.
 *
 * @module timeline/timeline-period-captions
 */

/** Space kept free between two shown captions, in screen pixels. */
const CAPTION_GAP = 8;

/**
 * Place the period captions for the current zoom.
 *
 * All values are screen pixels from the left edge of the world, so the caller
 * shifts the whole strip by the current pan.
 *
 * @param {string[]} periodOrder - the canonical period list (TIMELINE_PERIODS)
 * @param {{starts:number[], widths:number[]}} periodLayout - world pixels
 * @param {number} scale - current zoom scale, above 0
 * @param {Object<string,number>} textWidths - measured caption width in px, by period key;
 *   only periods with a width here get a caption
 * @returns {Array<{period:string, left:number, visible:boolean}>} one entry per
 *   captioned period in period order; `left` centres the caption on its period
 */
export function computePeriodCaptionLayout(periodOrder, periodLayout, scale, textWidths) {
  if (!Array.isArray(periodOrder) || !periodLayout?.starts || !(scale > 0)) {
    console.warn("timeline-period-captions: invalid period list, layout or scale", { scale });
    return [];
  }

  const result = [];
  let lastRight = -Infinity;

  periodOrder.forEach((period, index) => {
    const textWidth = textWidths?.[period];
    if (!Number.isFinite(textWidth)) return;

    const start = periodLayout.starts[index];
    const width = periodLayout.widths[index];
    if (!Number.isFinite(start) || !Number.isFinite(width)) return;

    const centre = (start + width / 2) * scale;
    const left = centre - textWidth / 2;
    const fitsPeriod = textWidth + CAPTION_GAP <= width * scale;
    const clearOfPrevious = left >= lastRight + CAPTION_GAP;
    const visible = fitsPeriod && clearOfPrevious;
    if (visible) lastRight = left + textWidth;

    result.push({ period, left, visible });
  });

  return result;
}
