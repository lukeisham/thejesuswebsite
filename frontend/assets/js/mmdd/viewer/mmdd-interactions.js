/**
 * What the public page adds around the scene: the record panel, the zoom
 * buttons, and the address, so that the browser's Back steps back too.
 *
 * @module mmdd/viewer/mmdd-interactions
 */

import { announce } from "../../utils/announce.js";

const ZOOM_FACTOR = 1.25;

/**
 * Keeps the browser's history level with the journey.
 *
 * @param {() => object} stage - The stage, which is made after this.
 * @param {Window} [win]
 * @returns {{arrived: Function, requestBack: Function}}
 */
export function createAddressHistory(stage, win = window) {
  let depth = 0;

  win.addEventListener("popstate", (event) => {
    const state = event.state;
    if (!state) return;
    if (state.depth < depth) {
      for (; depth > state.depth; depth -= 1) stage().back();
    } else if (state.depth > depth) {
      depth = state.depth;
      stage().go(state.id, state.subfield, "history");
    }
  });

  return {
    /**
     * @param {{id: number, subfield: string, slug: string}} record
     * @param {"start"|"step"|"back"|"history"} by
     */
    arrived(record, by) {
      if (by === "back" || by === "history") return;
      if (by === "step") depth += 1;
      const address = `${win.location.pathname}?record=${encodeURIComponent(record.slug)}`;
      const state = { depth, id: record.id, subfield: record.subfield };
      win.history[by === "step" ? "pushState" : "replaceState"](state, "", address);
    },
    requestBack() {
      if (depth > 0) win.history.back();
      else stage().back();
    },
  };
}

/**
 * Show the record that the visitor is at.
 *
 * @param {HTMLElement} panel
 * @param {{title: string, verse: ?string, slug: string}} record
 * @returns {void}
 */
export function showRecord(panel, record) {
  const doc = panel.ownerDocument;
  const make = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  };
  const link = make("a", "", "Read the record");
  link.setAttribute("href", `/evidence/${encodeURIComponent(record.slug)}`);
  panel.replaceChildren(
    make("h3", "", record.title),
    ...(record.verse ? [make("p", "mmdd-panel__verse", record.verse)] : []),
    link,
  );
  announce(record.title);
}

/**
 * Wire the zoom buttons in the page footer, and show their toolbar.
 *
 * @param {HTMLElement} toolbar
 * @param {{zoomBy: Function, goHome: Function}} stage
 * @returns {void}
 */
export function wireZoom(toolbar, stage) {
  const actions = {
    "zoom-in": () => stage.zoomBy(ZOOM_FACTOR),
    "zoom-out": () => stage.zoomBy(1 / ZOOM_FACTOR),
    "zoom-reset": () => stage.goHome(),
  };
  for (const [id, action] of Object.entries(actions)) {
    toolbar.querySelector(`#${id}`)?.addEventListener("click", action);
  }
  toolbar.hidden = false;
}
