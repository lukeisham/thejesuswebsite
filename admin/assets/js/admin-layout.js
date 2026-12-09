// Builds the admin-shell sidebar and topbar. The menu is one table here, so a
// menu change is one edit for each page that calls these functions. Built with
// DOM factories (JS-6).
//
// Used by the list, create and edit pages one directory below admin/. Every
// relative href assumes that depth, so a page at another depth gets dead links.

window.AdminLayout = {};

var AdminLayout = window.AdminLayout;

// A `self` item owns the directory admin/<key>/. The two challenge items are
// nested under admin/debate/, so their href is shorter from a debate page.
var NAV_ITEMS = [
  { key: "dashboard", icon: "📊", label: "Dashboard", href: "../index.html" },
  { key: "evidence", icon: "📋", label: "Evidence", self: true },
  { key: "collections", icon: "📁", label: "Collections", self: true },
  { key: "resources", icon: "📚", label: "Resources", self: true },
  { key: "wikipedia", icon: "📖", label: "Wikipedia", self: true },
  { key: "essays", icon: "✍️", label: "Essays", self: true },
  { key: "debate", icon: "🗣️", label: "Responses", self: true },
  {
    key: "popular-challenges",
    icon: "📢",
    label: "Popular Challenges",
    underDebate: true,
    dir: "popular-challenges",
  },
  {
    key: "academic-challenges",
    icon: "🎓",
    label: "Academic Challenges",
    underDebate: true,
    dir: "academic-challenges",
  },
  { key: "historiography", icon: "🏛️", label: "Historiography", self: true },
  { key: "blog", icon: "📰", label: "Blog", self: true },
  { key: "identifiers", icon: "🏷️", label: "Identifiers", self: true },
  { key: "news", icon: "📡", label: "News", self: true },
  {
    key: "maps",
    icon: "🗺️",
    label: "Maps Editor",
    href: "../diagrams/maps.html",
  },
  {
    key: "arbor",
    icon: "🌳",
    label: "Arbor Editor",
    href: "../diagrams/arbor.html",
  },
  {
    key: "timeline",
    icon: "⏳",
    label: "Timeline Editor",
    href: "../diagrams/timeline.html",
  },
  {
    key: "analytics",
    icon: "📈",
    label: "Analytics",
    href: "../analytics.html",
  },
  { key: "settings", icon: "⚙️", label: "Settings", self: true },
];

function hrefFor(item, activeSection) {
  if (item.underDebate) {
    return activeSection === "debate"
      ? item.dir + "/index.html"
      : "../debate/" + item.dir + "/index.html";
  }
  if (item.self) {
    return item.key === activeSection
      ? "index.html"
      : "../" + item.key + "/index.html";
  }
  return item.href;
}

function buildLink(item, activeSection) {
  var a = document.createElement("a");
  var isActive = item.self && item.key === activeSection;
  a.className =
    "admin-sidebar__link" + (isActive ? " admin-sidebar__link--active" : "");
  a.href = hrefFor(item, activeSection);

  var icon = document.createElement("span");
  icon.className = "admin-sidebar__icon";
  icon.textContent = item.icon;
  a.appendChild(icon);
  a.appendChild(document.createTextNode(" " + item.label));

  return a;
}

// The shell grid places the frame by column, but tab and reading order follow
// the DOM, so the frame goes ahead of the page's <main>.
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
 * Build the admin sidebar nav into `parentEl`, ahead of its <main>.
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
  logout.href = "../auth/login.html";
  var logoutIcon = document.createElement("span");
  logoutIcon.className = "admin-sidebar__icon";
  logoutIcon.textContent = "🚪";
  logout.appendChild(logoutIcon);
  logout.appendChild(document.createTextNode(" Logout"));
  bottom.appendChild(logout);
  nav.appendChild(bottom);

  placeBeforeMain(parentEl, nav);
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
