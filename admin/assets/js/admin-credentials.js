// Passkey management for the signed-in admin, on the Settings page.
// All API data goes in through textContent (JS-6).
//
// Classic script: admin.js declares the global Admin and must load first. A
// top-level `Admin` here would be a second declaration, and the browser would
// then drop this whole file. admin/settings/index.html calls
// Admin.Credentials.init(), and passkey.js supplies the WebAuthn helpers.

Admin.Credentials = {};
const Cred = Admin.Credentials;

let container = null;

async function fetchCredentials() {
  return Admin.api.get("/passkey/credentials");
}

async function requestAddOptions() {
  return Admin.api.post("/passkey/credentials/add/options");
}

async function verifyAddCredential(payload) {
  return Admin.api.post("/passkey/credentials/add/verify", payload);
}

async function deleteCredential(id) {
  return Admin.api.del("/passkey/credentials/" + id);
}

/**
 * @param {string|null} isoString
 * @returns {string}
 */
function formatLastUsed(isoString) {
  if (!isoString) return "Never used";
  const d = new Date(isoString);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * @param {Array} credentials — from GET /api/passkey/credentials
 */
function renderCredentials(credentials) {
  container.innerHTML = "";

  const heading = document.createElement("h2");
  heading.className = "admin-section-heading";
  heading.textContent = "Passkeys";
  container.appendChild(heading);

  const desc = document.createElement("p");
  desc.className = "admin-section-desc";
  desc.textContent =
    "Manage your registered passkeys. You can add a second device or remove a lost one — at least one passkey must remain.";
  container.appendChild(desc);

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "admin-btn admin-btn--primary cred-add-btn";
  addBtn.textContent = "Add a Passkey";
  addBtn.addEventListener("click", handleAddPasskey);
  container.appendChild(addBtn);

  const msg = document.createElement("div");
  msg.id = "cred-message";
  msg.className = "cred-message";
  msg.setAttribute("role", "status");
  msg.setAttribute("aria-live", "polite");
  container.appendChild(msg);

  if (!credentials || credentials.length === 0) {
    const empty = document.createElement("p");
    empty.className = "cred-empty";
    empty.textContent = "No passkeys registered. Add one to get started.";
    container.appendChild(empty);
    return;
  }

  const list = document.createElement("ul");
  list.className = "cred-list";
  credentials.forEach(function (cred) {
    list.appendChild(buildCredentialRow(cred));
  });
  container.appendChild(list);
}

/**
 * @param {object} cred
 * @returns {HTMLLIElement}
 */
function buildCredentialRow(cred) {
  const li = document.createElement("li");
  li.className = "cred-row";

  const idSpan = document.createElement("span");
  idSpan.className = "cred-row__id";
  const cid = cred.credential_id || "";
  const excerpt =
    cid.length > 20
      ? cid.slice(0, 12) + "\u2026" + cid.slice(-4)
      : cid;
  idSpan.textContent = excerpt;
  li.appendChild(idSpan);

  const dateSpan = document.createElement("span");
  dateSpan.className = "cred-row__date";
  dateSpan.textContent = formatLastUsed(cred.last_used_at);
  li.appendChild(dateSpan);

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "admin-btn admin-btn--danger admin-btn--sm cred-row__delete";
  delBtn.textContent = "Remove";
  delBtn.addEventListener("click", function () {
    handleDeleteCredential(cred.id, cred.credential_id);
  });
  li.appendChild(delBtn);

  return li;
}

async function handleAddPasskey() {
  const msg = document.getElementById("cred-message");
  if (!msg) return;

  msg.className = "cred-message cred-message--loading";
  msg.textContent = "Requesting registration challenge\u2026";

  try {
    if (!navigator.credentials || !window.PublicKeyCredential) {
      throw new Error(
        "This browser does not support passkeys. Use a recent browser over HTTPS (or localhost).",
      );
    }

    // These routes need a session, not the setup token that registration uses.
    const options = await requestAddOptions();

    msg.textContent = "Contacting your authenticator\u2026";

    let credential;
    try {
      credential = await navigator.credentials.create({
        publicKey: {
          challenge: Passkey.base64urlToBuffer(options.challenge),
          rp: { id: options.rp.id, name: options.rp.name },
          user: {
            id: Passkey.base64urlToBuffer(options.user.id),
            name: options.user.name,
            displayName: options.user.displayName,
          },
          pubKeyCredParams: options.pubKeyCredParams,
          timeout: options.timeout,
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
    const publicKeyBuffer =
      typeof response.getPublicKey === "function"
        ? response.getPublicKey()
        : null;
    if (!publicKeyBuffer) {
      throw new Error(
        "This browser did not expose the credential's public key. Try a recent Chrome, Safari, or Edge.",
      );
    }

    msg.textContent = "Verifying credential\u2026";
    await verifyAddCredential({
      attemptId: options.attemptId,
      id: credential.id,
      clientDataJSON: Passkey.bufferToBase64url(response.clientDataJSON),
      publicKeyPem: Passkey.arrayBufferToPem(publicKeyBuffer),
    });

    msg.className = "cred-message cred-message--success";
    msg.textContent = "Passkey added successfully.";
    await refresh();
  } catch (error) {
    msg.className = "cred-message cred-message--error";
    msg.textContent = error.message;
  }
}

/**
 * @param {number} id — primary key
 * @param {string} credentialId — WebAuthn credential ID (for the confirm message)
 */
async function handleDeleteCredential(id, credentialId) {
  const msg = document.getElementById("cred-message");
  if (!msg) return;

  const excerpt =
    credentialId && credentialId.length > 20
      ? credentialId.slice(0, 12) + "\u2026" + credentialId.slice(-4)
      : credentialId;

  if (!confirm("Remove passkey \u201c" + excerpt + "\u201d?")) return;

  msg.className = "cred-message cred-message--loading";
  msg.textContent = "Removing\u2026";

  try {
    await deleteCredential(id);
    msg.className = "cred-message cred-message--success";
    msg.textContent = "Passkey removed.";
    await refresh();
  } catch (error) {
    msg.className = "cred-message cred-message--error";
    msg.textContent = error.message;
  }
}

async function refresh() {
  try {
    const credentials = await fetchCredentials();
    renderCredentials(credentials);
  } catch (error) {
    container.innerHTML = "";
    const err = document.createElement("div");
    err.className = "admin-error";
    err.setAttribute("role", "alert");
    err.textContent = "Failed to load passkeys: " + error.message;
    container.appendChild(err);
  }
}

/**
 * Call once, after the page has built the element.
 * @param {HTMLElement} el
 * @returns {void}
 */
Cred.init = function (el) {
  container = el;
  refresh();
};
