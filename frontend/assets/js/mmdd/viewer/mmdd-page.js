/**
 * Entry of frontend/evidence/mmdd.html, the Pathways page. It opens on
 * `?record=<slug>`, else on the first diagram, and shows the page's states.
 *
 * @module mmdd/viewer/mmdd-page
 */

import { createStage } from "../scene/mmdd-stage.js";
import { mountPanZoom } from "../../diagram-gestures/pan-zoom.js";
import { showToast } from "../../utils/toasts.js";
import { createPublicLoader, NOT_FOUND } from "./mmdd-data.js";
import { createAddressHistory, showRecord, wireZoom } from "./mmdd-interactions.js";
import { mountPrintSnapshot } from "./mmdd-print.js";

const byId = (id) => document.getElementById(id);

/** Show one message in place of the diagram. */
function showState(message) {
  byId("loading-state").hidden = true;
  byId("mmdd-travel").hidden = true;
  byId("diagram-controls").hidden = true;
  byId("mmdd-box").hidden = true;
  byId("empty-state").hidden = false;
  byId("empty-message").textContent = message;
}

async function recordFromAddress(loader) {
  const slug = new URLSearchParams(window.location.search).get("record");
  if (!slug) return {};
  try {
    const [first] = await loader.positionsOf(slug);
    return first ? { recordId: first.evidence_id, subfield: first.subfield } : {};
  } catch (error) {
    // A record that is not in the diagram opens the first diagram.
    if (error.code !== NOT_FOUND) throw error;
    console.warn("mmdd page: the record in the address is not in the diagram", slug);
    return {};
  }
}

async function start() {
  const loader = createPublicLoader();
  const box = byId("mmdd-box");
  const toolbar = byId("diagram-controls");
  let stage = null;
  const address = createAddressHistory(() => stage);

  stage = createStage({
    viewport: box,
    controls: { list: byId("mmdd-choices"), back: byId("mmdd-back"), next: byId("mmdd-next"), zoom: toolbar },
    loader,
    mountPanZoom,
    requestBack: address.requestBack,
    onArrive: (record, by) => {
      // Here and not after open(), which waits for the camera: a browser draws no
      // frames in a background tab, so the spinner would stay.
      byId("loading-state").hidden = true;
      showRecord(byId("mmdd-panel"), record);
      address.arrived(record, by);
    },
    onError: (error) => {
      console.warn("mmdd page: a diagram did not load", error);
      showToast("Part of the diagram did not load.", "error", { details: error.message });
    },
  });

  // Before open(), which waits for the camera (see onArrive).
  wireZoom(toolbar, stage);
  mountPrintSnapshot({ box, stage });

  try {
    const shown = await stage.open(await recordFromAddress(loader));
    byId("loading-state").hidden = true;
    if (!shown) return showState("No diagrams yet.");
  } catch (error) {
    console.warn("mmdd page: did not open", error);
    showState(error.code === NOT_FOUND ? "This page is not available yet." : "The diagram could not load. Try again later.");
  }
  return undefined;
}

start();
