// Tab Grouper for Jira & Confluence - Background Service Worker

// Color palette for groups (cycles through these)
const GROUP_COLORS = [
  "blue", "red", "yellow", "green", "pink", "purple", "cyan", "orange"
];

// Track assigned colors per group name
let groupColorMap = {};
let colorIndex = 0;

function getColorForGroup(name) {
  if (!groupColorMap[name]) {
    groupColorMap[name] = GROUP_COLORS[colorIndex % GROUP_COLORS.length];
    colorIndex++;
  }
  return groupColorMap[name];
}

// ─── URL parsers ─────────────────────────────────────────────────────────────

/**
 * Detect if a URL is a Jira tab and return the project key.
 * Supports:
 *   - /browse/PROJ-123
 *   - /jira/software/projects/PROJ/...
 *   - /jira/core/projects/PROJ/...
 *   - /jira/servicedesk/projects/PROJ/...
 *   - /jira/people/team/... → "Jira People"
 *   - General /jira/* paths → "Jira"
 */
function parseJiraTab(url) {
  try {
    const u = new URL(url);
    const path = u.pathname;

    // /browse/PROJ-123  or  /browse/PROJ
    const browseMatch = path.match(/\/browse\/([A-Z][A-Z0-9_]+?)(?:-\d+)?(\/|$|\?)/);
    if (browseMatch) return { type: "jira", group: `Jira · ${browseMatch[1]}` };

    // /jira/(software|core|servicedesk|work-management)/projects/PROJ
    const projectMatch = path.match(/\/jira\/[^/]+\/projects\/([A-Z][A-Z0-9_]+)/);
    if (projectMatch) return { type: "jira", group: `Jira · ${projectMatch[1]}` };

    // /jira/people or /jira/your-work etc — generic Jira pages
    if (path.startsWith("/jira")) return { type: "jira", group: "Jira · Dashboard" };

    return null;
  } catch {
    return null;
  }
}

/**
 * Detect if a URL is a Confluence tab and return the space key.
 * Supports:
 *   - /wiki/spaces/SPACEKEY/...
 *   - /display/SPACEKEY/...  (older Confluence)
 *   - /wiki/home → "Confluence · Home"
 *   - /wiki/* → "Confluence · Dashboard"
 */
function parseConfluenceTab(url) {
  try {
    const u = new URL(url);
    const path = u.pathname;

    // /wiki/spaces/SPACEKEY/...
    const wikiSpaceMatch = path.match(/\/wiki\/spaces\/([^/]+)/);
    if (wikiSpaceMatch) return { type: "confluence", group: `Confluence · ${wikiSpaceMatch[1]}` };

    // /display/SPACEKEY/... (classic Confluence)
    const displayMatch = path.match(/\/display\/([^/]+)/);
    if (displayMatch) return { type: "confluence", group: `Confluence · ${displayMatch[1]}` };

    // General /wiki/* pages
    if (path.startsWith("/wiki")) return { type: "confluence", group: "Confluence · Dashboard" };

    return null;
  } catch {
    return null;
  }
}

/**
 * Given a tab, returns the group label or null if not Jira/Confluence.
 */
function detectGroup(tab) {
  if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
    return null;
  }

  const jira = parseJiraTab(tab.url);
  if (jira) return jira;

  const confluence = parseConfluenceTab(tab.url);
  if (confluence) return confluence;

  return null;
}

// ─── Core grouping logic ──────────────────────────────────────────────────────

async function groupAllTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true });

  // Bucket tabs by group label
  const buckets = {}; // groupLabel → [tabId, ...]
  for (const tab of tabs) {
    const info = detectGroup(tab);
    if (info) {
      if (!buckets[info.group]) buckets[info.group] = [];
      buckets[info.group].push(tab.id);
    }
  }

  // Get existing tab groups so we can reuse/update them
  const existingGroups = await chrome.tabGroups.query({ windowId: chrome.windows.WINDOW_ID_CURRENT });
  const existingByTitle = {};
  for (const g of existingGroups) {
    if (g.title) existingByTitle[g.title] = g.id;
  }

  for (const [label, tabIds] of Object.entries(buckets)) {
    if (tabIds.length === 0) continue;

    if (existingByTitle[label]) {
      // Add tabs to existing group
      await chrome.tabs.group({ tabIds, groupId: existingByTitle[label] });
    } else {
      // Create a new group
      const groupId = await chrome.tabs.group({ tabIds });
      await chrome.tabGroups.update(groupId, {
        title: label,
        color: getColorForGroup(label),
        collapsed: false
      });
    }
  }
}

// ─── Message handler (from popup) ────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action === "groupTabs") {
    groupAllTabs()
      .then(() => sendResponse({ ok: true }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true; // async
  }

  if (msg.action === "getGroups") {
    getGroupsInfo()
      .then(data => sendResponse({ ok: true, data }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.action === "closeGroup") {
    closeGroup(msg.groupId)
      .then(() => sendResponse({ ok: true }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.action === "collapseGroup") {
    chrome.tabGroups.update(msg.groupId, { collapsed: msg.collapsed })
      .then(() => sendResponse({ ok: true }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function getGroupsInfo() {
  const groups = await chrome.tabGroups.query({ windowId: chrome.windows.WINDOW_ID_CURRENT });
  const tabs = await chrome.tabs.query({ currentWindow: true });

  const tabsByGroup = {};
  for (const tab of tabs) {
    if (tab.groupId !== chrome.tabGroups.TAB_GROUP_ID_NONE) {
      if (!tabsByGroup[tab.groupId]) tabsByGroup[tab.groupId] = [];
      tabsByGroup[tab.groupId].push(tab);
    }
  }

  // Filter to only Jira/Confluence groups
  const relevant = groups.filter(g => {
    const t = g.title || "";
    return t.startsWith("Jira ·") || t.startsWith("Confluence ·");
  });

  return relevant.map(g => ({
    id: g.id,
    title: g.title,
    color: g.color,
    collapsed: g.collapsed,
    tabs: (tabsByGroup[g.id] || []).map(t => ({
      id: t.id,
      title: t.title,
      url: t.url,
      favIconUrl: t.favIconUrl
    }))
  }));
}

async function closeGroup(groupId) {
  const tabs = await chrome.tabs.query({ groupId });
  const tabIds = tabs.map(t => t.id);
  if (tabIds.length > 0) {
    await chrome.tabs.remove(tabIds);
  }
}
