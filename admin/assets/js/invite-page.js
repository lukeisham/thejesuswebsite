// Script of admin/auth/invite.html. The token comes after "#" in the link that
// admin-editors.js builds. Reads the global Passkey (passkey.js), which sends it.

const button = document.getElementById("accept-btn");
const status = document.getElementById("status");
const token = location.hash.slice(1);

function showMessage(message, type) {
  status.className = `auth-card__status auth-card__status--${type}`;
  status.textContent = message;
}

if (!token) {
  button.disabled = true;
  showMessage("This invite link is incomplete. Copy the whole link and open it again.", "error");
}

button.addEventListener("click", async () => {
  button.disabled = true;
  showMessage("Contacting your authenticator…", "loading");
  try {
    await Passkey.acceptInvite(token);
    showMessage("Passkey created. Opening the sign-in page…", "success");
    location.replace("login.html");
  } catch (error) {
    showMessage(error.message, "error");
    button.disabled = false;
  }
});
