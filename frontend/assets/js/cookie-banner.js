/**
 * Early entry for the cookie banner.
 *
 * main.js runs only after its whole import chain arrives, and on a first visit
 * the banner text can be the largest thing on screen. A page loads this file as
 * its first module script, so the banner waits for cookies.js alone. main.js
 * calls showConsentBanner() too; the second call does nothing.
 *
 * @module cookie-banner
 */

import { showConsentBanner } from './cookies.js';

showConsentBanner();
