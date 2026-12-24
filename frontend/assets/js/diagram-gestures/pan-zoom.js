/**
 * Pan and zoom controller for the timeline, arbor and map diagrams.
 *
 * One Pointer Events path serves mouse, finger and pen, so the three
 * diagrams drag, pinch, wheel and key the same way and no diagram script
 * adds its own drag or wheel listener (setup/ARCHITECTURE/diagram-gestures.md
 * row 1). The maths is in pan-zoom-math.js; this module owns the listeners,
 * the stored view and the transform write on the world element.
 *
 * The viewport element carries `.diagram-viewport` and the world element
 * `.diagram-world` (diagram-viewport.css): touch-action none stops the
 * browser taking the gesture, overflow clip stops it scrolling the box to a
 * focused item, and the gesturing class drops the transform transition
 * while a drag or pinch is live.
 *
 * Called by timeline-zoom.js, arbor-interactions.js and
 * maps-interactions.js, which pass their content box, home view and scale
 * limits and keep their own buttons: a button calls `zoomBy` or `goHome`.
 * The buttons sit in the page footer (layout/footer.css), outside the
 * diagram box, so each caller also passes their toolbar as `controls`.
 * `onChange` runs after each applied view, for the era heading band and the
 * drawn-period range of the timeline. `onGestureStart` runs when a press
 * becomes a drag or pinch, so a tooltip can hide.
 *
 * @module diagram-gestures/pan-zoom
 */

import {
  clampView,
  clampScale,
  isFiniteView,
  pinch,
  revealBox,
  zoomAt,
} from "./pan-zoom-math.js";

/** Press travel before it counts as a drag, screen pixels. A finger needs
 * more room than a mouse, or a tap on a node reads as a drag. */
const DRAG_THRESHOLD_MOUSE_PX = 4;
const DRAG_THRESHOLD_TOUCH_PX = 8;

/** One arrow-key press pans this many screen pixels. */
const KEY_PAN_PX = 80;

/** One `+` or `-` press zooms by this factor, about the middle. */
const KEY_ZOOM_FACTOR = 1.25;

/** A click this soon after a drag ends is the drag's own click. */
const SWALLOW_CLICK_MS = 500;

/**
 * Mount pan and zoom on a diagram.
 *
 * @param {Object} options
 * @param {HTMLElement} options.viewport - the `.diagram-viewport` box
 * @param {HTMLElement} options.world - the `.diagram-world` element inside it
 * @param {HTMLElement} [options.controls] - the zoom toolbar outside the box;
 *   the keys also work while the focus is on one of its buttons
 * @param {(scale:number) => {minX:number, minY:number, maxX:number, maxY:number}} [options.getContentBox]
 *   the diagram's extent in world pixels; read again after every change, so
 *   new data with a wider diagram clamps against the new extent. It is given
 *   the scale being clamped, for an extent that depends on it
 * @param {() => (number|null)} [options.getZoomAnchorY] - a height, in the
 *   units of `view.y`, that every zoom keeps still in place of the pointer or
 *   the middle; null zooms about those
 * @param {() => {x:number, y:number, scale:number}} [options.getHomeView]
 *   the view `goHome` restores; read when needed, so a page that opens
 *   zoomed returns to its opening view
 * @param {{minScale?:number, maxScale?:number}} [options.limits]
 * @param {(view:{x:number, y:number, scale:number}) => void} [options.onChange]
 * @param {() => void} [options.onGestureStart]
 * @returns {{getView:Function, setView:Function, zoomBy:Function,
 *   goHome:Function, refresh:Function, destroy:Function}}
 */
export function mountPanZoom(options) {
  const {
    viewport,
    world,
    controls,
    getContentBox,
    getHomeView,
    getZoomAnchorY,
    limits,
    onChange,
    onGestureStart,
  } = options || {};

  const homeView = () => {
    const home = typeof getHomeView === "function" ? getHomeView() : null;
    return isFiniteView(home) ? { ...home } : { x: 0, y: 0, scale: 1 };
  };

  if (!viewport || !world) {
    console.warn("mountPanZoom: viewport and world elements are required", {
      viewport: Boolean(viewport),
      world: Boolean(world),
    });
    let inertView = homeView();
    return {
      getView: () => ({ ...inertView }),
      setView(next) {
        if (isFiniteView(next)) inertView = { ...next };
      },
      zoomBy() {},
      goHome() {
        inertView = homeView();
      },
      refresh() {},
      destroy() {},
    };
  }

  let view = homeView();
  let lastGoodView = { ...view };
  let frameId = null;
  let destroyed = false;
  /** Whether the reader is still at the home view, so a resize re-places it. */
  let atHome = true;

  /** Live pointers by id: where each is now, where it pressed, its kind. */
  const pointers = new Map();
  let dragging = false;
  let pinching = false;
  let swallowClickUntil = 0;

  const viewportSize = () => ({
    width: viewport.clientWidth || 0,
    height: viewport.clientHeight || 0,
  });

  const contentBox = (scale) =>
    typeof getContentBox === "function" ? getContentBox(scale) : null;

  /** The height a zoom keeps still: the caller's anchor, else `fallback`. */
  const zoomY = (fallback) => {
    const anchor =
      typeof getZoomAnchorY === "function" ? getZoomAnchorY() : null;
    return Number.isFinite(anchor) ? anchor : fallback;
  };

  /** Clamp the stored view itself, so no dead zone builds up past an edge. */
  const clamped = (next) => {
    const scaled = { ...next, scale: clampScale(next.scale, limits) };
    return clampView(scaled, viewportSize(), contentBox(scaled.scale));
  };

  view = clamped(view);
  lastGoodView = { ...view };

  /** Write the transform now and tell the caller. */
  function apply() {
    frameId = null;
    if (destroyed) return;
    if (!isFiniteView(view)) {
      console.warn("mountPanZoom: non-finite view, keeping the last good view", view);
      view = { ...lastGoodView };
    }
    // No transform while the box has no size: a map page's box takes its
    // height from a lazy picture, and a scaled world in an empty clipped box
    // counts as off screen, so the picture would never load.
    const size = viewportSize();
    world.style.transform =
      size.width > 0 && size.height > 0
        ? `translate(${view.x}px, ${view.y}px) scale(${view.scale})`
        : "";
    lastGoodView = { ...view };
    if (typeof onChange === "function") onChange({ ...view });
  }

  /** Write at most once per animation frame while a gesture streams moves. */
  function scheduleApply() {
    if (frameId !== null) return;
    if (typeof requestAnimationFrame === "function") {
      frameId = requestAnimationFrame(apply);
    } else {
      apply();
    }
  }

  function cancelFrame() {
    if (frameId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(frameId);
    }
    frameId = null;
  }

  /** Store a new view, clamped, and apply it in the same turn. */
  function setView(next) {
    if (!isFiniteView(next)) {
      console.warn("mountPanZoom: ignoring a non-finite view", next);
      return;
    }
    cancelFrame();
    view = clamped(next);
    const home = clamped(homeView());
    atHome =
      view.x === home.x && view.y === home.y && view.scale === home.scale;
    apply();
  }

  /** Store a gesture's view, clamped, and write it on the next frame. */
  function gestureView(next) {
    if (!isFiniteView(next)) {
      console.warn("mountPanZoom: ignoring a non-finite gesture view", next);
      return;
    }
    view = clamped(next);
    atHome = false;
    scheduleApply();
  }

  function zoomBy(factor) {
    const size = viewportSize();
    setView(
      zoomAt(view, { x: size.width / 2, y: zoomY(size.height / 2) }, factor, limits),
    );
  }

  function goHome() {
    setView(homeView());
  }

  /** Re-clamp after new data or a new world size, keeping the view. */
  function refresh() {
    setView(view);
  }

  // ─── Pointer gestures ────────────────────────────────────────────────────

  const pointOf = (event) => {
    const rect = viewport.getBoundingClientRect
      ? viewport.getBoundingClientRect()
      : { left: 0, top: 0 };
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  function capture(pointerId) {
    if (typeof viewport.setPointerCapture !== "function") return;
    try {
      viewport.setPointerCapture(pointerId);
    } catch (err) {
      // A pointer that already ended cannot be captured; the gesture still
      // ends on pointerup or pointercancel.
      console.warn("mountPanZoom: pointer capture failed", err);
    }
  }

  function beginGesture() {
    if (dragging || pinching) return;
    viewport.classList.add("diagram-viewport--gesturing");
    if (typeof onGestureStart === "function") onGestureStart();
  }

  function endGesture() {
    dragging = false;
    pinching = false;
    viewport.classList.remove("diagram-viewport--gesturing");
    swallowClickUntil = Date.now() + SWALLOW_CLICK_MS;
    // No late step after release: drop the pending frame, write the final
    // view now.
    cancelFrame();
    apply();
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    // A fresh press is a new intention; a stale swallow must not eat it. A
    // touch drag ends with no click of its own.
    swallowClickUntil = 0;
    // No other pointer of its kind is down when a primary one lands, so an
    // entry still here lost its release, and would turn this press into a pinch.
    if (event.isPrimary) pointers.clear();
    const point = pointOf(event);
    pointers.set(event.pointerId, {
      x: point.x,
      y: point.y,
      startX: point.x,
      startY: point.y,
      pointerType: event.pointerType || "mouse",
    });

    if (pointers.size === 2) {
      // The second finger turns the press into a pinch at once.
      beginGesture();
      pinching = true;
      dragging = false;
      for (const id of pointers.keys()) capture(id);
    }
  }

  function onPointerMove(event) {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    // A press that leaves the box before it becomes a drag holds no capture,
    // so a release outside never arrives. A move with no button down is the
    // first sign of it; without this the diagram follows a bare mouse.
    if (event.buttons === 0) {
      onPointerEnd(event);
      return;
    }
    const point = pointOf(event);

    if (pinching && pointers.size >= 2) {
      const previous = [...pointers.values()].map((p) => ({ x: p.x, y: p.y }));
      pointer.x = point.x;
      pointer.y = point.y;
      const next = [...pointers.values()].map((p) => ({ x: p.x, y: p.y }));
      const pinched = pinch(previous, next, view, limits);
      const anchor = zoomY(null);
      if (anchor !== null) {
        // The fingers still drag the diagram up and down; only the zoom part
        // of the move is taken about the anchor.
        const drag = (next[0].y + next[1].y - previous[0].y - previous[1].y) / 2;
        pinched.y = anchor - (anchor - view.y) * (pinched.scale / view.scale) + drag;
      }
      gestureView(pinched);
      return;
    }

    if (!dragging) {
      const threshold =
        pointer.pointerType === "touch"
          ? DRAG_THRESHOLD_TOUCH_PX
          : DRAG_THRESHOLD_MOUSE_PX;
      const travelled = Math.hypot(
        point.x - pointer.startX,
        point.y - pointer.startY,
      );
      pointer.x = point.x;
      pointer.y = point.y;
      if (travelled <= threshold) return;
      // Capture only now: capturing at the press breaks the click of a
      // press that never becomes a drag.
      beginGesture();
      dragging = true;
      capture(event.pointerId);
      return;
    }

    const dx = point.x - pointer.x;
    const dy = point.y - pointer.y;
    pointer.x = point.x;
    pointer.y = point.y;
    gestureView({ x: view.x + dx, y: view.y + dy, scale: view.scale });
  }

  function onPointerEnd(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);

    if (pinching && pointers.size === 1) {
      // One finger lifts: the other carries on from where it is, with no
      // threshold to cross again and no jump.
      pinching = false;
      dragging = true;
      const [remaining] = pointers.values();
      remaining.startX = remaining.x;
      remaining.startY = remaining.y;
      return;
    }
    if (pointers.size === 0 && (dragging || pinching)) endGesture();
  }

  function onClickCapture(event) {
    if (Date.now() > swallowClickUntil) return;
    swallowClickUntil = 0;
    event.preventDefault();
    event.stopPropagation();
  }

  // ─── Wheel ───────────────────────────────────────────────────────────────

  function onWheel(event) {
    const unit =
      event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportSize().height : 1;
    const deltaX = (event.deltaX || 0) * unit;
    const deltaY = (event.deltaY || 0) * unit;

    if (event.ctrlKey || event.metaKey) {
      // Ctrl/Cmd wheel, and the trackpad pinch a browser reports as one.
      event.preventDefault();
      const point = pointOf(event);
      const next = zoomAt(view, { x: point.x, y: zoomY(point.y) }, Math.exp(-deltaY * 0.01), limits);
      setView(next);
      return;
    }
    // Every other wheel move pans, so the page does not scroll while the
    // pointer is over a diagram.
    event.preventDefault();
    const panX = event.shiftKey && deltaX === 0 ? deltaY : deltaX;
    const panY = event.shiftKey ? 0 : deltaY;
    setView({ x: view.x - panX, y: view.y - panY, scale: view.scale });
  }

  // ─── Keys and focus ──────────────────────────────────────────────────────

  function onKeyDown(event) {
    // A modified key belongs to the browser.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.target && event.target.isContentEditable) return;

    const pan = (dx, dy) =>
      setView({ x: view.x + dx, y: view.y + dy, scale: view.scale });

    switch (event.key) {
      case "ArrowLeft":
        pan(KEY_PAN_PX, 0);
        break;
      case "ArrowRight":
        pan(-KEY_PAN_PX, 0);
        break;
      case "ArrowUp":
        pan(0, KEY_PAN_PX);
        break;
      case "ArrowDown":
        pan(0, -KEY_PAN_PX);
        break;
      case "+":
      case "=":
        zoomBy(KEY_ZOOM_FACTOR);
        break;
      case "-":
      case "_":
        zoomBy(1 / KEY_ZOOM_FACTOR);
        break;
      case "0":
      case "Home":
        goHome();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  function onFocusIn(event) {
    const target = event.target;
    if (!target || target === viewport) return;
    // Only keyboard focus reveals: a pointer press focuses what is already
    // under the pointer, and panning then would move it away.
    if (
      typeof target.matches !== "function" ||
      !target.matches(":focus-visible")
    ) {
      return;
    }
    if (typeof target.getBoundingClientRect !== "function") return;
    const viewportRect = viewport.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const box = {
      minX: (rect.left - viewportRect.left - view.x) / view.scale,
      minY: (rect.top - viewportRect.top - view.y) / view.scale,
      maxX: (rect.right - viewportRect.left - view.x) / view.scale,
      maxY: (rect.bottom - viewportRect.top - view.y) / view.scale,
    };
    const next = revealBox(view, viewportSize(), box);
    if (next.x !== view.x || next.y !== view.y) setView(next);
  }

  // ─── Resize ──────────────────────────────────────────────────────────────

  let lastSize = viewportSize();
  function onResize() {
    const size = viewportSize();
    if (size.width === lastSize.width && size.height === lastSize.height) return;
    const previous = lastSize;
    lastSize = size;
    if (atHome || !(previous.width > 0) || !(previous.height > 0)) {
      // An untouched view follows its box: keeping the middle of a size the
      // page had only while loading would open the diagram off centre. A box
      // that had no size at mount could not be placed at all.
      goHome();
      return;
    }
    // Keep the world point in the middle of the view in the middle.
    const centreX = (previous.width / 2 - view.x) / view.scale;
    const centreY = (previous.height / 2 - view.y) / view.scale;
    setView({
      x: size.width / 2 - centreX * view.scale,
      y: size.height / 2 - centreY * view.scale,
      scale: view.scale,
    });
  }

  let resizeObserver = null;
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(viewport);
  }

  // The box itself takes keyboard focus, so the keys work with nothing
  // inside it focused. A caller that set its own tabindex keeps it.
  if (viewport.tabIndex === undefined || viewport.tabIndex < 0) {
    viewport.tabIndex = 0;
  }

  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointermove", onPointerMove);
  viewport.addEventListener("pointerup", onPointerEnd);
  viewport.addEventListener("pointercancel", onPointerEnd);
  viewport.addEventListener("click", onClickCapture, true);
  viewport.addEventListener("wheel", onWheel, { passive: false });
  viewport.addEventListener("keydown", onKeyDown);
  // A click leaves the focus on the footer button, outside the box.
  controls?.addEventListener("keydown", onKeyDown);
  viewport.addEventListener("focusin", onFocusIn);

  apply();

  return {
    getView: () => ({ ...view }),
    setView,
    zoomBy,
    goHome,
    refresh,
    destroy() {
      destroyed = true;
      cancelFrame();
      if (resizeObserver) resizeObserver.disconnect();
      viewport.removeEventListener("pointerdown", onPointerDown);
      viewport.removeEventListener("pointermove", onPointerMove);
      viewport.removeEventListener("pointerup", onPointerEnd);
      viewport.removeEventListener("pointercancel", onPointerEnd);
      viewport.removeEventListener("click", onClickCapture, true);
      viewport.removeEventListener("wheel", onWheel);
      viewport.removeEventListener("keydown", onKeyDown);
      controls?.removeEventListener("keydown", onKeyDown);
      viewport.removeEventListener("focusin", onFocusIn);
      pointers.clear();
    },
  };
}
