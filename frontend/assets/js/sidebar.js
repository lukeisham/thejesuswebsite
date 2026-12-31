/**
 * Sidebar menu: adds the Admin item and marks the current page.
 *
 * main.js calls initSidebar() at page start and on popstate, and the
 * DOMContentLoaded listener below calls it too, so it must be safe to repeat.
 *
 * @module sidebar
 */

const ACTIVE_CLASS = "nav-item--active";
const NAV_ITEM_SELECTOR = ".nav-item, .sidebar a[href]";

/**
 * Add the Admin menu item and highlight the current page.
 *
 * @returns {void}
 */
export function initSidebar() {
  // Before the matching below, so the Admin link can be marked too.
  addAdminItem();

  // A page whose menu item is not its parent path names it in data-nav on
  // <body> (evidence/list.html sits under Search). The value must equal a menu
  // href, or nothing matches it exactly.
  const currentPath = document.body?.dataset.nav ?? window.location.pathname;

  const navItems = document.querySelectorAll(NAV_ITEM_SELECTOR);

  let bestMatch = null;
  let bestLength = 0;

  // The mark from the address before a popstate must not stay.
  navItems.forEach((item) => item.classList.remove(ACTIVE_CLASS));

  navItems.forEach((item) => {
    const href = item.getAttribute("href");
    if (!href) return;

    const fullPath = resolvePath(href);

    if (currentPath === fullPath) {
      bestMatch = item;
      bestLength = fullPath.length;
    } else if (
      fullPath !== "/" &&
      currentPath.startsWith(fullPath) &&
      fullPath.length > bestLength
    ) {
      // Parent nav match (e.g. /evidence/ matches /evidence/slug)
      bestMatch = item;
      bestLength = fullPath.length;
    }
  });

  if (bestMatch) {
    bestMatch.classList.add(ACTIVE_CLASS);
  }
}

/**
 * Append the Admin item to the menu, once.
 *
 * It is not in the HTML files, because AI tools that read raw HTML list it as
 * a section of the site. navigation.css pins it by the nav-item--admin class.
 */
function addAdminItem() {
  const nav = document.querySelector(".sidebar__nav");
  // A page with no sidebar, such as 404.html, has no menu to add to.
  if (!nav || nav.querySelector(".nav-item--admin")) return;

  const link = document.createElement("a");
  link.setAttribute("href", "/admin/");
  link.textContent = "Admin";

  const item = document.createElement("li");
  item.className = "nav-item nav-item--admin";
  item.appendChild(link);
  nav.appendChild(item);
}

/**
 * Resolve a nav item's href to an absolute path.
 *
 * @param {string} href - The raw href attribute value.
 * @returns {string} Absolute pathname.
 */
function resolvePath(href) {
  try {
    const url = new URL(href, window.location.origin);
    return url.pathname;
  } catch {
    return href;
  }
}

// For a page that imports this file without main.js.
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initSidebar);
}
