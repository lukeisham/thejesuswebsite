// The challenge list of popular-challenges/index.html and academic-challenges/index.html.
// Needs the Admin and AdminAuth globals, which each page loads before this module.

import { readChallengeType } from "./challenge-types.js";

const type = readChallengeType();
const noun = `${type.adjective.toLowerCase()} challenge`;

async function showPage() {
  AdminLayout.injectSidebar(document.querySelector(".admin-shell"), type.resource);
  const main = document.getElementById('challenge-content');
  const loadingEl = document.getElementById('challenge-loading');

  const ok = await AdminAuth.requireSession();
  if (!ok) {
    main.innerHTML = '<div class="admin-error" role="alert">Unable to verify session. Please check your connection and try again.</div>';
    return;
  }

  try {
    const data = await Admin.api.get(`/${type.resource}/admin`);
    main.removeChild(loadingEl);

    const items = Array.isArray(data) ? data : [];

    if (items.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'admin-empty';
      emptyEl.setAttribute('role', 'status');
      emptyEl.textContent = `No ${noun}s yet.`;
      main.appendChild(emptyEl);
      return;
    }

    items.sort(function (a, b) {
      return (a.challenge_rank_number || 0) - (b.challenge_rank_number || 0);
    });

    const wrapper = document.createElement('div');
    wrapper.className = 'admin-table-wrapper';

    const table = document.createElement('table');
    table.className = 'admin-table';

    const thead = document.createElement('thead');
    const hRow = document.createElement('tr');
    ['Title', 'Rank', 'Status', 'Edit'].forEach(function (label) {
      const th = document.createElement('th');
      th.textContent = label;
      hRow.appendChild(th);
    });
    thead.appendChild(hRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    items.forEach(function (c) {
      const tr = document.createElement('tr');

      const tdTitle = document.createElement('td');
      const link = document.createElement('a');
      link.href = 'edit-[id].html?id=' + c.id;
      link.textContent = c.challenge_title || c.slug || '(untitled)';
      link.style.cssText = 'color:var(--admin-accent);text-decoration:none;font-weight:var(--admin-font-weight-medium);';
      tdTitle.appendChild(link);
      tr.appendChild(tdTitle);

      const tdRank = document.createElement('td');
      tdRank.textContent = c.challenge_rank_number != null ? String(c.challenge_rank_number) : '\u2014';
      tr.appendChild(tdRank);

      const tdStatus = document.createElement('td');
      tdStatus.appendChild(Admin.statusBadge(c.published_draft));
      tr.appendChild(tdStatus);

      const tdEdit = document.createElement('td');
      const editBtn = document.createElement('a');
      editBtn.className = 'admin-btn admin-btn--sm admin-btn--secondary';
      editBtn.href = 'edit-[id].html?id=' + c.id;
      editBtn.textContent = 'Edit';
      tdEdit.appendChild(editBtn);
      tr.appendChild(tdEdit);

      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    wrapper.appendChild(table);
    main.appendChild(wrapper);

  } catch (err) {
    loadingEl.remove();
    const errorEl = document.createElement('div');
    errorEl.className = 'admin-error';
    errorEl.setAttribute('role', 'alert');
    errorEl.textContent = `Failed to load ${noun}s: ${err.message}`;
    main.appendChild(errorEl);
  }
}

document.addEventListener("DOMContentLoaded", showPage);
