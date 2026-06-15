// ── DOM refs ────────────────────────────────────────────────────────────────
const groupBtn   = document.getElementById("groupBtn");
const groupsList = document.getElementById("groupsList");
const emptyState = document.getElementById("emptyState");
const toast      = document.getElementById("toast");

// ── State ────────────────────────────────────────────────────────────────────
let toastTimer = null;

// ── Init ─────────────────────────────────────────────────────────────────────
loadGroups();

// ── Event listeners ──────────────────────────────────────────────────────────
groupBtn.addEventListener("click", async () => {
  groupBtn.disabled = true;
  groupBtn.innerHTML = `<span class="spinner"></span> Grouping…`;

  const res = await send("groupTabs");
  if (res?.ok) {
    showToast("✓ Tabs grouped");
    await loadGroups();
  } else {
    showToast("⚠ " + (res?.error || "Something went wrong"));
  }

  groupBtn.disabled = false;
  groupBtn.innerHTML = `<span class="btn-icon">⊞</span> Group All Tabs`;
});

// ── Core render ───────────────────────────────────────────────────────────────
async function loadGroups() {
  const res = await send("getGroups");
  if (!res?.ok) return;

  const groups = res.data;
  groupsList.innerHTML = "";

  if (!groups || groups.length === 0) {
    emptyState.style.display = "flex";
    groupsList.style.display = "none";
    return;
  }

  emptyState.style.display = "none";
  groupsList.style.display = "flex";

  // Sort: Jira groups first, then Confluence
  const jiraGroups = groups.filter(g => g.title?.startsWith("Jira ·"));
  const confGroups = groups.filter(g => g.title?.startsWith("Confluence ·"));

  if (jiraGroups.length) {
    groupsList.appendChild(sectionLabel("Jira Projects"));
    jiraGroups.forEach(g => groupsList.appendChild(buildGroupCard(g)));
  }

  if (confGroups.length) {
    groupsList.appendChild(sectionLabel("Confluence Spaces"));
    confGroups.forEach(g => groupsList.appendChild(buildGroupCard(g)));
  }
}

function sectionLabel(text) {
  const el = document.createElement("div");
  el.className = "section-label";
  el.textContent = text;
  return el;
}

function buildGroupCard(group) {
  const isJira = group.title?.startsWith("Jira ·");
  const displayTitle = group.title?.replace(/^(Jira · |Confluence · )/, "") || group.title;
  const tabCount = group.tabs?.length || 0;

  const card = document.createElement("div");
  card.className = "group-card";
  card.dataset.groupId = group.id;

  // ── Header ──────────────────────────────────────────────────────────────
  const header = document.createElement("div");
  header.className = "group-header";

  // Color dot
  const dot = document.createElement("span");
  dot.className = `color-dot ${group.color || "grey"}`;

  // Type badge
  const badge = document.createElement("span");
  badge.className = `group-badge ${isJira ? "jira" : "confluence"}`;
  badge.textContent = isJira ? "Jira" : "Wiki";

  // Title
  const title = document.createElement("span");
  title.className = "group-title";
  title.textContent = displayTitle;
  title.title = group.title;

  // Count
  const count = document.createElement("span");
  count.className = "group-count";
  count.textContent = `${tabCount} tab${tabCount !== 1 ? "s" : ""}`;

  // Chevron
  const chevron = document.createElement("span");
  chevron.className = "chevron";
  chevron.textContent = "▶";

  // Close button
  const closeBtn = document.createElement("button");
  closeBtn.className = "btn-close-group";
  closeBtn.textContent = "✕";
  closeBtn.title = "Close all tabs in this group";
  closeBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    await closeGroupHandler(group.id, group.title, card);
  });

  header.append(dot, badge, title, count, chevron, closeBtn);

  // ── Tab list ─────────────────────────────────────────────────────────────
  const tabList = document.createElement("div");
  tabList.className = "tab-list";

  // Start open if not collapsed
  if (!group.collapsed) {
    tabList.classList.add("open");
    chevron.classList.add("open");
  }

  (group.tabs || []).forEach(tab => {
    const item = document.createElement("div");
    item.className = "tab-item";
    item.title = tab.url;

    // Favicon
    if (tab.favIconUrl) {
      const img = document.createElement("img");
      img.className = "tab-favicon";
      img.src = tab.favIconUrl;
      img.onerror = () => { img.replaceWith(fallbackFavicon()); };
      item.appendChild(img);
    } else {
      item.appendChild(fallbackFavicon());
    }

    // Tab title
    const tabTitle = document.createElement("span");
    tabTitle.className = "tab-title";
    tabTitle.textContent = tab.title || tab.url;
    item.appendChild(tabTitle);

    item.addEventListener("click", () => {
      chrome.tabs.update(tab.id, { active: true });
      window.close();
    });

    tabList.appendChild(item);
  });

  // Toggle collapse on header click
  header.addEventListener("click", async (e) => {
    if (e.target === closeBtn) return;
    const isOpen = tabList.classList.toggle("open");
    chevron.classList.toggle("open", isOpen);
    await send("collapseGroup", { groupId: group.id, collapsed: !isOpen });
  });

  card.append(header, tabList);
  return card;
}

function fallbackFavicon() {
  const el = document.createElement("span");
  el.className = "tab-favicon-fallback";
  el.textContent = "○";
  return el;
}

async function closeGroupHandler(groupId, groupTitle, cardEl) {
  const res = await send("closeGroup", { groupId });
  if (res?.ok) {
    cardEl.style.transition = "opacity 0.2s, transform 0.2s";
    cardEl.style.opacity = "0";
    cardEl.style.transform = "translateX(10px)";
    setTimeout(() => {
      cardEl.remove();
      // Refresh to clean up section labels if needed
      loadGroups();
    }, 220);
    showToast(`✕ Closed "${groupTitle?.replace(/^(Jira · |Confluence · )/, "")}"`);
  } else {
    showToast("⚠ Could not close group");
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function send(action, extra = {}) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action, ...extra }, (resp) => {
      resolve(resp);
    });
  });
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}
