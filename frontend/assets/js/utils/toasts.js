/**
 * Toast notification system with queue, stacking, auto-dismiss, and manual dismiss.
 * An error toast is also the bug report: its Copy button gathers what a fixer needs.
 * api.js and admin-http.js (through admin-toasts.js) report failed requests here.
 *
 * @module utils/toasts
 */

import { createElement } from './dom.js';

/** @type {'success'|'error'|'warning'|'info'} */
const VARIANTS = ['success', 'error', 'warning', 'info'];

// Long enough to read. 0 keeps a toast open: an error must still be there to copy.
const DISMISS_DELAYS = {
  success: 4000,
  info: 4000,
  warning: 7000,
  error: 0,
};

const MAX_VISIBLE = 3;
// A request that failed this recently is taken to be the cause of an error toast.
const RECENT_FAILURE_MS = 10000;
// Time for a caller to show its own, better worded toast before the fallback one.
const ANNOUNCE_DELAY_MS = 500;

let container = null;
let queue = [];
let visible = [];
let failures = [];
let announcements = [];

function getContainer() {
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'false');
    document.body.appendChild(container);
  }
  return container;
}

function dismissToast(toastEl) {
  if (!toastEl || !toastEl.parentNode) return;
  if (toastEl.classList.contains('toast--dismissing')) return;

  const index = visible.indexOf(toastEl);
  if (index !== -1) visible.splice(index, 1);

  const remove = () => {
    if (toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
  };
  toastEl.addEventListener('transitionend', remove, { once: true });
  // Fallback: transitionend may never fire (reduced motion, hidden tab)
  setTimeout(remove, 400);

  toastEl.classList.add('toast--dismissing');
  processQueue();
}

function processQueue() {
  while (queue.length > 0) {
    if (visible.length >= MAX_VISIBLE) {
      // Toasts that never time out would otherwise hold the queue for ever.
      const stuck = visible.find((el) => el.dataset.persistent);
      if (stuck) dismissToast(stuck);
      else return;
      continue;
    }
    const item = queue.shift();
    const toastEl = createToastElement(item.message, item.variant, item.details, item.context);
    toastEl.dataset.key = item.key;
    if (item.duration <= 0) toastEl.dataset.persistent = 'true';
    visible.push(toastEl);
    getContainer().appendChild(toastEl);

    // Trigger slide-up animation
    requestAnimationFrame(() => {
      toastEl.classList.add('toast--visible');
    });

    // Auto-dismiss
    if (item.duration > 0) {
      setTimeout(() => dismissToast(toastEl), item.duration);
    }
  }
}

/** The lines that only the copied report needs, so the toast itself stays readable. */
function reportContext() {
  const cutoff = Date.now() - RECENT_FAILURE_MS;
  failures = failures.filter((failure) => failure.at >= cutoff);
  return [
    `Page: ${globalThis.location?.pathname ?? 'unknown'}`,
    `Time: ${new Date().toISOString()}`,
    ...failures.map(({ line }) => `Request: ${line}`),
  ].join('\n');
}

/**
 * Record a failed request for the Copy text of the error toast that follows it.
 *
 * @param {Object} request
 * @param {string} [request.method]
 * @param {string} request.url - The query string is left out of the report.
 * @param {number} [request.status] - 0 or absent when no response arrived.
 * @param {string} [request.code] - The registry code from the response body.
 * @param {string} [request.message] - The server's human explanation.
 * @param {Object} [options]
 * @param {boolean} [options.announce] - Show a toast if the caller shows none, so
 *   that a screen which only prints the error in a form still offers Copy.
 * @returns {void}
 */
export function noteFailedRequest({ method = 'GET', url, status, code, message }, { announce = false } = {}) {
  const path = String(url).split('?')[0];
  const outcome = status ? [status, code].filter(Boolean).join(' ') : 'no response';
  failures.push({ at: Date.now(), line: `${method.toUpperCase()} ${path} -> ${outcome}` });
  if (!announce) return;
  const text = message || (status ? `Request failed (${status})` : 'Could not reach the server.');
  announcements.push(setTimeout(() => showToast(text, 'error'), ANNOUNCE_DELAY_MS));
}

/**
 * Copies an error report so it can be pasted to whoever fixes it.
 * A failed write is logged, not retried: the toast stays up and the text is still selectable.
 */
async function copyErrorText(text, copyButton) {
  try {
    await navigator.clipboard.writeText(text);
    copyButton.textContent = 'Copied';
    copyButton.setAttribute('aria-label', 'Copied to clipboard');
  } catch (error) {
    console.warn('showToast: could not copy error text to the clipboard', error);
  }
}

function createErrorElements(message, details, context) {
  const report = [message, details, context].filter(Boolean).join('\n\n');
  const copyButton = createElement('button', {
    type: 'button',
    className: 'toast__copy',
    'aria-label': 'Copy error report to clipboard',
    textContent: 'Copy',
    onclick() { copyErrorText(report, copyButton); },
  });
  if (!details) return [copyButton];
  return [
    createElement('span', { className: 'toast__details', textContent: details }),
    copyButton,
  ];
}

function createToastElement(message, variant, details, context) {
  const variantClass = `toast--${variant}`;
  const errorElements = variant === 'error' ? createErrorElements(message, details, context) : [];

  const el = createElement('div', {
    className: `toast ${variantClass}`,
    role: 'alert',
  }, [
    createElement('span', { className: 'toast__message' }, [message]),
    ...errorElements,
    createElement('button', {
      className: 'toast__dismiss',
      'aria-label': 'Dismiss',
      onclick() { dismissToast(el); },
    }),
  ]);

  // Use Feather x icon
  const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  iconSvg.setAttribute('class', 'toast__dismiss-icon');
  iconSvg.setAttribute('width', '16');
  iconSvg.setAttribute('height', '16');
  iconSvg.setAttribute('viewBox', '0 0 24 24');
  iconSvg.setAttribute('fill', 'none');
  iconSvg.setAttribute('stroke', 'currentColor');
  iconSvg.setAttribute('stroke-width', '2');
  iconSvg.innerHTML = '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>';
  el.querySelector('.toast__dismiss').appendChild(iconSvg);

  return el;
}

/**
 * Show a toast notification.
 *
 * @param {string} message - The toast message text.
 * @param {'success'|'error'|'warning'|'info'} [variant='info']
 * @param {Object} [options]
 * @param {number} [options.duration] - Override auto-dismiss duration in ms. Use 0 to disable.
 * @param {string} [options.details] - Technical detail shown under an error and added to the
 *   Copy text. Ignored for other variants.
 *
 * @example
 * showToast('Item saved', 'success');
 * showToast('Network error', 'error');
 * showToast('Could not save', 'error', { details: 'E-PERSIST-001: disk full' });
 */
export function showToast(message, variant = 'info', { duration, details } = {}) {
  if (typeof message !== 'string' || message.length === 0) return;
  if (!VARIANTS.includes(variant)) {
    console.warn(`showToast: unknown variant "${variant}", falling back to "info"`);
    variant = 'info';
  }

  const autoDuration = duration !== undefined ? duration : DISMISS_DELAYS[variant];

  const errorDetails = variant === 'error' && typeof details === 'string' ? details : '';
  const key = `${variant}\n${message}\n${errorDetails}`;
  let context = '';
  if (variant === 'error') {
    announcements.forEach((timer) => clearTimeout(timer));
    announcements = [];
    context = reportContext();
    const open = visible.some((el) => el.dataset.key === key) || queue.some((item) => item.key === key);
    if (autoDuration <= 0 && open) return;
  }
  queue.push({ message, variant, duration: autoDuration, details: errorDetails, context, key });
  processQueue();
}

// A script crash otherwise shows nothing: a button just does nothing. Errors with no
// Error object, or from another origin (browser extensions), are not this site's.
function showCrash(error, source = '') {
  if (!error || error.name === 'AbortError') return;
  if (source && !source.startsWith(window.location.origin)) return;
  showToast('Something on this page stopped working.', 'error', {
    details: String(error.stack || error).split('\n').slice(0, 4).join('\n'),
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener?.('error', (event) => showCrash(event.error, event.filename));
  window.addEventListener?.('unhandledrejection', (event) => showCrash(event.reason));
}
