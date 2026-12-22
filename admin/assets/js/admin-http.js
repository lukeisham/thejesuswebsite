/* (JS-5) — this file is the ONLY file in admin/ allowed to call raw fetch(). */

// Admin HTTP wrapper — provides a single, typed fetch facade so error-handling
// and 401-redirect logic are centralized. Every other admin JS file must go
// through AdminHttp.request or AdminHttp.postJson instead of calling
// raw fetch() directly.

window.AdminHttp = {};
const AdminHttp = window.AdminHttp;

// Loads admin-toasts.js on every page that calls the API, so no failed request goes
// unseen. The URL is this script's own, renamed: it keeps the deploy's `?v=` stamp,
// so it is the same module a page's own tag loads, and never a stale cached copy.
if (typeof document !== "undefined" && document.currentScript?.src) {
  const bridge = document.createElement("script");
  bridge.type = "module";
  bridge.src = document.currentScript.src.replace("admin-http.js", "admin-toasts.js");
  document.head?.appendChild(bridge);
}

async function reportFailure(url, options, response) {
  let error;
  try {
    error = (await response?.clone().json())?.error;
  } catch (parseError) {
    console.warn("AdminHttp: no JSON error body from", url, parseError);
  }
  const request = {
    method: options?.method,
    url,
    status: response?.status,
    code: error?.code,
    message: typeof error === "string" ? error : error?.message,
  };
  const send = () => window.noteFailedRequest(request, { announce: true });
  if (window.noteFailedRequest) send();
  else window.addEventListener?.("admin-toasts-ready", send, { once: true });
}

/**
 * Low-level request wrapper around fetch(). Catches network errors and throws a
 * typed error with a user-friendly message. Returns the Response unchanged on
 * success so callers can inspect .status, .ok, .json(), etc.
 *
 * @param {string} url
 * @param {RequestInit} [options]
 * @returns {Promise<Response>}
 */
AdminHttp.request = async function (url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (networkError) {
    // An aborted request is the page's own choice, not a failure.
    if (networkError?.name !== "AbortError") await reportFailure(url, options);
    throw new Error(
      "Could not reach the server. Check your connection and try again.",
    );
  }

  // 401 is left out: it redirects, or the sign-in page shows its own message.
  if (!response.ok && response.status !== 401) {
    await reportFailure(url, options, response);
  }

  // (JS-2) 401 auto-redirect for expired sessions.
  // Guard: don't redirect if we're already on the login page.
  if (
    response.status === 401 &&
    !window.location.pathname.endsWith("/auth/login.html")
  ) {
    window.location.href = "../auth/login.html";
  }

  return response;
};

/**
 * Convenience wrapper that POSTs a JSON body. Sets Content-Type and
 * stringifies the body automatically.
 *
 * @param {string} url
 * @param {object} body
 * @param {object} [extraHeaders]
 * @returns {Promise<Response>}
 */
AdminHttp.postJson = async function (url, body, extraHeaders) {
  return AdminHttp.request(url, {
    method: "POST",
    headers: Object.assign(
      { "Content-Type": "application/json" },
      extraHeaders,
    ),
    body: JSON.stringify(body),
  });
};
