// Builds the admin-shell sidebar and topbar. The menu is one table here, so a
// menu change is one edit for each page that calls these functions. Built with
// DOM factories (JS-6).

window.AdminLayout = {};

var AdminLayout = window.AdminLayout;

// The admin folder, found from this script's own address. It is /admin/ on the
// live site and / under dev-proxy.js, and pages at any depth share these links.
var ADMIN_ROOT = new URL("../../", document.currentScript.src).pathname;

var NAV_ITEMS = [
  { key: "dashboard", icon: "📊", label: "Dashboard", path: "index.html" },
  { key: "evidence", icon: "📋", label: "Evidence", path: "evidence/index.html" },
  { key: "sites", icon: "🏺", label: "Sites", path: "sites/index.html" },
  { key: "witnesses", icon: "📜", label: "Witnesses", path: "witnesses/index.html" },
  { key: "apologetics", icon: "📚", label: "Apologetics", path: "apologetics/index.html" },
  { key: "world-events", icon: "🌍", label: "World Events", path: "world-events/index.html" },
  { key: "collections", icon: "📁", label: "Collections", path: "collections/index.html" },
  { key: "resources", icon: "📚", label: "Resources", path: "resources/index.html" },
  { key: "pictures", icon: "🖼️", label: "Pictures", path: "pictures/index.html" },
  { key: "wikipedia", icon: "📖", label: "Wikipedia", path: "wikipedia/index.html" },
  { key: "essays", icon: "✍️", label: "Essays", path: "essays/index.html" },
  { key: "debate", icon: "🗣️", label: "Responses", path: "debate/index.html" },
  { key: "popular-challenges", icon: "📢", label: "Popular Challenges", path: "debate/popular-challenges/index.html" },
  { key: "academic-challenges", icon: "🎓", label: "Academic Challenges", path: "debate/academic-challenges/index.html" },
  { key: "historiography", icon: "🏛️", label: "Historiography", path: "historiography/index.html" },
  { key: "blog", icon: "📰", label: "Blog", path: "blog/index.html" },
  { key: "identifiers", icon: "🏷️", label: "Identifiers", path: "identifiers/index.html" },
  { key: "manuscripts", icon: "📜", label: "Manuscripts", path: "manuscripts/index.html" },
  { key: "news", icon: "📡", label: "News", path: "news/index.html" },
  { key: "maps", icon: "🗺️", label: "Maps Editor", path: "diagrams/maps.html" },
  { key: "arbor", icon: "🌳", label: "Arbor Editor", path: "diagrams/arbor.html" },
  { key: "timeline", icon: "⏳", label: "Timeline Editor", path: "diagrams/timeline.html" },
  { key: "mmdd", icon: "🧭", label: "MMDD Editor", path: "diagrams/mmdd.html" },
  { key: "analytics", icon: "📈", label: "Analytics", path: "analytics.html" },
  { key: "performance", icon: "⚡", label: "Performance", path: "performance.html" },
  { key: "pages", icon: "🏠", label: "Home & About", path: "pages/index.html" },
  { key: "settings", icon: "⚙️", label: "Settings", path: "settings/index.html" },
];

function buildLink(item, activeSection) {
  var a = document.createElement("a");
  var isActive = item.key === activeSection;
  a.className =
    "admin-sidebar__link" + (isActive ? " admin-sidebar__link--active" : "");
  a.href = ADMIN_ROOT + item.path;

  var icon = document.createElement("span");
  icon.className = "admin-sidebar__icon";
  icon.textContent = item.icon;
  a.appendChild(icon);
  a.appendChild(document.createTextNode(" " + item.label));

  return a;
}

// The shell grid places the frame by column, but tab and reading order follow
// the DOM. So the sidebar goes first, also when the page's HTML holds its own
// topbar, and the topbar goes ahead of <main>.
function placeBeforeMain(parentEl, element) {
  parentEl.insertBefore(element, parentEl.querySelector("main"));
}

function buildTopbarAction(action) {
  var el = document.createElement(action.href ? "a" : "button");
  if (action.href) {
    el.href = action.href;
  } else {
    el.type = "button";
  }
  // Page scripts find their buttons by this id.
  if (action.id) {
    el.id = action.id;
  }
  el.className = "admin-btn admin-btn--sm admin-btn--" + action.variant;
  el.textContent = action.label;
  return el;
}

/**
 * Build the admin sidebar nav as the first child of `parentEl`.
 *
 * @param {HTMLElement} parentEl
 * @param {string} activeSection  one of the NAV_ITEMS `key` values, e.g.
 *   "evidence" | "essays" | "blog" | "debate" | "historiography"
 * @returns {HTMLElement|null}
 */
AdminLayout.injectSidebar = function (parentEl, activeSection) {
  if (!parentEl) {
    console.warn("AdminLayout.injectSidebar: parentEl is required.");
    return null;
  }

  var nav = document.createElement("nav");
  nav.className = "admin-sidebar";
  nav.setAttribute("aria-label", "Admin navigation");

  var brand = document.createElement("div");
  brand.className = "admin-sidebar__brand";
  brand.textContent = "⚡ Admin";
  nav.appendChild(brand);

  var navList = document.createElement("div");
  navList.className = "admin-sidebar__nav";
  NAV_ITEMS.forEach(function (item) {
    navList.appendChild(buildLink(item, activeSection));
  });
  nav.appendChild(navList);

  var bottom = document.createElement("div");
  bottom.className = "admin-sidebar__bottom";
  var logout = document.createElement("a");
  logout.className = "admin-sidebar__link";
  logout.href = ADMIN_ROOT + "auth/login.html";
  var logoutIcon = document.createElement("span");
  logoutIcon.className = "admin-sidebar__icon";
  logoutIcon.textContent = "🚪";
  logout.appendChild(logoutIcon);
  logout.appendChild(document.createTextNode(" Logout"));
  bottom.appendChild(logout);
  nav.appendChild(bottom);

  parentEl.insertBefore(nav, parentEl.firstChild);
  return nav;
};

/**
 * Build the admin topbar (title, then an optional back link and action
 * controls) into `parentEl`, ahead of its <main>. A page calls this before it
 * looks up an action control by id.
 *
 * @param {HTMLElement} parentEl
 * @param {string} title             e.g. "Edit Evidence"
 * @param {string|null} backLinkHref  e.g. "index.html"; null for no back link
 * @param {string|null} backLinkLabel e.g. "Evidence" -> renders "← Back to Evidence"
 * @param {Array<{label: string, variant: string, href?: string, id?: string}>} [actions]
 *   an item with `href` is a link, any other is a button
 * @returns {HTMLElement|null}
 */
AdminLayout.injectTopbar = function (
  parentEl,
  title,
  backLinkHref,
  backLinkLabel,
  actions = [],
) {
  if (!parentEl) {
    console.warn("AdminLayout.injectTopbar: parentEl is required.");
    return null;
  }

  var header = document.createElement("header");
  header.className = "admin-topbar";

  var h1 = document.createElement("h1");
  h1.className = "admin-topbar__title";
  h1.textContent = title;
  header.appendChild(h1);

  var actionBar = document.createElement("div");
  actionBar.className = "admin-topbar__actions";
  if (backLinkHref) {
    var backLink = document.createElement("a");
    backLink.className = "admin-btn admin-btn--sm admin-btn--ghost";
    backLink.href = backLinkHref;
    backLink.textContent = "← Back to " + backLinkLabel;
    actionBar.appendChild(backLink);
  }
  actions.forEach(function (action) {
    actionBar.appendChild(buildTopbarAction(action));
  });
  header.appendChild(actionBar);

  placeBeforeMain(parentEl, header);
  return header;
};
