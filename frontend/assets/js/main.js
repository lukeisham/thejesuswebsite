/**
 * Main JS entry point.
 *
 * Imports and initialises all shared modules. Each concern stays in its own
 * file (SR-1). This file holds only wiring and the consent checks for what the
 * site records.
 *
 * @module main
 */

import { initSidebar } from './sidebar.js';
import { initHamburger } from './sidebar_hamburger.js';
import { initFooter } from './footer.js';
import { initBreadcrumbTrail } from './breadcrumb-trail.js';
import { showConsentBanner, getConsent } from './cookies.js';
import { recordPageView, recordWebVitals } from './api.js';
import { watchWebVitals } from './utils/web-vitals.js';
import { initLazyLoad } from './utils/lazy-load.js';
import { initEsvLinkGuard } from './utils/esv-link-guard.js';
import { initEsvVerseTooltip } from './utils/esv-verse-tooltip.js';
import { resetAiDeclarationOnReload } from './utils/ai-declaration.js';

// ─── Reduced-motion check ────────────────────────────────────────────────────
//
// Mirrors prefers-reduced-motion onto <html> as a class, so CSS rules can
// reference it. The class follows live changes made while the page is open.

function checkReducedMotion() {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const update = () => {
    document.documentElement.classList.toggle('reduced-motion', mq.matches);
  };
  update();
  mq.addEventListener('change', update);
}

// ─── Skip-link focus behaviour ───────────────────────────────────────────────

function initSkipLink() {
  const skipLink = document.querySelector('.skip-link');
  if (!skipLink) return;

  skipLink.addEventListener('click', (e) => {
    e.preventDefault();
    const target = document.querySelector(skipLink.getAttribute('href'));
    if (target) {
      target.setAttribute('tabindex', '-1');
      target.focus();
    }
  });
}

// ─── Page-view recording ─────────────────────────────────────────────────────
//
// Declined visitors are not recorded. cookies.js stores the choice,
// recordPageView in api.js posts to the analytics endpoint
// (setup/ARCHITECTURE/analytics.md describes the flow).

function recordPageViewIfAllowed() {
  if (getConsent() === false) return;
  recordPageView(window.location.pathname);
}

// ─── Speed measurement ────────────────────────────────────────────────────────
//
// The same choice covers it. It is read again at send time, because a visitor
// can decline after the page has loaded.

function watchWebVitalsIfAllowed() {
  if (getConsent() === false) return;
  const page = window.location.pathname;
  watchWebVitals((vitals) => {
    if (getConsent() !== false) recordWebVitals(page, vitals);
  });
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────

function init() {
  checkReducedMotion();
  initSkipLink();
  initSidebar();
  initHamburger();
  initFooter();
  initBreadcrumbTrail();
  showConsentBanner();
  initLazyLoad();
  // Both listen on the document, so links added after load need no re-wiring.
  initEsvLinkGuard();
  initEsvVerseTooltip();
  // Runs before about.js reads the choice: module scripts run in page order.
  resetAiDeclarationOnReload();

  recordPageViewIfAllowed();
  watchWebVitalsIfAllowed();

  window.addEventListener('popstate', () => {
    recordPageViewIfAllowed();
    initSidebar();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
