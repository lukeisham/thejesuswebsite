/**
 * Measures the Core Web Vitals of the current page load. main.js starts it, after
 * the consent check, and passes recordWebVitals() of api.js as `send`.
 *
 * @module utils/web-vitals
 */

// Events shorter than this cannot break the INP limit, so the browser need not report them.
const MIN_EVENT_MS = 40;
// A layout-shift session ends after a 1 s gap or at 5 s: the definition of CLS.
const SHIFT_GAP_MS = 1000;
const SHIFT_SESSION_MS = 5000;

/**
 * Watch the page and hand its speed values to `send` once, when the page is first
 * hidden. A value the browser cannot measure is null.
 *
 * @param {(vitals: {lcp_ms: number|null, cls: number|null, inp_ms: number|null}) => void} send
 * @returns {void}
 */
export function watchWebVitals(send) {
  // A page opened in a background tab paints late, which is not a slow page.
  if (typeof PerformanceObserver === 'undefined' || document.visibilityState === 'hidden') return;

  const supported = PerformanceObserver.supportedEntryTypes ?? [];
  let lcp = null;
  let cls = supported.includes('layout-shift') ? 0 : null;
  let inp = null;
  let session = { value: 0, start: 0, last: 0 };

  const handlers = {
    'largest-contentful-paint': (entry) => {
      lcp = entry.startTime;
    },
    'layout-shift': (entry) => {
      if (entry.hadRecentInput) return;
      const continues = entry.startTime - session.last < SHIFT_GAP_MS
        && entry.startTime - session.start < SHIFT_SESSION_MS;
      session = continues
        ? { value: session.value + entry.value, start: session.start, last: entry.startTime }
        : { value: entry.value, start: entry.startTime, last: entry.startTime };
      cls = Math.max(cls, session.value);
    },
    event: (entry) => {
      if (entry.interactionId) inp = Math.max(inp ?? 0, entry.duration);
    },
  };

  const observers = Object.entries(handlers)
    .filter(([type]) => supported.includes(type))
    .map(([type, handle]) => {
      const observer = new PerformanceObserver((list) => list.getEntries().forEach(handle));
      observer.observe({ type, buffered: true, durationThreshold: MIN_EVENT_MS });
      return { observer, handle };
    });

  const report = () => {
    if (document.visibilityState !== 'hidden') return;
    document.removeEventListener('visibilitychange', report);
    for (const { observer, handle } of observers) {
      observer.takeRecords().forEach(handle);
      observer.disconnect();
    }
    // A page hidden before its first paint has nothing to judge, and its zero
    // layout shift would make the site look steadier than it is.
    if (lcp === null && supported.includes('largest-contentful-paint')) return;
    if (lcp === null && cls === null && inp === null) return;
    send({
      lcp_ms: lcp === null ? null : Math.round(lcp),
      cls: cls === null ? null : Math.round(cls * 10000) / 10000,
      inp_ms: inp === null ? null : Math.round(inp),
    });
  };
  document.addEventListener('visibilitychange', report);
}
