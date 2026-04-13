// ══════════════════════════════════════════
//  TABSWEEP — Background v3.0
// ══════════════════════════════════════════

const DEFAULT_SETTINGS = {
  staleThresholdMs: 2 * 60 * 60 * 1000,
  badgeEnabled: true,
  tabLimit: 0,
  autoCloseRules: [],
  scheduledDeclutter: null,
};

// ── Open side panel on icon click ──
chrome.action.onClicked.addListener(async (tab) => {
  await chrome.sidePanel.open({ windowId: tab.windowId });
});

// ── On install ──
chrome.runtime.onInstalled.addListener(async () => {
  // Enable side panel
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  const tabs = await chrome.tabs.query({});
  const now = Date.now();
  const activity = {};
  tabs.forEach(t => { activity[t.id] = now; });
  await chrome.storage.local.set({ tabActivity: activity });

  const { settings } = await chrome.storage.local.get("settings");
  if (!settings) await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });

  for (const key of ["sessions", "snoozedTabs", "archive", "workspaces", "activeWorkspace", "tabAssignments"]) {
    const data = await chrome.storage.local.get(key);
    if (data[key] === undefined) {
      const defaults = { sessions: [], snoozedTabs: [], archive: [], workspaces: [], activeWorkspace: null, tabAssignments: {} };
      await chrome.storage.local.set({ [key]: defaults[key] });
    }
  }

  chrome.alarms.create("periodicCheck", { periodInMinutes: 5 });
  updateBadge();
});

// ── Tab activity tracking ──
chrome.tabs.onActivated.addListener(async (info) => {
  const { tabActivity = {} } = await chrome.storage.local.get("tabActivity");
  tabActivity[info.tabId] = Date.now();
  await chrome.storage.local.set({ tabActivity });
  updateBadge();
});

chrome.tabs.onUpdated.addListener(async (tabId, change) => {
  if (change.url || change.status === "complete") {
    const { tabActivity = {} } = await chrome.storage.local.get("tabActivity");
    tabActivity[tabId] = Date.now();
    await chrome.storage.local.set({ tabActivity });
    updateBadge();
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { tabActivity = {} } = await chrome.storage.local.get("tabActivity");
  delete tabActivity[tabId];
  const { tabAssignments = {} } = await chrome.storage.local.get("tabAssignments");
  delete tabAssignments[tabId];
  await chrome.storage.local.set({ tabActivity, tabAssignments });
  updateBadge();
});

chrome.tabs.onCreated.addListener(async (tab) => {
  const { tabActivity = {} } = await chrome.storage.local.get("tabActivity");
  tabActivity[tab.id] = Date.now();
  await chrome.storage.local.set({ tabActivity });
  updateBadge();
});

// ── Badge ──
async function updateBadge() {
  try {
    const { settings = DEFAULT_SETTINGS } = await chrome.storage.local.get("settings");
    if (!settings.badgeEnabled) { chrome.action.setBadgeText({ text: "" }); return; }

    const tabs = await chrome.tabs.query({ currentWindow: true });
    const { tabActivity = {} } = await chrome.storage.local.get("tabActivity");
    const { pinnedTabs = [] } = await chrome.storage.local.get("pinnedTabs");
    const pinned = new Set(pinnedTabs);
    const now = Date.now();
    const threshold = settings.staleThresholdMs || DEFAULT_SETTINGS.staleThresholdMs;

    let stale = 0;
    tabs.forEach(t => {
      const last = tabActivity[t.id] || now;
      if ((now - last) > threshold && !t.active && !pinned.has(t.id) && !t.pinned) stale++;
    });

    chrome.action.setBadgeText({ text: stale > 0 ? String(stale) : "" });
    chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });
  } catch {}
}

// ── Alarms ──
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "periodicCheck") {
    await runAutoCloseRules();
    await checkScheduledDeclutter();
    updateBadge();
  }
  if (alarm.name.startsWith("snooze_")) {
    await wakeSnoozedTab(alarm.name.replace("snooze_", ""));
  }
});

// ── Domain → group ──
const D2G = {
  "github.com": "github", "gitlab.com": "gitlab",
  "stackoverflow.com": "reference", "developer.mozilla.org": "reference", "react.dev": "reference",
  "docs.google.com": "productivity", "mail.google.com": "productivity", "notion.so": "productivity",
  "figma.com": "productivity", "linear.app": "productivity", "slack.com": "productivity",
  "youtube.com": "media", "www.youtube.com": "media", "netflix.com": "media", "spotify.com": "media",
  "twitter.com": "social", "x.com": "social", "reddit.com": "social", "www.reddit.com": "social",
  "facebook.com": "social", "instagram.com": "social", "linkedin.com": "social",
  "console.aws.amazon.com": "devops", "vercel.com": "devops", "cloud.google.com": "devops",
};

function groupFor(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    if (D2G[h]) return D2G[h];
    for (const [d, g] of Object.entries(D2G)) { if (h.endsWith(d)) return g; }
    return "other";
  } catch { return "other"; }
}

// ── Auto-close ──
async function runAutoCloseRules() {
  const { settings = DEFAULT_SETTINGS } = await chrome.storage.local.get("settings");
  const rules = settings.autoCloseRules || [];
  if (!rules.length) return;

  const tabs = await chrome.tabs.query({ currentWindow: true });
  const { tabActivity = {} } = await chrome.storage.local.get("tabActivity");
  const { pinnedTabs = [] } = await chrome.storage.local.get("pinnedTabs");
  const pinned = new Set(pinnedTabs);
  const now = Date.now();
  const toClose = [];

  tabs.forEach(tab => {
    if (tab.active || tab.pinned || pinned.has(tab.id)) return;
    const g = groupFor(tab.url || "");
    const idle = now - (tabActivity[tab.id] || now);
    for (const r of rules) {
      if (r.group === g && idle > r.thresholdMs) { toClose.push(tab); break; }
    }
  });

  if (toClose.length) {
    // Archive before closing
    await archiveTabs(toClose.map(t => ({ title: t.title, url: t.url, closedAt: now, reason: "auto-close" })));
    try { await chrome.tabs.remove(toClose.map(t => t.id)); } catch {}
  }
}

// ── Scheduled declutter ──
async function checkScheduledDeclutter() {
  const { settings = DEFAULT_SETTINGS } = await chrome.storage.local.get("settings");
  if (!settings.scheduledDeclutter) return;

  const now = new Date();
  const { hour, minute } = settings.scheduledDeclutter;
  const { lastScheduledRun = 0 } = await chrome.storage.local.get("lastScheduledRun");

  if (now.getHours() === hour && Math.abs(now.getMinutes() - minute) < 6) {
    if (now.toDateString() !== new Date(lastScheduledRun).toDateString()) {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const { tabActivity = {} } = await chrome.storage.local.get("tabActivity");
      const { pinnedTabs = [] } = await chrome.storage.local.get("pinnedTabs");
      const pinned = new Set(pinnedTabs);
      const threshold = settings.staleThresholdMs || DEFAULT_SETTINGS.staleThresholdMs;
      const n = Date.now();

      const stale = tabs.filter(t => {
        const last = tabActivity[t.id] || n;
        return (n - last) > threshold && !t.active && !pinned.has(t.id) && !t.pinned;
      });

      if (stale.length) {
        await archiveTabs(stale.map(t => ({ title: t.title, url: t.url, closedAt: n, reason: "scheduled" })));
        try { await chrome.tabs.remove(stale.map(t => t.id)); } catch {}
      }
      await chrome.storage.local.set({ lastScheduledRun: Date.now() });
    }
  }
}

// ── Snooze ──
async function wakeSnoozedTab(encoded) {
  const url = decodeURIComponent(encoded);
  try { await chrome.tabs.create({ url, active: false }); } catch {}
  const { snoozedTabs = [] } = await chrome.storage.local.get("snoozedTabs");
  await chrome.storage.local.set({ snoozedTabs: snoozedTabs.filter(s => s.url !== url) });
}

// ── Archive ──
async function archiveTabs(entries) {
  const { archive = [] } = await chrome.storage.local.get("archive");
  archive.unshift(...entries);
  // Keep max 500 entries
  if (archive.length > 500) archive.length = 500;
  await chrome.storage.local.set({ archive });
}

// ── Message handler ──
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "snoozeTab") {
    const { url, title, wakeAt } = msg;
    chrome.alarms.create("snooze_" + encodeURIComponent(url), { when: wakeAt });
    chrome.storage.local.get("snoozedTabs").then(({ snoozedTabs = [] }) => {
      snoozedTabs.push({ url, title, wakeAt });
      chrome.storage.local.set({ snoozedTabs });
    });
    sendResponse({ ok: true });
  }

  if (msg.type === "archiveTabs") {
    archiveTabs(msg.entries).then(() => sendResponse({ ok: true }));
  }

  if (msg.type === "updateBadge") {
    updateBadge();
    sendResponse({ ok: true });
  }

  return true;
});
