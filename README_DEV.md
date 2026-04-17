# TabSweep — Chrome Extension v3.0

> Smart tab manager — stale detection, workspaces, archive, sessions, snooze, auto-close rules, duplicate detection, keyboard shortcuts, and side panel support.

## The Problem

You open 15+ GitHub tabs but only 3 are actually needed. Stack Overflow answers pile up. YouTube tabs linger. You never close anything. TabSweep fixes this by tracking which tabs you actually use and making it dead simple to close the rest.

---

## Features

### Core — Tab Management
- **Stale detection**: Background script tracks every tab activation/navigation. Tabs untouched beyond a configurable threshold (30m / 1h / 2h / 6h / 1d) get flagged as stale and visually dimmed
- **Auto-grouping**: Tabs sorted into groups by domain — GitHub, Social, Media, Productivity, DevOps, Reference, Other
- **Duplicate detection**: Yellow banner when duplicate URLs detected. "Close dupes" keeps the most recently used copy
- **Close group**: Hover any group header → close all tabs in that group (pinned tabs survive)
- **Multi-select**: Click tabs to select, bulk close
- **Pin protection**: Pinned tabs survive all declutter operations
- **Undo stack**: Every close goes to an undo stack — restore with one click
- **Search/filter/sort**: Filter by group or stale status. Sort by group, recency, or domain

### Sessions (with duplicate-aware restore)
- Save all current tabs (or just filtered ones) as a named session
- **Smart restore**: When restoring, checks which tabs are already open and skips duplicates. Shows "Restored 5, skipped 8 already open"
- Peek to preview session contents before restoring
- Delete old sessions

### Tab Archive
- Every closed tab (manual, declutter, auto-close, scheduled) gets logged
- **Searchable**: Full-text search across title and URL
- Stores up to 500 entries with timestamp and close reason
- Reopen from archive with duplicate check — if already open, switches to existing tab

### Snooze
- Snooze any tab for 30m / 1h / 3h / 8h / tomorrow
- Tab closes immediately, Chrome alarm reopens it at the set time
- Manage snoozed tabs in the Snoozed panel — wake early or cancel

### Auto-Close Rules
- Create rules like "Close Social tabs after 30 min"
- Background worker checks every 5 minutes and enforces rules
- Closed tabs go to archive automatically

### Scheduled Declutter
- Toggle on, pick a time (e.g. 6:00 PM)
- All stale tabs auto-close daily at that time

### Workspaces
- Create named workspaces (Side Project, Personal, Client Work) from Settings
- **Assign tabs**: Click ⊞ on any tab to cycle through workspaces (unassigned → ws1 → ws2 → ... → unassigned)
- **Workspace chips** in header show tab counts — click to filter to only that workspace's tabs
- **"Unsorted"** chip shows tabs not assigned to any workspace
- **"Assign all visible"** button — bulk-assign filtered tabs when a workspace is active
- Workspace label shows in each tab's meta line
- Deleting a workspace cleans up all tab assignments
- Stored in `tabAssignments` map (`{tabId: workspaceId}`) — persists across browser restarts

### Badge Counter
- Red badge on extension icon shows stale tab count
- Toggleable in settings

### Keyboard Shortcuts
| Key | Action |
|-----|--------|
| `/` | Focus search |
| `d` | Declutter stale tabs |
| `z` | Undo last close |
| `e` | Export tabs as markdown |
| `1-9` | Switch filter chip |
| `Esc` | Clear search / close modal |
| `Ctrl+Shift+T` | Open TabSweep |

### Side Panel
- Opens as a Chrome side panel (persistent, not a popup)
- Stays visible while you browse
- Click the extension icon to toggle

### Export
- Export current (filtered) tabs as a markdown list to clipboard

---

## Architecture

```
tabsweep-extension/
├── manifest.json        # Chrome Extension Manifest V3
├── background.js        # Service worker — tab tracking, alarms, auto-close, badge, snooze wake, archive
├── popup.html           # UI shell — all panels, modals
├── popup.css            # Dark terminal-inspired aesthetic (IBM Plex Sans + JetBrains Mono)
├── popup.js             # All UI logic — rendering, actions, sessions, archive, workspaces, keyboard
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

### How Stale Detection Works

1. **`background.js`** listens to three Chrome events:
   - `tabs.onActivated` — tab switched to → record `Date.now()` for that tab ID
   - `tabs.onUpdated` — tab navigates or finishes loading → update timestamp
   - `tabs.onCreated` — new tab → current time

2. Timestamps stored in `chrome.storage.local` under `tabActivity` (keyed by tab ID)

3. When the popup/panel opens, `popup.js` reads all tabs + timestamps and checks:
   ```
   stale = (Date.now() - lastActive) > threshold && !tab.active
   ```

4. Fresh install sets all existing tabs to "now" — staleness builds accuracy over time

### Data Storage (chrome.storage.local)

| Key | Type | Description |
|-----|------|-------------|
| `tabActivity` | `{tabId: timestamp}` | Last active time per tab |
| `pinnedTabs` | `number[]` | Tab IDs pinned in TabSweep |
| `settings` | `object` | Stale threshold, badge, rules, schedule |
| `sessions` | `Session[]` | Saved tab sessions |
| `snoozedTabs` | `SnoozedTab[]` | Tabs waiting to wake up |
| `archive` | `ArchiveEntry[]` | Recently closed tabs (max 500) |
| `workspaces` | `Workspace[]` | Named workspaces |
| `activeWorkspace` | `string\|null` | Currently active workspace ID |
| `tabAssignments` | `{tabId: workspaceId}` | Maps each tab to its workspace |
| `lastScheduledRun` | `number` | Timestamp of last scheduled declutter |

### Domain → Group Mapping

Defined in both `background.js` (for auto-close rules) and `popup.js` (for UI grouping). Groups:

- **GitHub** (`github.com`) — purple
- **GitLab** (`gitlab.com`) — orange-red
- **Reference** (`stackoverflow.com`, `developer.mozilla.org`, `react.dev`) — cyan
- **Productivity** (`docs.google.com`, `mail.google.com`, `notion.so`, `figma.com`, `linear.app`, `slack.com`, `trello.com`, `asana.com`) — green
- **Media** (`youtube.com`, `netflix.com`, `spotify.com`) — rose
- **Social** (`twitter.com`/`x.com`, `reddit.com`, `facebook.com`, `instagram.com`, `linkedin.com`) — orange
- **DevOps** (`console.aws.amazon.com`, `vercel.com`, `cloud.google.com`) — yellow
- **Other** — everything else — gray

### Key Bug Fix in v3

**Session restore duplicate prevention**: `normalizeUrl()` strips trailing slashes and URL fragments, then compares against all open tab URLs before creating new ones. Also prevents duplicates within the session itself (if the same URL appears twice in the saved session).

---

## Install

1. Download and unzip `tabsweep-extension.zip`
2. Open Chrome → `chrome://extensions`
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked** → select the `tabsweep-extension` folder
5. Click the extension icon in your toolbar — it opens as a side panel

### Updating

If you had a previous version loaded:
1. Go to `chrome://extensions`
2. Remove the old TabSweep
3. Load unpacked with the new folder

---

## Design

- **Aesthetic**: Dark terminal-inspired, brutally minimal
- **Fonts**: JetBrains Mono (code/data), IBM Plex Sans (labels/actions)
- **Colors**: Deep black (`#0a0a0f`) background, purple accent (`#8b5cf6`), red for danger/stale, group-specific colors
- **Animations**: Staggered `slideUp` on groups, `pulse` on danger stats, `toastIn` on notifications
- **Responsive**: Works as both popup (340-480px) and side panel (full height)

---

## Possible Future Features

- **ML-based importance scoring** — learn which tabs you revisit vs always close
- **Context switching detection** — "coding mode" vs "browsing mode"
- **Tab preview thumbnails** on hover
- **Cloud sync** for sessions/settings across devices
- **Natural language commands** — "close all YouTube from yesterday"
- **Chrome tab group sync** — color-code Chrome's native groups to match
- **Weekly habits report** — avg tabs, most hoarded domains, focus score
- **Shared sessions** — send tab context to teammates via link
- **Custom group rules** — regex-based domain → group mapping
