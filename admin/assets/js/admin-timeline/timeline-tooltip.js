/**
 * Admin timeline tooltip module.
 *
 * Shows the title, location, category and verse of the dot under the mouse, in
 * the same order as the public tooltip (timeline-interactions.js
 * `showTooltip`), so an admin reads what a visitor will. A dot has no label, so
 * this is how an admin tells dots apart.
 *
 * timeline-events.js calls `attach` after every render and `hide` before the
 * dots are replaced; timeline-node-drag.js calls `hide` when a drag starts.
 * Reads `AdminTimelineEvents.getEventById` and `AdminTimelineText.formatVerse`
 * (cluster-logic-bridge/timeline-bridge.js). The box is
 * `#admin-timeline-tooltip` in admin/diagrams/timeline.html.
 *
 * @module admin-timeline/timeline-tooltip
 */

window.AdminTimelineTooltip = {};

(function () {
  var Tooltip = window.AdminTimelineTooltip;

  var DOT_SELECTOR = ".admin-timeline-event";

  /** Delay before the box appears, the same as on the public page. */
  var DELAY_MS = 200;

  /** Distance between the pointer and the box. */
  var GAP_PX = 12;

  var timer = null;

  function box() {
    return document.getElementById("admin-timeline-tooltip");
  }

  /**
   * Listen for the mouse on every dot, through listeners on `#timeline-axis`.
   * Adding the same function again is a no-op, so calling this after each
   * render is safe.
   *
   * @returns {void}
   */
  Tooltip.attach = function () {
    var axisEl = document.getElementById("timeline-axis");
    if (!axisEl || !box()) {
      console.warn("AdminTimelineTooltip.attach: #timeline-axis or #admin-timeline-tooltip not found");
      return;
    }
    axisEl.addEventListener("pointerover", onOver);
    axisEl.addEventListener("pointerout", onOut);
    axisEl.addEventListener("pointermove", onMove);
  };

  /** @returns {void} */
  Tooltip.hide = function () {
    clearTimeout(timer);
    var el = box();
    if (el) el.hidden = true;
  };

  // A touch opens the edit panel, and a pressed button means a drag or a pan.
  function isHover(e) {
    return e.pointerType === "mouse" && !e.buttons;
  }

  function onOver(e) {
    var dot = e.target.closest(DOT_SELECTOR);
    if (!dot || !isHover(e)) return;
    var x = e.clientX;
    var y = e.clientY;
    clearTimeout(timer);
    timer = setTimeout(function () {
      show(Number(dot.dataset.eventId), x, y);
    }, DELAY_MS);
  }

  function onOut(e) {
    if (e.target.closest(DOT_SELECTOR)) Tooltip.hide();
  }

  function onMove(e) {
    var el = box();
    if (el && !el.hidden && isHover(e)) position(el, e.clientX, e.clientY);
  }

  function line(tag, text) {
    var el = document.createElement(tag);
    el.className = "admin-timeline-tooltip__line";
    el.textContent = text;
    return el;
  }

  function show(eventId, x, y) {
    var el = box();
    var ev = window.AdminTimelineEvents.getEventById(eventId);
    if (!el || !ev) {
      console.warn("AdminTimelineTooltip: no box or no event for the dot", { eventId: eventId });
      return;
    }

    var lines = [];
    if (ev.title) lines.push(line("strong", ev.title));
    if (ev.map_location) lines.push(line("span", ev.map_location));
    if (ev.gospel_category) {
      var badgeLine = line("span", "");
      badgeLine.appendChild(Admin.typeBadge(ev.gospel_category));
      lines.push(badgeLine);
    }
    if (ev.primary_verse) {
      lines.push(line("em", window.AdminTimelineText.formatVerse(ev.primary_verse)));
    }
    el.replaceChildren.apply(el, lines);
    el.hidden = false;
    position(el, x, y);
  }

  /** Beside the pointer, flipped to stay inside the viewport. */
  function position(el, x, y) {
    var rect = el.getBoundingClientRect();
    var left = x + GAP_PX;
    var top = y + GAP_PX;
    if (left + rect.width > window.innerWidth) left = x - rect.width - GAP_PX;
    if (top + rect.height > window.innerHeight) top = y - rect.height - GAP_PX;
    el.style.left = left + "px";
    el.style.top = top + "px";
  }
})();
