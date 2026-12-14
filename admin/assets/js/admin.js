// Shared admin helpers — API wrappers, DOM factories, formatters, and publish
// shortcuts. Pure vanilla JS, no framework dependencies (SR-2/SR-3).
// All API helpers enforce 401 → login redirect and surface structured errors.
//
// Admin pages load it as a classic script and call `Admin.*`. The raw fetch is
// in admin-http.js (JS-5), which must load too.

// Runs as a classic script in the browser (window is the global) and via
// node --test under CommonJS (no window) — fall back to `global` there.
var globalScope = typeof window !== "undefined" ? window : global;

globalScope.Admin = {};
var Admin = globalScope.Admin;

/* ─────────────────────────────────────────────────────────────────────────────
   API helpers
   Every method:
   - Redirects to auth/login.html on 401
   - Throws with a human-readable message on 4xx/5xx
   - Returns the parsed JSON body (204 returns null for DELETE)
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Extract a human-readable message from an error response body.
 * Accepts a string body ({ error: "..." }) and the sendError body of
 * api/lib/error-handler.js ({ error: { code, message, detail?, context? } }).
 * A field name from context is appended when the message does not name it,
 * because the toast shows only the message and the field would be lost.
 *
 * @param {*} body — parsed JSON body (may be {})
 * @param {number} status — HTTP status, used in the fallback message
 * @returns {string}
 */
function extractErrorMessage(body, status) {
  const err = body && body.error;
  if (typeof err === "string" && err) return err;
  if (err && typeof err === "object" && typeof err.message === "string" && err.message) {
    return withFieldName(err.message, err.context);
  }
  return "Request failed (" + status + ")";
}

/**
 * Append " (field: <name>)" to a message that does not already name the field.
 * Underscores are shown as spaces, because an admin reads this, and the message
 * is searched for both spellings, ignoring case.
 *
 * @param {string} message
 * @param {*} context — the error's context object (may be undefined)
 * @returns {string}
 */
function withFieldName(message, context) {
  const field = context && context.field;
  if (typeof field !== "string" || !field) return message;
  const lower = message.toLowerCase();
  const spaced = field.replace(/_/g, " ").toLowerCase();
  if (lower.includes(field.toLowerCase()) || lower.includes(spaced)) return message;
  return message + " (field: " + field.replace(/_/g, " ") + ")";
}

Admin.api = {
  BASE: "/api",

  /**
   * GET a JSON endpoint.
   * @param {string} url
   * @returns {Promise<any>}
   */
  async get(url) {
    const res = await AdminHttp.request(this.BASE + url);
    if (res.status === 401) {
      window.location.href = "/admin/auth/login.html";
      throw new Error("Unauthorized");
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(extractErrorMessage(body, res.status));
    }
    return res.json();
  },

  /**
   * POST JSON to an endpoint.
   * @param {string} url
   * @param {*} data
   * @returns {Promise<any>}
   */
  async post(url, data) {
    const res = await AdminHttp.request(this.BASE + url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.status === 401) {
      window.location.href = "/admin/auth/login.html";
      throw new Error("Unauthorized");
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(extractErrorMessage(body, res.status));
    }
    return res.json();
  },

  /**
   * PUT JSON to an endpoint.
   * @param {string} url
   * @param {*} data
   * @returns {Promise<any>}
   */
  async put(url, data) {
    const res = await AdminHttp.request(this.BASE + url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.status === 401) {
      window.location.href = "/admin/auth/login.html";
      throw new Error("Unauthorized");
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(extractErrorMessage(body, res.status));
    }
    return res.json();
  },

  /**
   * DELETE an endpoint.
   * @param {string} url
   * @returns {Promise<any>}  null on 204, parsed JSON otherwise.
   */
  async del(url) {
    const res = await AdminHttp.request(this.BASE + url, { method: "DELETE" });
    if (res.status === 401) {
      window.location.href = "/admin/auth/login.html";
      throw new Error("Unauthorized");
    }
    if (!res.ok && res.status !== 204) {
      const body = await res.json().catch(() => ({}));
      throw new Error(extractErrorMessage(body, res.status));
    }
    return res.status === 204 ? null : res.json();
  },
};

/* ─────────────────────────────────────────────────────────────────────────────
   DOM factories (JS-6: never innerHTML with API data; use element builders)
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Build a status badge element.
 * @param {number|boolean} publishedDraft  truthy = published, falsy = draft
 * @returns {HTMLSpanElement}
 */
Admin.statusBadge = function (publishedDraft) {
  const span = document.createElement("span");
  span.className =
    "admin-badge " +
    (publishedDraft ? "admin-badge--published" : "admin-badge--draft");
  span.textContent = publishedDraft ? "Published" : "Draft";
  return span;
};

/**
 * Build a type badge element (e.g. "evidence", "essays").
 * @param {string} type
 * @returns {HTMLSpanElement}
 */
Admin.typeBadge = function (type) {
  const span = document.createElement("span");
  span.className = "admin-badge admin-badge--type";
  span.textContent = type;
  return span;
};

/* ─────────────────────────────────────────────────────────────────────────────
   Pure formatters
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Format a number with locale-aware commas.
 * @param {number|string} n
 * @returns {string}
 */
Admin.formatNumber = function (n) {
  return Number(n).toLocaleString();
};

/**
 * Format an ISO date string to a readable short date.
 * @param {string|null|undefined} isoString
 * @returns {string}
 */
Admin.formatDate = function (isoString) {
  if (!isoString) return "\u2014";
  const d = new Date(isoString);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

/* ─────────────────────────────────────────────────────────────────────────────
   Link safety
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Whether a stored address is safe to use as an href: only an absolute http or
 * https URL, so a `javascript:` address never becomes a link. Allows the same
 * protocols as safeHref in frontend/assets/js/utils/safe-url.js, which admin
 * pages must not load (D-017). Called by admin-identifiers.js,
 * admin/news/index.html and admin/wikipedia/index.html.
 *
 * @param {*} value
 * @returns {boolean}
 */
Admin.isHttpUrl = function (value) {
  if (typeof value !== "string") return false;
  try {
    var protocol = new URL(value.trim()).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch (err) {
    return false;
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   String helpers
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Convert arbitrary text into a URL-safe slug. The result must pass the slug
 * pattern that the API checks: SLUG_PATTERN in api/routes/evidence.js and
 * api/lib/journal-field-validation.js.
 * @param {string} text
 * @returns {string}
 */
Admin.slugify = function (text) {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
};

/* ─────────────────────────────────────────────────────────────────────────────
   Publish / unpublish shortcuts
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Publish (set published_draft=1) for a given type and id.
 * @param {string} type  one of: evidence, essays, responses, historiography,
 *                       blog-posts, news-articles, wikipedia, popular-challenges,
 *                       academic-challenges, collections
 * @param {number|string} id
 * @returns {Promise<any>}
 */
Admin.publishItem = async function (type, id) {
  return Admin.api.post("/publish/" + type + "/" + id);
};

/**
 * Unpublish (set published_draft=0) for a given type and id.
 * @param {string} type
 * @param {number|string} id
 * @returns {Promise<any>}
 */
Admin.unpublishItem = async function (type, id) {
  return Admin.api.del("/publish/" + type + "/" + id);
};

/**
 * Write the public page of a record that was saved as published. POST and PUT
 * write no page (setup/ARCHITECTURE/publishing.md). It never throws: the record
 * is already saved, and a caller that reports a failed save invites a retry,
 * which makes a second record on a new-record page.
 * @param {string} type  a key of CONTENT_PAGES in api/config/content-pages.js
 * @param {number|string} id
 * @returns {Promise<string>} "" on success, else the message to show
 */
Admin.syncPublicPage = async function (type, id) {
  try {
    await Admin.publishItem(type, id);
    return "";
  } catch (err) {
    return "The record is saved, but its public page was not updated: " + err.message;
  }
};

/* ─────────────────────────────────────────────────────────────────────────────
   Image upload helper
   ───────────────────────────────────────────────────────────────────────────── */

/**
 * Upload an image file to the server. Client-side size guard (reject > 5 MB
 * before encoding), reads the File via FileReader to base64, POSTs to /uploads.
 * The response comes from api/routes/uploads.js: thumb_path is null if the
 * thumbnail failed, and display_path is null if that copy failed or was not
 * needed.
 * @param {File} file
 * @returns {Promise<{ image_path: string, thumb_path: string|null, display_path: string|null, width: number|null, height: number|null }>}
 */
Admin.uploadImage = async function (file) {
  if (!(file instanceof File)) {
    throw new Error("Expected a File object.");
  }

  var MAX_BYTES = 5 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    throw new Error(
      "File is too large (" +
        (file.size / (1024 * 1024)).toFixed(1) +
        " MB). Maximum is 5 MB.",
    );
  }

  var data = await new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () {
      // result is "data:image/png;base64,xxxxx" — strip the prefix
      var base64 = reader.result;
      if (typeof base64 === "string") {
        var commaIdx = base64.indexOf(",");
        if (commaIdx !== -1) base64 = base64.slice(commaIdx + 1);
      }
      resolve(base64);
    };
    reader.onerror = function () {
      reject(new Error("Failed to read file."));
    };
    reader.readAsDataURL(file);
  });

  return Admin.api.post("/uploads", { filename: file.name, data: data });
};

// CommonJS export for Node.js test runner (JS-2 — test the real module).
// The guard prevents errors in the browser where `module` is not defined.
if (typeof module !== "undefined" && module.exports) {
  module.exports = Admin;
}
