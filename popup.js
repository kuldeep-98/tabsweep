// ══════════════════════════════════════════
//  TABSWEEP — Popup v3.0
// ══════════════════════════════════════════

const DOMAIN_GROUPS = {
  "github.com":"github","gitlab.com":"gitlab","bitbucket.org":"github",
  "stackoverflow.com":"reference","developer.mozilla.org":"reference","react.dev":"reference","vuejs.org":"reference","nextjs.org":"reference","w3schools.com":"reference","typescriptlang.org":"reference",
  "docs.google.com":"productivity","mail.google.com":"productivity","notion.so":"productivity","trello.com":"productivity","asana.com":"productivity",
  "figma.com":"design","dribbble.com":"design","behance.net":"design","canva.com":"design",
  "youtube.com":"media","www.youtube.com":"media","netflix.com":"media","spotify.com":"media","twitch.tv":"media","vimeo.com":"media",
  "twitter.com":"social","x.com":"social","reddit.com":"social","www.reddit.com":"social","facebook.com":"social","instagram.com":"social","linkedin.com":"social","discord.com":"social",
  "console.aws.amazon.com":"devops","vercel.com":"devops","app.netlify.com":"devops","cloud.google.com":"devops","portal.azure.com":"devops","digitalocean.com":"devops",
  "amazon.com":"shopping","ebay.com":"shopping","aliexpress.com":"shopping","target.com":"shopping","walmart.com":"shopping",
  "chatgpt.com":"ai","perplexity.ai":"ai","claude.ai":"ai","gemini.google.com":"ai","deepseek.com":"ai",
  "meet.google.com":"comm","zoom.us":"comm","slack.com":"comm","web.whatsapp.com":"comm","telegram.org":"comm",
};

const KEYWORD_GROUPS = [
  { keywords: ["shop", "store", "buy", "cart", "checkout"], group: "shopping" },
  { keywords: ["news", "times", "journal", "post", "blog", "medium"], group: "news" },
  { keywords: ["ai", "gpt", "model", "neural", "intelligence", "bot"], group: "ai" },
  { keywords: ["mail", "inbox", "gmail", "outlook"], group: "comm" },
  { keywords: ["docs", "sheet", "slide", "pdf"], group: "reference" },
  { keywords: ["course", "learn", "academy", "tutorial"], group: "learning" },
];

const GROUP_META = {
  github: { label: "Code", color: "#818cf8", icon: "⌥" },
  gitlab: { label: "GitLab", color: "#f97316", icon: "⌥" },
  reference: { label: "Review", color: "#06b6d4", icon: "◈" },
  productivity: { label: "Task", color: "#10b981", icon: "◆" },
  design: { label: "Design", color: "#ec4899", icon: "✦" },
  media: { label: "Media", color: "#f43f5e", icon: "▶" },
  social: { label: "Social", color: "#6366f1", icon: "◉" },
  devops: { label: "Cloud", color: "#eab308", icon: "⬡" },
  shopping: { label: "Shop", color: "#f59e0b", icon: "🛒" },
  ai: { label: "AI", color: "#a855f7", icon: "◈" },
  comm: { label: "Comm", color: "#3b82f6", icon: "✉" },
  news: { label: "News", color: "#475569", icon: "📰" },
  learning: { label: "Learn", color: "#14b8a6", icon: "🎓" },
  other: { label: "Other", color: "#9ca3af", icon: "·" },
};

const ALL_GROUPS = Object.keys(GROUP_META);
const TIME_OPTIONS = [
  {label:"30 min",ms:1800000},{label:"1 hour",ms:3600000},
  {label:"2 hours",ms:7200000},{label:"6 hours",ms:21600000},{label:"1 day",ms:86400000},
];
const DEFAULT_SETTINGS = { staleThresholdMs:7200000, badgeEnabled:true, tabLimit:0, autoCloseRules:[], scheduledDeclutter:null };

// ── State ──
let allTabs=[], selectedIds=new Set(), closedStack=[], pinnedIds=new Set();
let currentFilter="all", currentSort="group", searchQuery="", archiveQuery="";
let settings={...DEFAULT_SETTINGS}, duplicateGroups=[], snoozeTargetId=null, toastTimer=null;
let activeWorkspace=null, tabAssignments={}, workspaces=[];

// ── Helpers ──
const getDomain = url => { try { return new URL(url).hostname.replace(/^www\./,""); } catch { return ""; } };
const getGroup = (url, title = "", domainCount = 0) => {
  try {
    const u = new URL(url);
    const h = u.hostname, b = h.replace(/^www\./, "");
    
    // 1. Direct domain match
    if (DOMAIN_GROUPS[h]) return DOMAIN_GROUPS[h];
    if (DOMAIN_GROUPS[b]) return DOMAIN_GROUPS[b];
    
    // 2. Suffix match
    for (const [d, g] of Object.entries(DOMAIN_GROUPS)) if (h.endsWith(d)) return g;
    
    // 3. Keyword match (URL & Title)
    const content = (url + " " + title).toLowerCase();
    for (const rule of KEYWORD_GROUPS) {
      if (rule.keywords.some(k => content.includes(k))) return rule.group;
    }
    
    // 4. Default to domain name if it looks like a real site
    if (b && !b.includes("newtab") && !b.includes("extensions") && b.includes(".")) {
      const parts = b.split(".");
      if (parts.length >= 2) {
        const name = parts[parts.length - 2];
        // Only create a dynamic group if we have multiple tabs for this domain or if it's already a group
        if (domainCount > 1 || GROUP_META[name]) {
          if (!GROUP_META[name]) {
            GROUP_META[name] = { label: name.charAt(0).toUpperCase() + name.slice(1), color: "#64748b", icon: "🌐" };
            if (!ALL_GROUPS.includes(name)) ALL_GROUPS.push(name);
          }
          return name;
        }
      }
    }

    return "other";
  } catch { return "other"; }
};
const timeAgo = ts => {
  if (!ts) return "new";
  const m = Math.floor((Date.now()-ts)/60000);
  if (m<1) return "now"; if (m<60) return m+"m ago";
  const h = Math.floor(m/60); if (h<24) return h+"h ago";
  return Math.floor(h/24)+"d ago";
};
const formatWake = ts => {
  const d = ts - Date.now();
  if (d<0) return "overdue"; if (d<3600000) return `in ${Math.ceil(d/60000)}m`;
  if (d<86400000) return `in ${Math.ceil(d/3600000)}h`;
  return new Date(ts).toLocaleDateString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
};
const favicon = url => { try { return `chrome-extension://${chrome.runtime.id}/_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`; } catch { return ""; } };
const esc = t => { const d=document.createElement("div"); d.textContent=t; return d.innerHTML; };
const normalizeUrl = url => { try { const u=new URL(url); u.hash=""; return u.href.replace(/\/+$/,""); } catch { return url; } };
const showToast = msg => {
  const el=document.getElementById("toast"); el.textContent=msg; el.classList.remove("hidden");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.add("hidden"),2200);
};
const notify = () => chrome.runtime.sendMessage({type:"updateBadge"}).catch(()=>{});

// Wait for a tab to finish loading (resolves when status=complete or timeout)
function waitForTabLoad(tabId, timeout=5000) {
  return new Promise(resolve => {
    const timer = setTimeout(() => { chrome.tabs.onUpdated.removeListener(listener); resolve(); }, timeout);
    function listener(id, change) {
      if (id === tabId && change.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
    // Check if already complete
    chrome.tabs.get(tabId).then(tab => {
      if (tab.status === "complete") { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(listener); resolve(); }
    }).catch(() => { clearTimeout(timer); resolve(); });
  });
}

// Wait for multiple tabs to load
async function waitForTabsLoad(tabIds, timeout=5000) {
  await Promise.all(tabIds.map(id => waitForTabLoad(id, timeout)));
}

// ══════════════════
//  LOAD
// ══════════════════
async function loadSettings() {
  const d = await chrome.storage.local.get("settings");
  settings = {...DEFAULT_SETTINGS,...(d.settings||{})};
}

async function loadTabs() {
  await loadSettings();
  const tabs = await chrome.tabs.query({currentWindow:true});
  const {tabActivity={}} = await chrome.storage.local.get("tabActivity");
  const {pinnedTabs=[]} = await chrome.storage.local.get("pinnedTabs");
  const wsData = await chrome.storage.local.get(["workspaces","activeWorkspace","tabAssignments"]);
  pinnedIds = new Set(pinnedTabs);
  workspaces = wsData.workspaces || [];
  activeWorkspace = wsData.activeWorkspace || null;
  tabAssignments = wsData.tabAssignments || {};
  const now = Date.now(), th = settings.staleThresholdMs;

  // Pre-calculate domain counts for dynamic grouping
  const domainCounts = {};
  tabs.forEach(t => {
    const d = getDomain(t.url || t.pendingUrl || "");
    if (d) domainCounts[d] = (domainCounts[d] || 0) + 1;
  });

  allTabs = tabs.map(t => {
    const la = tabActivity[t.id]||now;
    const url = t.url || t.pendingUrl || "";
    const title = t.title || (url ? getDomain(url) : "Loading...");
    const domain = getDomain(url);
    return {
      id:t.id, title, url,
      domain, group:getGroup(url, title, domainCounts[domain] || 0),
      pinned:pinnedIds.has(t.id)||t.pinned, active:t.active,
      lastActive:la, stale:(now-la)>th && !t.active,
      workspace: tabAssignments[t.id] || null,
      loading: t.status !== "complete",
    };
  });
  detectDuplicates();
  render();
}

function detectDuplicates() {
  const m = {};
  const SKIP = ["", "chrome://newtab/", "chrome://newtab", "about:blank", "chrome://extensions/"];
  allTabs.forEach(t => {
    const k = normalizeUrl(t.url);
    if (SKIP.includes(k) || !t.url || t.url.startsWith("chrome://") || t.url.startsWith("chrome-extension://") || t.title === "New Tab") return;
    (m[k]=m[k]||[]).push(t);
  });
  duplicateGroups = Object.values(m).filter(g=>g.length>1);
}

// ══════════════════
//  RENDER — MAIN
// ══════════════════
function render() {
  requestAnimationFrame(() => {
    renderWorkspaceBar();
    renderStats();
    renderDupBanner();
    renderChips();
    renderActions();
    renderTabs();
    document.getElementById("tabCount").textContent = allTabs.length;
  });
}

function renderWorkspaceBar() {
  const bar = document.getElementById("workspaceBar");
  if (!workspaces.length) { bar.innerHTML=""; return; }

  // Count tabs per workspace
  const counts = {};
  allTabs.forEach(t => { if(t.workspace) counts[t.workspace] = (counts[t.workspace]||0)+1; });
  const unassigned = allTabs.filter(t=>!t.workspace).length;

  let html = `<button class="ws-chip all-chip ${!activeWorkspace?'active':''}" data-ws="">All (${allTabs.length})</button>`;
  workspaces.forEach(w => {
    html += `<button class="ws-chip ${activeWorkspace===w.id?'active':''}" data-ws="${w.id}">${esc(w.name)} (${counts[w.id]||0})</button>`;
  });
  if (unassigned > 0 && workspaces.length) {
    html += `<button class="ws-chip ${activeWorkspace==='_unassigned'?'active':''}" data-ws="_unassigned" style="--chip-color:#6b7280">Unsorted (${unassigned})</button>`;
  }
  bar.innerHTML = html;
  bar.querySelectorAll(".ws-chip").forEach(btn => {
    btn.addEventListener("click", () => switchWorkspace(btn.dataset.ws || null));
  });
}

async function switchWorkspace(wsId) {
  activeWorkspace = wsId || null;
  await chrome.storage.local.set({activeWorkspace: activeWorkspace});
  render();
  const ws = workspaces.find(w=>w.id===wsId);
  showToast(wsId === '_unassigned' ? "Showing unsorted tabs" : wsId ? `Workspace: ${ws?.name||wsId}` : "Showing all tabs");
}

function renderStats() {
  const bar = document.getElementById("statsBar");
  const staleCt = allTabs.filter(t=>t.stale&&!t.pinned).length;
  const pinnedCt = allTabs.filter(t=>t.pinned).length;
  const gc = {}; allTabs.forEach(t=>{gc[t.group]=(gc[t.group]||0)+1;});
  const top = Object.entries(gc).sort((a,b)=>b[1]-a[1]).slice(0,4);
  let h = `<div class="stat-card ${staleCt>5?'danger':''}"><div class="stat-num" style="color:${staleCt>5?'#ef4444':'#9ca3af'}">${staleCt}</div><div class="stat-label">Stale</div></div>`;
  h += `<div class="stat-card"><div class="stat-num" style="color:#10b981">${pinnedCt}</div><div class="stat-label">Pinned</div></div>`;
  top.forEach(([g,c])=>{
    const m = GROUP_META[g] || { label: g, color: "#9ca3af", icon: "·" };
    h+=`<div class="stat-card"><div class="stat-num" style="color:${m.color}">${c}</div><div class="stat-label">${m.label}</div></div>`;
  });
  bar.innerHTML=h;
}

function renderDupBanner() {
  const el=document.getElementById("dupBanner");
  const ct=duplicateGroups.reduce((s,g)=>s+g.length-1,0);
  if(!ct){el.classList.add("hidden");return;}
  el.classList.remove("hidden");
  el.innerHTML=`<span class="dup-text">⚠ ${ct} duplicate${ct>1?'s':''}</span><button class="dup-close-btn" id="btnCloseDups">Close dupes</button>`;
  document.getElementById("btnCloseDups").addEventListener("click",closeDuplicates);
}

function renderChips() {
  const c=document.getElementById("filterChips");
  const st=allTabs.filter(t=>t.stale&&!t.pinned).length;
  const gs={}; allTabs.forEach(t=>{gs[t.group]=true;});
  let chips=[{key:"all",label:"All",color:"#8b5cf6"},{key:"stale",label:`Stale (${st})`,color:"#ef4444"}];
  Object.keys(gs).sort().forEach(g=>{
    const m = GROUP_META[g] || { label: g, color: "#9ca3af", icon: "·" };
    chips.push({key:g,label:m.label,color:m.color});
  });
  c.innerHTML=chips.map(f=>`<button class="chip ${currentFilter===f.key?'active':''}" data-filter="${f.key}" style="--chip-color:${f.color}">${f.label}</button>`).join("");
  c.querySelectorAll(".chip").forEach(b=>{b.addEventListener("click",()=>{currentFilter=b.dataset.filter;render();});});
}

function renderActions() {
  const r=document.getElementById("actionRow");
  const st=getFiltered().filter(t=>t.stale&&!t.pinned).length;
  let h="";
  if(st>0)h+=`<button class="btn-declutter" id="btnDeclutter">✦ Declutter ${st} stale</button>`;
  if(selectedIds.size>0)h+=`<button class="btn-secondary" id="btnCloseSelected">Close ${selectedIds.size} selected</button>`;
  if(closedStack.length>0)h+=`<button class="btn-ghost" id="btnUndo">↩ Undo (${closedStack.length})</button>`;
  if(activeWorkspace && activeWorkspace !== '_unassigned' && workspaces.length)h+=`<button class="btn-small" id="btnAssignAll">⊞ Assign all visible</button>`;
  r.innerHTML=h;
  document.getElementById("btnDeclutter")?.addEventListener("click",declutterStale);
  document.getElementById("btnCloseSelected")?.addEventListener("click",closeSelected);
  document.getElementById("btnUndo")?.addEventListener("click",undoClose);
  document.getElementById("btnAssignAll")?.addEventListener("click",assignAllVisible);
}

function getFiltered() {
  return allTabs
    .filter(t => {
      // Workspace filter
      if (activeWorkspace === '_unassigned') { if (t.workspace) return false; }
      else if (activeWorkspace) { if (t.workspace !== activeWorkspace) return false; }
      // Group/stale filter
      if (currentFilter === "stale") return t.stale;
      if (currentFilter !== "all") return t.group === currentFilter;
      return true;
    })
    .filter(t=>!searchQuery||t.title.toLowerCase().includes(searchQuery.toLowerCase())||t.domain.toLowerCase().includes(searchQuery.toLowerCase()));
}

function getSorted(tabs) {
  return [...tabs].sort((a,b)=>{
    if(a.pinned!==b.pinned)return a.pinned?-1:1;
    if(currentSort==="group")return a.group.localeCompare(b.group)||b.lastActive-a.lastActive;
    if(currentSort==="recent")return b.lastActive-a.lastActive;
    if(currentSort==="domain")return a.domain.localeCompare(b.domain)||b.lastActive-a.lastActive;
    return 0;
  });
}

function renderTabs() {
  const container=document.getElementById("tabList"), empty=document.getElementById("emptyState");
  const filtered=getFiltered(), sorted=getSorted(filtered);
  
  if(!sorted.length){
    container.innerHTML="";
    empty.classList.remove("hidden");
    empty.querySelector(".empty-text").textContent=allTabs.length===0?"All clean.":"No match.";
    return;
  }
  
  const scrollPos = container.scrollTop;
  empty.classList.add("hidden");

  const dupIds=new Set(); duplicateGroups.forEach(g=>g.forEach(t=>dupIds.add(t.id)));
  const grouped={}; sorted.forEach(t=>{const k=currentSort==="domain"?t.domain:t.group;(grouped[k]=grouped[k]||[]).push(t);});

  let html="",gi=0;
  for(const[gk,tabs]of Object.entries(grouped)){
    const m = GROUP_META[gk] || { label: gk, color: "#9ca3af", icon: "·" };
    const color=currentSort==="domain"?(GROUP_META[tabs[0].group]?.color||"#9ca3af"):m.color;
    const label=currentSort==="domain"?gk:m.label;
    const icon=currentSort==="domain"?(GROUP_META[tabs[0].group]?.icon||"·"):m.icon;
    html+=`<div class="tab-group" style="animation:slideUp .2s ease ${gi*.03}s both"><div class="tab-group-header">
      <span class="group-icon" style="color:${color}">${icon}</span>
      <span class="group-label" style="color:${color}">${label}</span>
      <span class="group-count">${tabs.length}</span>
      <div class="group-line" style="background:${color}15"></div>
      <button class="group-close-btn" data-groupkey="${gk}">✕ close</button></div>`;

    tabs.forEach(tab=>{
      const s=selectedIds.has(tab.id), d=dupIds.has(tab.id), gm = GROUP_META[tab.group] || { label: tab.group, color: "#9ca3af", icon: "·" };
      const wsName = tab.workspace ? (workspaces.find(w=>w.id===tab.workspace)?.name||'') : '';
      const titleDisplay = tab.loading ? `<span style="opacity:.5">⟳ </span>${esc(tab.title)}` : esc(tab.title);
      html+=`<div class="tab-item ${s?'selected':''} ${tab.stale?'stale':''} ${d?'duplicate':''}" data-id="${tab.id}">
        <div class="tab-dot ${tab.stale?'':'active-dot'}" style="background:${gm.color};color:${gm.color}"></div>
        <img class="tab-favicon" src="${favicon(tab.url)}" onerror="this.style.display='none'" alt="">
        <div class="tab-info">
          <div class="tab-title ${tab.pinned?'pinned':''}">${tab.pinned?`<span class="pin-marker" style="color:${gm.color}">⊡</span>`:''}${titleDisplay}</div>
          <div class="tab-meta">${esc(tab.domain)} · ${timeAgo(tab.lastActive)}${d?' · <span style="color:#eab308">dup</span>':''}${wsName?` · <span style="color:var(--accent)">${esc(wsName)}</span>`:''}</div>
        </div>
        <div class="tab-actions">
          <button class="tab-action-btn go-btn" data-action="goto" data-id="${tab.id}">→</button>
          ${workspaces.length?`<button class="tab-action-btn" data-action="assign" data-id="${tab.id}" title="Assign to workspace" style="color:${tab.workspace?'var(--accent)':'var(--text-muted)'}">⊞</button>`:''}
          <button class="tab-action-btn snooze-btn" data-action="snooze" data-id="${tab.id}">◷</button>
          <button class="tab-action-btn ${tab.pinned?'pinned-btn':''}" data-action="pin" data-id="${tab.id}">⊡</button>
          <button class="tab-action-btn close-btn" data-action="close" data-id="${tab.id}">✕</button>
        </div></div>`;
    });
    html+=`</div>`; gi++;
  }
  container.innerHTML=html;
  container.scrollTop = scrollPos;

  container.querySelectorAll(".tab-item").forEach(el=>{
    el.addEventListener("click",e=>{
      if(e.target.closest(".tab-action-btn"))return;
      const id=+el.dataset.id; selectedIds.has(id)?selectedIds.delete(id):selectedIds.add(id); render();
    });
  });
  container.querySelectorAll(".tab-action-btn").forEach(b=>{
    b.addEventListener("click",e=>{
      e.stopPropagation(); const id=+b.dataset.id, a=b.dataset.action;
      if(a==="close")closeTab(id); else if(a==="pin")togglePin(id);
      else if(a==="goto")gotoTab(id); else if(a==="snooze")openSnoozeModal(id);
      else if(a==="assign")cycleWorkspace(id);
    });
  });
  container.querySelectorAll(".group-close-btn").forEach(b=>{
    b.addEventListener("click",e=>{e.stopPropagation();closeGroup(b.dataset.groupkey);});
  });
}

// ══════════════════
//  TAB ACTIONS
// ══════════════════
async function archiveAndClose(tabs) {
  const entries = tabs.map(t=>({title:t.title,url:t.url,closedAt:Date.now(),reason:"manual"}));
  chrome.runtime.sendMessage({type:"archiveTabs",entries});
  const ids = tabs.map(t=>t.id);
  try{await chrome.tabs.remove(ids);}catch{}
  allTabs=allTabs.filter(t=>!ids.includes(t.id));
  ids.forEach(id=>selectedIds.delete(id));
  detectDuplicates(); notify();
}

async function closeTab(id) {
  const t=allTabs.find(x=>x.id===id); if(!t)return;
  closedStack.push({...t});
  await archiveAndClose([t]);
  showToast("Closed 1 tab"); render();
}

async function closeSelected() {
  const tc=allTabs.filter(t=>selectedIds.has(t.id));
  tc.forEach(t=>closedStack.push({...t}));
  await archiveAndClose(tc);
  selectedIds.clear();
  showToast(`Closed ${tc.length} tabs`); render();
}

async function declutterStale() {
  const st=getFiltered().filter(t=>t.stale&&!t.pinned);
  st.forEach(t=>closedStack.push({...t}));
  await archiveAndClose(st);
  selectedIds.clear();
  showToast(`Decluttered ${st.length} stale tabs`); render();
}

async function closeGroup(gk) {
  const targets=getFiltered().filter(t=>!t.pinned&&(currentSort==="domain"?t.domain:t.group)===gk);
  if(!targets.length)return;
  targets.forEach(t=>closedStack.push({...t}));
  await archiveAndClose(targets);
  showToast(`Closed ${targets.length} ${GROUP_META[gk]?.label||gk} tabs`); render();
}

async function closeDuplicates() {
  const tc=[];
  duplicateGroups.forEach(g=>{
    [...g].sort((a,b)=>b.lastActive-a.lastActive).slice(1).forEach(t=>{if(!t.pinned)tc.push(t);});
  });
  tc.forEach(t=>closedStack.push({...t}));
  await archiveAndClose(tc);
  showToast(`Closed ${tc.length} duplicates`); render();
}

async function undoClose() {
  if(!closedStack.length)return;
  const last=closedStack.pop();
  try{
    const nt=await chrome.tabs.create({url:last.url,active:false});
    const{tabActivity={}}=await chrome.storage.local.get("tabActivity");
    tabActivity[nt.id]=last.lastActive;
    await chrome.storage.local.set({tabActivity});
    await waitForTabLoad(nt.id);
    await loadTabs();
  }catch{}
  showToast("Restored tab");
}

async function togglePin(id) {
  const t=allTabs.find(x=>x.id===id); if(!t)return;
  t.pinned=!t.pinned;
  t.pinned?pinnedIds.add(id):pinnedIds.delete(id);
  await chrome.storage.local.set({pinnedTabs:[...pinnedIds]});
  render();
}

function gotoTab(id){chrome.tabs.update(id,{active:true});}

async function cycleWorkspace(tabId) {
  const tab = allTabs.find(t=>t.id===tabId); if(!tab) return;
  const wsIds = workspaces.map(w=>w.id);
  const currentIdx = tab.workspace ? wsIds.indexOf(tab.workspace) : -1;
  const nextIdx = currentIdx + 1;
  const nextWs = nextIdx < wsIds.length ? wsIds[nextIdx] : null;

  if (nextWs) {
    tabAssignments[tabId] = nextWs;
    tab.workspace = nextWs;
  } else {
    delete tabAssignments[tabId];
    tab.workspace = null;
  }
  await chrome.storage.local.set({tabAssignments});
  const wsName = nextWs ? workspaces.find(w=>w.id===nextWs)?.name : "Unsorted";
  showToast(`→ ${wsName}`);
  render();
}

async function assignAllVisible() {
  if (!activeWorkspace || activeWorkspace === '_unassigned') return;
  const visible = getFiltered();
  let count = 0;
  visible.forEach(t => {
    if (t.workspace !== activeWorkspace) {
      tabAssignments[t.id] = activeWorkspace;
      t.workspace = activeWorkspace;
      count++;
    }
  });
  if (count === 0) { showToast("All already assigned"); return; }
  await chrome.storage.local.set({tabAssignments});
  const ws = workspaces.find(w=>w.id===activeWorkspace);
  showToast(`Assigned ${count} tabs to ${ws?.name||'workspace'}`);
  render();
}

// ══════════════════
//  SNOOZE
// ══════════════════
function openSnoozeModal(id){
  snoozeTargetId=id;
  const t=allTabs.find(x=>x.id===id);
  document.getElementById("snoozeTabName").textContent=t?t.title:"Tab";
  document.getElementById("snoozeModal").classList.remove("hidden");
}
function closeSnoozeModal(){snoozeTargetId=null;document.getElementById("snoozeModal").classList.add("hidden");}

async function snoozeTab(mins){
  const t=allTabs.find(x=>x.id===snoozeTargetId); if(!t)return;
  const wakeAt=Date.now()+mins*60000;
  chrome.runtime.sendMessage({type:"snoozeTab",url:t.url,title:t.title,wakeAt});
  closedStack.push({...t});
  try{await chrome.tabs.remove(t.id);}catch{}
  allTabs=allTabs.filter(x=>x.id!==t.id); detectDuplicates();
  closeSnoozeModal();
  showToast(`Snoozed — wakes ${formatWake(wakeAt)}`);
  notify(); render();
}

async function renderSnoozed(){
  const{snoozedTabs=[]}=await chrome.storage.local.get("snoozedTabs");
  const list=document.getElementById("snoozedList"),empty=document.getElementById("snoozedEmpty");
  if(!snoozedTabs.length){list.innerHTML="";empty.classList.remove("hidden");return;}
  empty.classList.add("hidden");
  list.innerHTML=snoozedTabs.map((s,i)=>`<div class="snoozed-card">
    <div class="snoozed-info"><div class="snoozed-title">${esc(s.title)}</div><div class="snoozed-time">◷ ${formatWake(s.wakeAt)}</div></div>
    <button class="btn-small" data-sw="${i}">Wake</button>
    <button class="tab-action-btn close-btn" data-sc="${i}">✕</button>
  </div>`).join("");
  list.querySelectorAll("[data-sw]").forEach(b=>{b.addEventListener("click",async()=>{
    const s=snoozedTabs[+b.dataset.sw];
    const nt=await chrome.tabs.create({url:s.url,active:false});
    snoozedTabs.splice(+b.dataset.sw,1);await chrome.storage.local.set({snoozedTabs});
    renderSnoozed(); showToast("Woken up");
    await waitForTabLoad(nt.id);
    await loadTabs();
  });});
  list.querySelectorAll("[data-sc]").forEach(b=>{b.addEventListener("click",async()=>{
    snoozedTabs.splice(+b.dataset.sc,1);await chrome.storage.local.set({snoozedTabs});renderSnoozed();showToast("Cancelled");
  });});
}

// ══════════════════
//  SESSIONS (BUG FIX: skip duplicates on restore)
// ══════════════════
function openSessionModal(){document.getElementById("sessionModal").classList.remove("hidden");document.getElementById("sessionNameInput").value="";document.getElementById("sessionNameInput").focus();}
function closeSessionModal(){document.getElementById("sessionModal").classList.add("hidden");}

async function saveSession(){
  const name=document.getElementById("sessionNameInput").value.trim();
  if(!name){showToast("Enter a name");return;}
  const co=document.getElementById("sessionCurrentOnly").checked;
  const tabsToSave=co?getFiltered():allTabs;
  const session={id:Date.now().toString(36),name,tabs:tabsToSave.map(t=>({title:t.title,url:t.url,domain:t.domain,group:t.group})),createdAt:Date.now()};
  const{sessions=[]}=await chrome.storage.local.get("sessions");
  sessions.unshift(session);
  await chrome.storage.local.set({sessions});
  closeSessionModal();
  showToast(`Saved "${name}" (${session.tabs.length} tabs)`);
  renderSessions();
}

async function renderSessions(){
  const{sessions=[]}=await chrome.storage.local.get("sessions");
  const list=document.getElementById("sessionsList"),empty=document.getElementById("sessionsEmpty");
  if(!sessions.length){list.innerHTML="";empty.classList.remove("hidden");return;}
  empty.classList.add("hidden");

  list.innerHTML=sessions.map((s,i)=>`<div class="session-card">
    <div class="session-name">${esc(s.name)}</div>
    <div class="session-meta">${s.tabs.length} tabs · ${timeAgo(s.createdAt)}</div>
    <div class="session-actions">
      <button class="btn-small" data-sr="${i}">Restore</button>
      <button class="btn-ghost" style="padding:3px 7px;font-size:9px" data-sp="${i}">Peek</button>
      <button class="tab-action-btn close-btn" data-sd="${i}">✕</button>
    </div>
    <div class="session-urls hidden" data-su="${i}">
      ${s.tabs.map(t=>`<div class="session-url">${esc(t.title)}</div>`).join("")}
    </div>
    <div class="session-restore-info hidden" data-sri="${i}"></div>
  </div>`).join("");

  list.querySelectorAll("[data-sr]").forEach(b=>{b.addEventListener("click",async()=>{
    const s=sessions[+b.dataset.sr];
    const openTabs=await chrome.tabs.query({currentWindow:true});
    const openUrls=new Set(openTabs.map(t=>normalizeUrl(t.url||"")));

    let opened=0, skipped=0;
    const newTabIds=[];
    for(const t of s.tabs){
      const norm=normalizeUrl(t.url);
      if(openUrls.has(norm)){
        skipped++;
      } else {
        const nt=await chrome.tabs.create({url:t.url,active:false});
        newTabIds.push(nt.id);
        openUrls.add(norm);
        opened++;
      }
    }
    const info=document.querySelector(`[data-sri="${b.dataset.sr}"]`);
    if(info){
      info.classList.remove("hidden");
      info.textContent=skipped>0?`✓ Opened ${opened}, skipped ${skipped} already open`:`✓ Restored ${opened} tabs`;
      setTimeout(()=>info.classList.add("hidden"),3000);
    }
    showToast(skipped>0?`Restored ${opened}, skipped ${skipped} dupes`:`Restored ${opened} tabs`);
    if(newTabIds.length) await waitForTabsLoad(newTabIds);
    await loadTabs();
  });});

  list.querySelectorAll("[data-sp]").forEach(b=>{b.addEventListener("click",()=>{
    const el=document.querySelector(`[data-su="${b.dataset.sp}"]`);
    el.classList.toggle("hidden"); b.textContent=el.classList.contains("hidden")?"Peek":"Hide";
  });});
  list.querySelectorAll("[data-sd]").forEach(b=>{b.addEventListener("click",async()=>{
    sessions.splice(+b.dataset.sd,1);await chrome.storage.local.set({sessions});renderSessions();showToast("Deleted");
  });});
}

// ══════════════════
//  ARCHIVE
// ══════════════════
async function renderArchive(){
  const{archive=[]}=await chrome.storage.local.get("archive");
  const list=document.getElementById("archiveList"),empty=document.getElementById("archiveEmpty");
  const q=archiveQuery.toLowerCase();
  const filtered=q?archive.filter(a=>a.title.toLowerCase().includes(q)||a.url.toLowerCase().includes(q)):archive;

  if(!filtered.length){list.innerHTML="";empty.classList.remove("hidden");empty.querySelector(".empty-text").textContent=archive.length?`No results for "${archiveQuery}"`:"No archived tabs.";return;}
  empty.classList.add("hidden");

  // Show max 50
  list.innerHTML=filtered.slice(0,50).map((a,i)=>{
    const domain=getDomain(a.url);
    return `<div class="archive-item">
      <div class="archive-info">
        <div class="archive-title">${esc(a.title)}</div>
        <div class="archive-meta">${esc(domain)} · ${timeAgo(a.closedAt)} ${a.reason?`· <span class="archive-reason">${a.reason}</span>`:''}</div>
      </div>
      <button class="btn-small" data-ar="${i}" title="Reopen">↗</button>
    </div>`;
  }).join("")+(filtered.length>50?`<div style="padding:8px;font:9px var(--mono);color:var(--text-muted);text-align:center">+ ${filtered.length-50} more</div>`:'');

  list.querySelectorAll("[data-ar]").forEach(b=>{b.addEventListener("click",async()=>{
    const a=filtered[+b.dataset.ar];
    const open=await chrome.tabs.query({currentWindow:true});
    const exists=open.some(t=>normalizeUrl(t.url||"")===normalizeUrl(a.url));
    if(exists){showToast("Already open — switching");const match=open.find(t=>normalizeUrl(t.url||"")===normalizeUrl(a.url));if(match)chrome.tabs.update(match.id,{active:true});return;}
    const nt=await chrome.tabs.create({url:a.url,active:false});
    showToast("Reopened from archive");
    await waitForTabLoad(nt.id);
    await loadTabs();
  });});
}

// ══════════════════
//  WORKSPACES
// ══════════════════
function openWorkspaceModal(){document.getElementById("workspaceModal").classList.remove("hidden");document.getElementById("workspaceNameInput").value="";document.getElementById("workspaceNameInput").focus();}
function closeWorkspaceModal(){document.getElementById("workspaceModal").classList.add("hidden");}

async function createWorkspace(){
  const name=document.getElementById("workspaceNameInput").value.trim();
  if(!name){showToast("Enter a name");return;}
  const{workspaces:ws=[]}=await chrome.storage.local.get("workspaces");
  const newWs = {id:Date.now().toString(36),name,createdAt:Date.now()};
  ws.push(newWs);
  await chrome.storage.local.set({workspaces:ws});
  workspaces = ws; // sync local state
  closeWorkspaceModal();
  showToast(`Workspace "${name}" created`);
  renderWorkspaceBar(); renderWorkspaceSettings();
}

async function renderWorkspaceSettings(){
  const{workspaces:ws=[]}=await chrome.storage.local.get("workspaces");
  const c=document.getElementById("workspaceSettings");
  c.innerHTML=ws.map((w,i)=>`<div class="ws-setting-row">
    <span class="ws-name">${esc(w.name)}</span>
    <button class="rule-delete" data-wd="${i}">✕</button>
  </div>`).join("");
  c.querySelectorAll("[data-wd]").forEach(b=>{b.addEventListener("click",async()=>{
    const removed = ws[+b.dataset.wd];
    ws.splice(+b.dataset.wd,1);
    // Clean up tab assignments for deleted workspace
    const{tabAssignments:ta={}}=await chrome.storage.local.get("tabAssignments");
    for(const[id,wsId]of Object.entries(ta)){if(wsId===removed.id)delete ta[id];}
    tabAssignments=ta; workspaces=ws;
    await chrome.storage.local.set({workspaces:ws,activeWorkspace:null,tabAssignments:ta});
    activeWorkspace=null;
    renderWorkspaceSettings();render();showToast("Workspace deleted");
  });});
}

// ══════════════════
//  SETTINGS
// ══════════════════
async function initSettings(){
  await loadSettings();

  document.querySelectorAll(".threshold-btn").forEach(b=>{
    const ms=+b.dataset.ms; b.classList.toggle("active",ms===settings.staleThresholdMs);
    b.addEventListener("click",async()=>{
      settings.staleThresholdMs=ms;await chrome.storage.local.set({settings});
      document.querySelectorAll(".threshold-btn").forEach(x=>x.classList.remove("active"));
      b.classList.add("active"); notify(); loadTabs(); showToast("Threshold updated");
    });
  });

  const bt=document.getElementById("badgeToggle");
  bt.checked=settings.badgeEnabled;
  bt.addEventListener("change",async()=>{settings.badgeEnabled=bt.checked;await chrome.storage.local.set({settings});notify();});

  const st=document.getElementById("scheduleToggle"),sr=document.getElementById("scheduleTimeRow"),stm=document.getElementById("scheduleTime");
  if(settings.scheduledDeclutter){st.checked=true;sr.classList.remove("hidden");stm.value=`${String(settings.scheduledDeclutter.hour).padStart(2,"0")}:${String(settings.scheduledDeclutter.minute).padStart(2,"0")}`;}
  st.addEventListener("change",async()=>{
    if(st.checked){sr.classList.remove("hidden");const[h,m]=stm.value.split(":").map(Number);settings.scheduledDeclutter={hour:h,minute:m};}
    else{sr.classList.add("hidden");settings.scheduledDeclutter=null;}
    await chrome.storage.local.set({settings});
  });
  stm.addEventListener("change",async()=>{if(!st.checked)return;const[h,m]=stm.value.split(":").map(Number);settings.scheduledDeclutter={hour:h,minute:m};await chrome.storage.local.set({settings});showToast(`Scheduled at ${stm.value}`);});

  renderAutoCloseRules();
  renderWorkspaceSettings();
}

function renderAutoCloseRules(){
  const c=document.getElementById("autoCloseRules"), rules=settings.autoCloseRules||[];
  c.innerHTML=rules.map((r,i)=>{
    const go=ALL_GROUPS.map(g=>`<option value="${g}" ${r.group===g?'selected':''}>${GROUP_META[g]?.label||g}</option>`).join("");
    const to=TIME_OPTIONS.map(t=>`<option value="${t.ms}" ${r.thresholdMs===t.ms?'selected':''}>${t.label}</option>`).join("");
    return `<div class="rule-row"><span>Close</span><select class="rule-select" data-rg="${i}">${go}</select><span>after</span><select class="rule-time-select" data-rt="${i}">${to}</select><button class="rule-delete" data-rd="${i}">✕</button></div>`;
  }).join("");
  c.querySelectorAll("[data-rg]").forEach(s=>{s.addEventListener("change",async()=>{settings.autoCloseRules[+s.dataset.rg].group=s.value;await chrome.storage.local.set({settings});});});
  c.querySelectorAll("[data-rt]").forEach(s=>{s.addEventListener("change",async()=>{settings.autoCloseRules[+s.dataset.rt].thresholdMs=+s.value;await chrome.storage.local.set({settings});});});
  c.querySelectorAll("[data-rd]").forEach(b=>{b.addEventListener("click",async()=>{settings.autoCloseRules.splice(+b.dataset.rd,1);await chrome.storage.local.set({settings});renderAutoCloseRules();showToast("Rule removed");});});
}

// ══════════════════
//  EXPORT
// ══════════════════
function exportTabs(){
  const tabs=getFiltered();
  const text=`# TabSweep Export (${new Date().toLocaleString()})\n\n${tabs.map(t=>`- [${t.title}](${t.url})`).join("\n")}`;
  navigator.clipboard.writeText(text).then(()=>showToast(`Copied ${tabs.length} tabs`)).catch(()=>showToast("Copy failed"));
}

// ══════════════════
//  KEYBOARD
// ══════════════════
function initKeyboard(){
  document.addEventListener("keydown",e=>{
    const inp=["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName);
    if(e.key==="/"&&!inp){e.preventDefault();switchPanel("main");document.getElementById("searchInput").focus();return;}
    if(e.key==="Escape"){
      if(!document.getElementById("snoozeModal").classList.contains("hidden")){closeSnoozeModal();return;}
      if(!document.getElementById("sessionModal").classList.contains("hidden")){closeSessionModal();return;}
      if(!document.getElementById("workspaceModal").classList.contains("hidden")){closeWorkspaceModal();return;}
      const s=document.getElementById("searchInput");
      if(document.activeElement===s){s.value="";searchQuery="";s.blur();render();return;}
    }
    if(inp)return;
    if(e.key==="d")declutterStale();
    else if(e.key==="z")undoClose();
    else if(e.key==="e")exportTabs();
    else{const n=+e.key;if(n>=1&&n<=9){const chips=document.querySelectorAll("#filterChips .chip");if(chips[n-1])chips[n-1].click();}}
  });
}

// ══════════════════
//  NAV
// ══════════════════
function switchPanel(p){
  document.querySelectorAll(".nav-tab").forEach(t=>t.classList.toggle("active",t.dataset.panel===p));
  document.querySelectorAll(".panel").forEach(el=>el.classList.toggle("active",el.id===`panel-${p}`));
  if(p==="sessions")renderSessions();
  if(p==="snoozed")renderSnoozed();
  if(p==="archive")renderArchive();
}

// ══════════════════
//  INIT
// ══════════════════
document.addEventListener("DOMContentLoaded",()=>{
  loadTabs();
  initSettings();
  initKeyboard();

  // ── Live Updates ──
  let refreshTimer;
  const refresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(loadTabs, 150); // Debounce refresh
  };
  chrome.tabs.onCreated.addListener(refresh);
  chrome.tabs.onRemoved.addListener(refresh);
  chrome.tabs.onMoved.addListener(refresh);
  chrome.tabs.onActivated.addListener(refresh);
  chrome.tabs.onUpdated.addListener((id, change) => {
    if (change.status === "complete" || change.title || change.url || change.favIconUrl) {
      refresh();
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") refresh();
  });

  document.getElementById("searchInput").addEventListener("input",e=>{searchQuery=e.target.value;render();});
  document.getElementById("archiveSearch").addEventListener("input",e=>{archiveQuery=e.target.value;renderArchive();});

  document.querySelectorAll(".sort-btn").forEach(b=>{b.addEventListener("click",()=>{
    document.querySelectorAll(".sort-btn").forEach(x=>x.classList.remove("active"));
    b.classList.add("active");currentSort=b.dataset.sort;render();
  });});

  document.querySelectorAll(".nav-tab").forEach(t=>{t.addEventListener("click",()=>switchPanel(t.dataset.panel));});

  document.getElementById("btnExport").addEventListener("click",exportTabs);
  document.querySelectorAll(".snooze-opt").forEach(b=>{b.addEventListener("click",()=>snoozeTab(+b.dataset.mins));});
  document.getElementById("snoozeCancel").addEventListener("click",closeSnoozeModal);

  document.getElementById("btnSaveSession").addEventListener("click",openSessionModal);
  document.getElementById("sessionCancel").addEventListener("click",closeSessionModal);
  document.getElementById("sessionSave").addEventListener("click",saveSession);

  document.getElementById("btnAddRule").addEventListener("click",async()=>{
    settings.autoCloseRules.push({group:"social",thresholdMs:1800000});
    await chrome.storage.local.set({settings});renderAutoCloseRules();
  });

  document.getElementById("btnAddWorkspace").addEventListener("click",openWorkspaceModal);
  document.getElementById("workspaceCancel").addEventListener("click",closeWorkspaceModal);
  document.getElementById("workspaceSave").addEventListener("click",createWorkspace);

  document.getElementById("btnClearArchive").addEventListener("click",async()=>{
    await chrome.storage.local.set({archive:[]});renderArchive();showToast("Archive cleared");
  });
});
