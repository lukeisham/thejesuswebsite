/**
 * The MMDD Editor's diagram: the public scene (passed in from
 * cluster-logic-bridge/mmdd-bridge.js) with editing added. A record moves by
 * drag or arrow keys, its depth has a box, and an unplaced record can be added.
 * Every change is one `placeNode` call, after which the scene reads the diagram
 * again. admin-mmdd-page.js mounts it on `mmdd:loaded`.
 *
 * @module admin-mmdd-canvas
 */

/** One arrow key moves a record this far, diagram units. */
const KEY_STEP = 10;
/** Pointer travel before a press on a card is a drag, pixels. */
const DRAG_FROM = 4;

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * The first free point from the middle of the tile, so that an added record does
 * not land on another.
 *
 * @param {{x: number, y: number, z: number}[]} nodes
 * @returns {{x: number, y: number, z: number}}
 */
export function freePoint(nodes) {
  const point = { x: 500, y: 500, z: 0 };
  while (nodes.some((n) => n.x === point.x && n.y === point.y && n.z === point.z)) point.y += 80;
  return point;
}

/**
 * @param {HTMLElement} host - The `mmdd-diagram` element.
 * @param {object} diagram - The `mmdd:loaded` detail.
 * @param {Object} deps
 * @param {{createStage: Function, project: Function, mountPanZoom: Function}} deps.scene
 * @param {{listSubfields: Function, loadDiagram: Function, placeNode: Function}} deps.api
 * @param {(message: string, type: string) => void} [deps.toast]
 * @param {Document} [deps.doc]
 * @returns {{destroy: Function}}
 */
export function mountCanvas(host, diagram, { scene, api, toast, doc = document }) {
  const key = diagram.subfield.key;
  const make = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const button = (text) => {
    const node = make("button", "admin-btn admin-btn--sm admin-btn--secondary", text);
    node.type = "button";
    return node;
  };

  const viewport = make("div", "mmdd-box diagram-viewport");
  viewport.tabIndex = 0;
  viewport.setAttribute("aria-label", `Diagram ${diagram.subfield.title}`);
  const back = button("Back");
  const next = button("Next");
  const choices = make("ul", "mmdd-choices");
  const selected = make("div", "admin-mmdd-row");
  const unplaced = make("div", "admin-mmdd-row");
  const travel = make("div", "admin-mmdd-row");
  travel.append(back, next);
  const root = make("div");
  root.append(viewport, travel, choices, selected, unplaced);
  host.append(root);

  let latest = diagram;
  const loader = {
    list: () => api.listSubfields(),
    load: async (wanted) => {
      const loaded = await api.loadDiagram(wanted);
      if (wanted === key) {
        latest = loaded;
        drawUnplaced();
      }
      return loaded;
    },
  };

  const report = (message, error) => {
    console.warn(`admin-mmdd-canvas: ${message}`, error);
    toast?.(`${message}: ${error.message}`, "error");
  };

  /** Save one point; on refusal the card goes back where the server has it. */
  async function move(record, point) {
    const target = { subfield: record.subfield, x: Math.round(point.x), y: Math.round(point.y), z: Math.round(point.z) };
    try {
      await api.placeNode(record.id, target);
    } catch (error) {
      report("The record was not moved", error);
      return false;
    }
    await stage.reload();
    return true;
  }

  function decorate(card, record) {
    card.classList.add("mmdd-card--editable");
    let press = null;
    let dragged = false;
    card.addEventListener("pointerdown", (event) => {
      // The box would take the press as a pan.
      event.stopPropagation();
      press = { x: event.clientX, y: event.clientY };
      dragged = false;
      card.setPointerCapture?.(event.pointerId);
    });
    card.addEventListener("pointermove", (event) => {
      if (!press) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      dragged ||= Math.hypot(dx, dy) > DRAG_FROM;
      // `translate` adds to the transform that places the card.
      if (dragged) card.style.translate = `${dx}px ${dy}px`;
    });
    card.addEventListener("pointerup", async (event) => {
      if (!press) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      press = null;
      if (!dragged) return;
      const { point, local } = record();
      const size = { width: viewport.clientWidth, height: viewport.clientHeight };
      const { scale } = scene.project(point, stage.camera(), size);
      await move(record(), { x: local.x + dx / scale, y: local.y + dy / scale, z: local.z });
      card.style.translate = "";
    });
    card.addEventListener("click", (event) => {
      if (dragged) event.stopImmediatePropagation();
      dragged = false;
    });
    card.addEventListener("keydown", (event) => {
      const arrow = ARROWS[event.key];
      if (!arrow) return;
      // The box would pan instead.
      event.preventDefault();
      event.stopPropagation();
      const { local } = record();
      move(record(), { x: local.x + arrow[0] * KEY_STEP, y: local.y + arrow[1] * KEY_STEP, z: local.z });
    });
  }

  function drawSelected(record) {
    const depth = make("input", "admin-input");
    depth.type = "number";
    depth.value = String(record.local?.z ?? 0);
    depth.setAttribute("aria-label", `Depth of ${record.title}`);
    const save = button("Set depth");
    save.addEventListener("click", async () => {
      // A blank box must not read as 0, which is a real depth.
      if (!/^-?\d+$/.test(depth.value.trim())) return report("The depth was not set", new Error("Enter a whole number."));
      if (await move(record, { ...record.local, z: Number(depth.value) })) drawSelected({ ...record, local: { ...record.local, z: Number(depth.value) } });
      return undefined;
    });
    selected.replaceChildren(make("span", "admin-mmdd-row__title", `Selected: ${record.title}`), depth, save);
  }

  function drawUnplaced() {
    const list = make("select", "admin-select");
    list.setAttribute("aria-label", "Record to add");
    list.append(
      ...(latest.unplaced ?? []).map(({ evidence_id, title }) => {
        const option = make("option", "", title);
        option.value = String(evidence_id);
        return option;
      }),
    );
    const add = button("Add to diagram");
    add.addEventListener("click", async () => {
      const id = Number(list.value);
      if (id) await move({ id, subfield: key }, freePoint(latest.nodes));
    });
    unplaced.replaceChildren(list, add);
  }

  const stage = scene.createStage({
    viewport,
    controls: { list: choices, back, next },
    loader,
    mountPanZoom: scene.mountPanZoom,
    decorate,
    onArrive: (record) => {
      if (record.local) drawSelected(record);
    },
    onError: (error) => report("The diagram did not load", error),
  });

  drawUnplaced();
  stage.open({ subfield: key }).catch((error) => report("The diagram did not draw", error));

  return {
    destroy() {
      stage.destroy();
      root.remove();
    },
  };
}
