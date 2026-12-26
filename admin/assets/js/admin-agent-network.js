// "Agent access" on the Settings page: the networks that the agent key works
// from. The page fires `settings:owner` for the owner only, because
// /agent-network answers 403 to anyone else. Reads the global Admin (admin.js).

function element(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

function button(label, kind, onClick) {
  const el = element("button", `admin-btn admin-btn--${kind} admin-btn--sm`, label);
  el.type = "button";
  el.addEventListener("click", onClick);
  return el;
}

/**
 * @param {HTMLElement} container
 * @returns {Promise<void>}
 */
export async function initAgentNetwork(container) {
  container.appendChild(element("h2", "admin-section-heading", "Agent access"));
  container.appendChild(
    element(
      "p",
      "admin-section-desc",
      "Your agent works only from the networks allowed here. After a move, ask your agent to try once, then allow the new address.",
    ),
  );
  const message = element("div", "cred-message");
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");
  const list = element("ul", "cred-list");
  container.appendChild(message);
  container.appendChild(list);

  async function act(request) {
    try {
      show((await request()).networks);
      message.textContent = "";
    } catch (error) {
      message.className = "cred-message cred-message--error";
      message.textContent = error.message;
    }
  }

  function show(networks) {
    list.textContent = "";
    for (const { allowed, tried, tried_at: triedAt } of networks) {
      if (allowed) list.appendChild(element("li", "cred-row", `Allowed: ${allowed}`));
      if (!tried || tried === allowed) continue;
      const when = new Date(triedAt).toLocaleString();
      const row = element("li", "cred-row");
      row.appendChild(element("span", "cred-row__id", `Refused: ${tried} (${when})`));
      row.appendChild(button("Allow", "primary", () => {
        if (!confirm(`Allow your agent from ${tried}? Do this only if your own agent just tried.`)) return;
        act(() => Admin.api.put("/agent-network", { address: tried }));
      }));
      list.appendChild(row);
    }
    if (networks.some((network) => network.allowed)) {
      const row = element("li", "cred-row");
      row.appendChild(button("Block all", "danger", () => act(() => Admin.api.del("/agent-network"))));
      list.appendChild(row);
    } else {
      list.appendChild(element("li", "cred-row", "No network is allowed yet."));
    }
  }

  await act(() => Admin.api.get("/agent-network"));
}

document.addEventListener("settings:owner", (event) => {
  const section = element("section", "settings-passkeys");
  event.detail.after(section);
  initAgentNetwork(section);
});
