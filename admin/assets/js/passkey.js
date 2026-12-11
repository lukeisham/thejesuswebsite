// WebAuthn helpers and ceremonies for the sign-in, registration, invite and
// settings pages, which call them through the global `Passkey`.
//
// Every fetch-targeting URL MUST go through /api (the nginx proxy strips the
// prefix before forwarding to the Express server). Bare paths like
// /passkey/register/options will fail in production — never add one.

window.Passkey = {};
const Passkey = window.Passkey;

/* ── Pure helpers ─────────────────────────────────────────────────────────── */

/** Convert a base64url string to an ArrayBuffer. */
Passkey.base64urlToBuffer = function (base64url) {
  if (typeof base64url !== "string") throw new TypeError("Expected a string.");
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(base64 + padding);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return buffer;
};

/** Convert an ArrayBuffer (or Uint8Array) to a base64url string. */
Passkey.bufferToBase64url = function (buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i]);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

/**
 * Convert a DER-encoded SPKI ArrayBuffer to a PEM public-key string.
 * The API expects SPKI PEM (see routes/passkey.js scope note).
 */
Passkey.arrayBufferToPem = function (buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++)
    binary += String.fromCharCode(bytes[i]);
  const base64 = btoa(binary);
  const lines = [];
  for (let i = 0; i < base64.length; i += 64)
    lines.push(base64.slice(i, i + 64));
  return (
    "-----BEGIN PUBLIC KEY-----\n" +
    lines.join("\n") +
    "\n-----END PUBLIC KEY-----"
  );
};

/**
 * Extract the 4-byte sign counter from authenticatorData.
 * The counter lives at offset 33 (after the 32-byte RP ID hash and 1-byte flags)
 * and is a big-endian unsigned 32-bit integer.
 */
Passkey.extractSignCount = function (authenticatorData) {
  const bytes =
    authenticatorData instanceof Uint8Array
      ? authenticatorData
      : new Uint8Array(authenticatorData);
  return (
    ((bytes[33] << 24) | (bytes[34] << 16) | (bytes[35] << 8) | bytes[36]) >>> 0
  );
};

/**
 * Translate a WebAuthn ceremony failure into a specific, human-readable message.
 * navigator.credentials.create()/get() reject with DOMExceptions whose default
 * messages are opaque ("The operation either timed out or was not allowed…"),
 * so map the error name to what actually went wrong and what to do about it.
 *
 * @param {Error} error — the rejection from navigator.credentials.create/get
 * @param {"registration"|"login"} ceremony
 * @returns {string}
 */
Passkey.describeCredentialError = function (error, ceremony) {
  const name = error && error.name;
  switch (name) {
    case "NotAllowedError":
      return (
        "The passkey prompt was cancelled or timed out. Try again and " +
        "approve the prompt on your device."
      );
    case "InvalidStateError":
      return ceremony === "registration"
        ? "This device already has a passkey registered for this site."
        : "The authenticator is in an unexpected state. Try again.";
    case "SecurityError":
      return (
        "The browser blocked the passkey request: this page's domain does " +
        "not match the server's expected domain (RP ID)."
      );
    case "AbortError":
      return "The passkey request was interrupted. Try again.";
    case "NotSupportedError":
      return "Your browser or device does not support the requested passkey type.";
    default:
      return (
        (ceremony === "registration" ? "Registration" : "Sign-in") +
        " failed: " +
        ((error && error.message) || "unknown error.")
      );
  }
};

/**
 * POST a JSON body and return the Response. A network-level failure (server
 * down, offline) rejects from fetch with an unhelpful "Failed to fetch" —
 * rethrow it as something the status line can display meaningfully.
 *
 * @param {string} url
 * @param {object} body
 * @param {object} [extraHeaders]
 * @returns {Promise<Response>}
 */
Passkey.postJson = async function (url, body, extraHeaders) {
  try {
    return await AdminHttp.postJson(url, body, extraHeaders);
  } catch (err) {
    // AdminHttp.postJson already throws a typed error on network failure.
    // Re-throw so the ceremony flows can catch and display the message.
    throw err;
  }
};

/**
 * Read the error message from a failed API response, falling back to a
 * message that at least names the failed step and HTTP status.
 *
 * @param {Response} res — a non-ok Response
 * @param {string} step — e.g. "Sign-in verification"
 * @returns {Promise<string>}
 */
Passkey.readErrorMessage = async function (res, step) {
  const body = await res.json().catch(() => ({}));
  const err = body && body.error;
  // Legacy string bodies ({ error: "..." }) and structured sendError bodies
  // ({ error: { code, message, ... } }) both resolve to a readable message.
  if (typeof err === "string" && err) return err;
  if (err && typeof err === "object" && typeof err.message === "string" && err.message) {
    return err.message;
  }
  return step + " failed (HTTP " + res.status + ").";
};

/* ── Ceremony flows ──────────────────────────────────────────────────────── */

/**
 * Ask this device to create a passkey for the server's registration options.
 * admin-credentials.js calls it too.
 *
 * @param {object} serverOptions — from one of the three options routes
 * @returns {Promise<{id: string, clientDataJSON: string, publicKeyPem: string}>}
 *   The fields that each verify route reads.
 */
Passkey.createCredential = async function (serverOptions) {
  if (!navigator.credentials || !window.PublicKeyCredential) {
    throw new Error(
      "This browser does not support passkeys. Use a recent browser over HTTPS (or localhost).",
    );
  }

  let credential;
  try {
    credential = await navigator.credentials.create({
      publicKey: {
        challenge: Passkey.base64urlToBuffer(serverOptions.challenge),
        rp: { id: serverOptions.rp.id, name: serverOptions.rp.name },
        user: {
          id: Passkey.base64urlToBuffer(serverOptions.user.id),
          name: serverOptions.user.name,
          displayName: serverOptions.user.displayName,
        },
        pubKeyCredParams: serverOptions.pubKeyCredParams,
        timeout: serverOptions.timeout,
        attestation: "none",
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "preferred",
        },
      },
    });
  } catch (error) {
    throw new Error(Passkey.describeCredentialError(error, "registration"));
  }
  if (!credential) {
    throw new Error("The authenticator did not return a credential. Try again.");
  }

  const response = credential.response;
  if (
    typeof AuthenticatorAttestationResponse !== "undefined" &&
    !(response instanceof AuthenticatorAttestationResponse)
  ) {
    throw new Error("Unexpected credential response type.");
  }

  // getPublicKey() returns the SPKI DER bytes, which the server takes as PEM.
  const publicKeyBuffer =
    typeof response.getPublicKey === "function"
      ? response.getPublicKey()
      : null;
  if (!publicKeyBuffer) {
    throw new Error(
      "This browser did not expose the credential's public key. Try a recent Chrome, Safari, or Edge.",
    );
  }

  return {
    id: credential.id,
    clientDataJSON: Passkey.bufferToBase64url(response.clientDataJSON),
    publicKeyPem: Passkey.arrayBufferToPem(publicKeyBuffer),
  };
};

/**
 * Full passkey registration ceremony.
 *
 * 1. POST /api/passkey/register/options  (with x-setup-token)
 * 2. Passkey.createCredential()
 * 3. POST /api/passkey/register/verify
 *
 * @param {string} setupToken — from ?setupToken= in the URL
 * @returns {Promise<{success: true}>}  Resolves on success, rejects on failure.
 */
Passkey.registerPasskey = async function (setupToken) {
  const optionsRes = await Passkey.postJson(
    "/api/passkey/register/options",
    // "admin" is the owner's handle (OWNER_HANDLE in api/middleware/auth.js).
    { handle: "admin" },
    { "x-setup-token": setupToken },
  );

  if (!optionsRes.ok) {
    throw new Error(
      await Passkey.readErrorMessage(optionsRes, "Starting registration"),
    );
  }

  const serverOptions = await optionsRes.json();
  const created = await Passkey.createCredential(serverOptions);

  const verifyRes = await Passkey.postJson(
    "/api/passkey/register/verify",
    { handle: "admin", attemptId: serverOptions.attemptId, ...created },
    { "x-setup-token": setupToken },
  );

  if (!verifyRes.ok) {
    throw new Error(
      await Passkey.readErrorMessage(verifyRes, "Registration verification"),
    );
  }

  return { success: true };
};

/**
 * Register an invited editor's passkey. admin/assets/js/invite-page.js calls it.
 *
 * @param {string} token — from the invite link
 * @returns {Promise<{success: true}>}
 */
Passkey.acceptInvite = async function (token) {
  const optionsRes = await Passkey.postJson("/api/passkey/invite/options", {
    token,
  });
  if (!optionsRes.ok) {
    throw new Error(
      await Passkey.readErrorMessage(optionsRes, "Opening the invite"),
    );
  }

  const serverOptions = await optionsRes.json();
  const created = await Passkey.createCredential(serverOptions);

  const verifyRes = await Passkey.postJson("/api/passkey/invite/verify", {
    token,
    attemptId: serverOptions.attemptId,
    ...created,
  });
  if (!verifyRes.ok) {
    throw new Error(
      await Passkey.readErrorMessage(verifyRes, "Registration verification"),
    );
  }

  return { success: true };
};

/**
 * Full passkey login (assertion) ceremony.
 *
 * 1. POST /api/passkey/login/options
 * 2. navigator.credentials.get()
 * 3. POST /api/passkey/login/verify
 *
 * @returns {Promise<{success: true}>}  Resolves on success, rejects on failure.
 */
Passkey.loginWithPasskey = async function () {
  if (!navigator.credentials || !window.PublicKeyCredential) {
    throw new Error(
      "This browser does not support passkeys. Use a recent browser over HTTPS (or localhost).",
    );
  }

  // 1 — Request an assertion challenge.
  const optionsRes = await Passkey.postJson("/api/passkey/login/options", {});

  if (!optionsRes.ok) {
    throw new Error(
      await Passkey.readErrorMessage(optionsRes, "Starting sign-in"),
    );
  }

  const serverOptions = await optionsRes.json();

  // 2 — Ask the platform authenticator for an assertion.
  let credential;
  try {
    credential = await navigator.credentials.get({
      publicKey: {
        challenge: Passkey.base64urlToBuffer(serverOptions.challenge),
        rpId: serverOptions.rpId,
        timeout: serverOptions.timeout,
        userVerification: serverOptions.userVerification || "preferred",
        // WebAuthn browsers reject allowCredentials > 64 entries outright.
        // Cap on the client too as a safety net (the server also caps at 64,
        // but this protects against an older server build or any edge case).
        allowCredentials: (serverOptions.allowCredentials || [])
          .slice(0, 64)
          .map((credential) => ({
            type: credential.type,
            id: Passkey.base64urlToBuffer(credential.id),
          })),
      },
    });
  } catch (error) {
    throw new Error(Passkey.describeCredentialError(error, "login"));
  }
  if (!credential) {
    throw new Error(
      "The authenticator did not return a credential. Try again.",
    );
  }

  const response = credential.response;

  // 3 — Send the assertion to the server.
  const verifyRes = await Passkey.postJson("/api/passkey/login/verify", {
    attemptId: serverOptions.attemptId,
    id: credential.id,
    clientDataJSON: Passkey.bufferToBase64url(response.clientDataJSON),
    authenticatorData: Passkey.bufferToBase64url(response.authenticatorData),
    signature: Passkey.bufferToBase64url(response.signature),
    signCount: Passkey.extractSignCount(response.authenticatorData),
  });

  if (!verifyRes.ok) {
    throw new Error(
      await Passkey.readErrorMessage(verifyRes, "Sign-in verification"),
    );
  }

  return { success: true };
};
