/**
 * Breadcrumbs that follow the pages the reader clicked through.
 *
 * Each page script or template draws its own default trail. This module then
 * puts the trail of the page the reader came from in its place, when both pages
 * are in one section of the site, as the sidebar and the default trails divide it. A direct visit,
 * a link from another section,
 * a visit from another site, a reload and a click in the sidebar, the footer or
 * a view switch keep the default, which the BreadcrumbList in the page head
 * also names. A view switch moves between sibling views, so it adds no step.
 *
 * @module breadcrumb-trail
 */

const TRAILS_KEY = "breadcrumb_trails";
const MENU_KEY = "breadcrumb_menu_target";
const DEFAULT_TRAIL_LINKS = ".sidebar, footer, .view-switch";
// A long chain of record-to-record links would push the page down on a phone.
const MAX_ANCESTORS = 6;

// Diagrams, Maps, Timeline and Search have their own sidebar entries, though
// their files sit under /evidence/. Any other page takes its first folder.
const SECTIONS = [
  ["diagrams", /^\/evidence\/(arbor|[\w-]+-diagram)(\.html)?$/],
  ["maps", /^\/evidence\/maps\//],
  ["timeline", /^\/evidence\/timeline\//],
  ["search", /^\/evidence\/(search|list)(\.html)?$/],
];
const sectionOf = (path) => SECTIONS.find(([, pattern]) => pattern.test(path))?.[0] ?? path.split("/")[1];

/**
 * The crumbs to show before the current one, or null to keep the default.
 *
 * @param {Object} visit
 * @param {string} visit.pathname - Path of this page.
 * @param {string} visit.origin - Origin of this page.
 * @param {string} visit.referrer - `document.referrer`, or an empty string.
 * @param {string} visit.navigation - Navigation type: navigate, reload or back_forward.
 * @param {boolean} visit.fromMenu - The reader came by a sidebar, footer or
 *   view switch link.
 * @param {Object} visit.trails - Saved trails by path.
 * @returns {{label: string, href: string}[] | null}
 */
export function ancestorsFor({ pathname, origin, referrer, navigation, fromMenu, trails }) {
  // A reload is how a reader clears a long trail.
  if (navigation === "reload") return null;
  if (navigation !== "navigate") return trails[pathname]?.adopted ?? null;
  if (fromMenu || !referrer) return null;

  const from = new URL(referrer);
  const previous = from.origin === origin ? trails[from.pathname] : undefined;
  if (!previous || sectionOf(from.pathname) !== sectionOf(pathname)) return null;

  const pathOf = (crumb) => new URL(crumb.href, origin).pathname;
  // A section crumb can open the same page as the crumb of that page itself.
  const chain = [...previous.ancestors, { label: previous.label, href: from.pathname + from.search }]
    .filter((crumb, index, all) => all.findIndex((other) => pathOf(other) === pathOf(crumb)) === index);
  // Going to a page that is already in the trail steps back to it.
  const seen = chain.findIndex((crumb) => pathOf(crumb) === pathname);
  const ancestors = seen === -1 ? chain : chain.slice(0, seen);
  if (ancestors.length === 0) return null;
  if (ancestors.length <= MAX_ANCESTORS) return ancestors;
  return [ancestors[0], ...ancestors.slice(1 - MAX_ANCESTORS)];
}

/**
 * Let a new tab of this site start with this tab's session storage, which holds
 * the trails, and with a referrer. A browser gives neither to a `_blank` link
 * unless it has `rel="opener"`. Links to other sites are left alone.
 *
 * @param {{target: string, origin: string, rel: string}} link - An anchor.
 * @param {string} origin - Origin of this page.
 * @returns {void}
 */
export function keepTrailInNewTab(link, origin) {
  if (link.target === "_blank" && link.origin === origin) link.rel = "opener";
}

function readTrails() {
  try {
    return JSON.parse(sessionStorage.getItem(TRAILS_KEY)) ?? {};
  } catch (error) {
    console.warn("breadcrumb-trail: cannot read the saved trails", error);
    return {};
  }
}

function writeStorage(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch (error) {
    console.warn("breadcrumb-trail: cannot save", key, error);
  }
}

function takeMenuTarget() {
  try {
    const target = sessionStorage.getItem(MENU_KEY);
    sessionStorage.removeItem(MENU_KEY);
    return target;
  } catch (error) {
    console.warn("breadcrumb-trail: cannot read", MENU_KEY, error);
    return null;
  }
}

function crumbNode({ label, href }) {
  const item = Object.assign(document.createElement("span"), { className: "breadcrumb-item" });
  if (href) item.append(Object.assign(document.createElement("a"), { href, textContent: label }));
  else Object.assign(item, { className: "breadcrumb-item current", textContent: label });
  return item;
}

function separatorNode() {
  return Object.assign(document.createElement("span"), { className: "breadcrumb-separator", textContent: "/" });
}

/**
 * Watch this page's trail and rewrite it. main.js calls this once on every
 * public page. The page scripts draw the trail at different times, and an
 * evidence page draws it twice, so each new default is replaced as it appears.
 *
 * @returns {void}
 */
export function initBreadcrumbTrail() {
  const onClick = (event) => {
    const link = event.target.closest?.("a[href]");
    if (!link) return;
    keepTrailInNewTab(link, window.location.origin);
    if (link.closest(DEFAULT_TRAIL_LINKS)) writeStorage(MENU_KEY, link.pathname);
  };
  // auxclick is the middle button, which also opens a tab.
  document.addEventListener("click", onClick);
  document.addEventListener("auxclick", onClick);

  const fromMenu = takeMenuTarget() === window.location.pathname;
  const nav = document.querySelector(".breadcrumbs");
  if (!nav) return;

  const adopted = ancestorsFor({
    pathname: window.location.pathname,
    origin: window.location.origin,
    referrer: document.referrer,
    navigation: performance.getEntriesByType("navigation")[0]?.type ?? "navigate",
    fromMenu,
    trails: readTrails(),
  });
  let drawn = null;

  const apply = () => {
    // Some page scripts fill an empty trail: wait for the current crumb.
    const current = nav.querySelector(".breadcrumb-item.current");
    if (!current || current === drawn) return;

    const label = current.textContent.trim();
    const ancestors = adopted ?? [...nav.querySelectorAll(".breadcrumb-item a")].map((link) => ({
      label: link.textContent.trim(),
      href: link.getAttribute("href"),
    }));
    writeStorage(TRAILS_KEY, JSON.stringify({ ...readTrails(), [window.location.pathname]: { label, ancestors, adopted } }));

    drawn = current;
    if (!adopted) return;
    drawn = crumbNode({ label });
    nav.replaceChildren(...ancestors.flatMap((crumb) => [crumbNode(crumb), separatorNode()]), drawn);
  };

  new MutationObserver(apply).observe(nav, { childList: true, subtree: true, characterData: true });
  apply();
}
