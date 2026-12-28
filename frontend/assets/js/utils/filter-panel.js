/**
 * Grouped filter chips: a lead chip opens one group, and the Filters button
 * opens or closes them all.
 *
 * Used by evidence-list.js and search.js, whose pages share the markup: a
 * `data-action="filter-toggle"` button, and `.filter-group__lead` buttons that
 * each name their chips in `aria-controls`. Open groups are kept in
 * sessionStorage, so a Back visit finds them as they were.
 *
 * @module utils/filter-panel
 */

const STORAGE_KEY = "filter_groups_open";
// "All" record types filters nothing, so it does not open its group.
const CHOSEN = '.filter-chip--active:not([data-type="all"])';

function readOpen() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function saveOpen(leads) {
  const open = leads.filter(isOpen).map((lead) => lead.getAttribute("aria-controls"));
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(open));
  } catch {
    /* storage blocked: the groups still work */
  }
}

const isOpen = (lead) => lead.getAttribute("aria-expanded") === "true";

/**
 * Initialise the grouped filters. Call after the page marks its active chips,
 * so that a group with a chosen chip starts open.
 *
 * @returns {void}
 */
export function initFilterPanel() {
  const toggle = document.querySelector('[data-action="filter-toggle"]');
  const panel = toggle && document.getElementById(toggle.getAttribute("aria-controls"));
  if (!panel) {
    console.warn("filter-panel: no filter toggle with a panel on this page");
    return;
  }

  const leads = [...panel.querySelectorAll(".filter-group__lead")];
  const itemsOf = (lead) => document.getElementById(lead.getAttribute("aria-controls"));
  const setOpen = (lead, open) => {
    lead.setAttribute("aria-expanded", String(open));
    itemsOf(lead).hidden = !open;
  };
  const syncToggle = () => toggle.setAttribute("aria-expanded", String(leads.every(isOpen)));

  const stored = readOpen();
  for (const lead of leads) {
    setOpen(lead, stored.includes(lead.getAttribute("aria-controls")) || Boolean(itemsOf(lead).querySelector(CHOSEN)));
  }
  syncToggle();

  const changed = () => {
    syncToggle();
    saveOpen(leads);
  };
  for (const lead of leads) {
    lead.addEventListener("click", () => {
      setOpen(lead, !isOpen(lead));
      changed();
    });
  }
  toggle.addEventListener("click", () => {
    const open = !leads.every(isOpen);
    for (const lead of leads) setOpen(lead, open);
    changed();
  });
}
