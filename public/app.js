const state = {
  view: "dashboard",
  data: null,
};

const titles = {
  dashboard: "Dashboard",
  calls: "Calls",
  calendar: "Bookings",
  callbacks: "Callback queue",
  outbox: "Owner outbox",
};

const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format((cents || 0) / 100);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ICONS = {
  wave: '<path d="M4 12h2M8 8v8M12 5v14M16 8v8M20 12h-2"/>',
  phone: '<path d="M7.2 4.5h2.6l1.4 3.8-1.9 1.3a9 9 0 0 0 5.1 5.1l1.3-1.9 3.8 1.4v2.6a1.8 1.8 0 0 1-2 1.8A14.5 14.5 0 0 1 5.4 6.5a1.8 1.8 0 0 1 1.8-2z"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="m9.5 14.5 2 2 3.5-3.5"/>',
  callback: '<path d="M7.2 4.5h2.6l1.4 3.8-1.9 1.3a9 9 0 0 0 5.1 5.1l1.3-1.9 3.8 1.4v2.6a1.8 1.8 0 0 1-2 1.8A14.5 14.5 0 0 1 5.4 6.5a1.8 1.8 0 0 1 1.8-2z"/><path d="M15 3.5h5.5V9"/><path d="m20.5 3.5-5 5"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 5.5 7.5-5.5"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
  reset: '<path d="M5 12a7 7 0 1 0 2.1-5"/><path d="M5 4.5V8h3.5"/>',
  close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4.5 3.5 19h17z"/><path d="M12 10v4"/>',
  arrow: '<path d="M5 12h13"/><path d="m13 6 6 6-6 6"/>',
  siren: '<path d="M7 18v-5a5 5 0 0 1 10 0v5"/><path d="M5 18h14v2.5H5zM12 3v2M4.5 6l1.4 1.4M19.5 6l-1.4 1.4"/>',
};

function icon(name, attrs = "") {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${attrs}>${ICONS[name] || ""}</svg>`;
}

function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((slot) => { slot.outerHTML = icon(slot.dataset.icon); });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

/* ---------- Network + feedback ---------- */
let inflight = 0;
function progress(on) {
  const bar = document.getElementById("progress");
  inflight = Math.max(0, inflight + (on ? 1 : -1));
  bar.classList.toggle("is-busy", inflight > 0);
  bar.classList.toggle("is-done", inflight === 0);
}

async function api(path, options) {
  progress(true);
  try {
    const response = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Request failed");
    return payload;
  } finally {
    progress(false);
  }
}

function setStatus(text) {
  document.getElementById("status").textContent = text;
}

function toast(text, kind = "ok") {
  const root = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = `toast ${kind === "error" ? "error" : ""}`;
  el.setAttribute("role", kind === "error" ? "alert" : "status");
  el.innerHTML = `${icon(kind === "error" ? "alert" : "check")}<span>${escapeHtml(text)}</span>`;
  root.appendChild(el);
  window.setTimeout(() => { el.classList.add("out"); window.setTimeout(() => el.remove(), 240); }, 3400);
}

async function busy(button, task) {
  const original = button.innerHTML;
  button.classList.add("is-busy");
  button.innerHTML = `<span class="spin" aria-hidden="true"></span>${escapeHtml(button.textContent.trim())}`;
  try {
    return await task();
  } finally {
    button.classList.remove("is-busy");
    button.innerHTML = original;
  }
}

async function load() {
  state.data = await api("/api/dashboard");
  render();
  setStatus(`${state.data.calls.length} calls · ${state.data.llm} · ${state.data.bookings.length} visits booked`);
}

/* ---------- Helpers ---------- */
const SCORE_COLOR = { hot: "var(--hot)", warm: "var(--warm)", cold: "var(--cold)" };

function scorePill(score) {
  if (!score) return `<span class="pill outline"><i></i>Open</span>`;
  const tone = ["hot", "warm", "cold"].includes(score) ? score : "cold";
  return `<span class="pill ${tone}"><i></i>${escapeHtml(score[0].toUpperCase() + score.slice(1))}</span>`;
}

function intentLabel(intent) {
  const text = String(intent || "unknown").replaceAll("_", " ");
  return text[0].toUpperCase() + text.slice(1);
}

const cap = (s) => { const t = String(s || ""); return t ? t[0].toUpperCase() + t.slice(1) : t; };

function initials(name) {
  const parts = String(name || "").split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function callColor(call) {
  if (call.status === "emergency" || call.intent === "emergency") return "var(--hot)";
  if (call.status === "spam" || call.intent === "vendor_spam") return "var(--faint)";
  return SCORE_COLOR[call.score] || "var(--lime)";
}

function timeOf(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
}

function roll(root) {
  root.querySelectorAll("[data-roll]").forEach((el) => {
    const target = Number(el.dataset.roll);
    const show = (v) => (el.dataset.format === "money" ? money(v) : String(Math.round(v)));
    if (reduceMotion || !Number.isFinite(target)) { el.textContent = show(target); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 1100);
      el.textContent = show(target * (1 - Math.pow(1 - t, 4)));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function rays(count, inner, outer, size) {
  const c = size / 2;
  let out = "";
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const len = outer - inner;
    const x1 = c + Math.cos(a) * inner;
    const y1 = c + Math.sin(a) * inner;
    const x2 = c + Math.cos(a) * (inner + len);
    const y2 = c + Math.sin(a) * (inner + len);
    const lo = (0.25 + 0.35 * Math.abs(Math.sin(i * 1.7))).toFixed(2);
    const d = ((i % 9) * 0.12 + (i % 4) * 0.07).toFixed(2);
    out += `<line class="ray" x1="${x2.toFixed(1)}" y1="${y2.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" style="--d:-${d}s;--lo:${lo}"/>`;
  }
  return out;
}

function emptyState(title, text) {
  return `<div class="empty">
    <svg viewBox="0 0 110 44" fill="none" aria-hidden="true">${[6, 14, 22, 30, 38, 46, 54, 62, 70, 78, 86, 94, 102].map((x, i) => `<rect x="${x}" y="${22 - (i % 3) * 2}" width="3" height="${4 + (i % 3) * 4}" rx="1.5" fill="rgba(200,245,96,${i % 2 ? 0.25 : 0.45})"/>`).join("")}</svg>
    <h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></div>`;
}

function viewHead(eyebrow, title, lede, actions = "") {
  return `<div class="view-head">
    <div><p class="label">${eyebrow}</p><h1>${title}</h1>${lede ? `<p>${lede}</p>` : ""}</div>
    ${actions ? `<div class="actions">${actions}</div>` : ""}
  </div>`;
}

/* ---------- Dashboard ---------- */
function renderHero() {
  const m = state.data.metrics;
  return `
    <section class="card hero" aria-label="Today at the front desk">
      <div class="hero-main">
        <p class="label" style="display:flex;align-items:center;gap:8px"><span class="live" aria-hidden="true"></span>Revenue Avery kept from going to voicemail</p>
        <p class="hero-num" data-roll="${m.missedRevenueCents}" data-format="money">${money(m.missedRevenueCents)}</p>
        <p class="hero-sub">Estimated job value from calls that would have rung out. <b>${m.booked} site visits</b> on the calendar, nobody put on hold.</p>
        <div class="hero-stats">
          <span class="pill hot"><i></i>${m.hot} hot leads</span>
          <span class="pill warm"><i></i>${m.callbacks} callbacks</span>
          <span class="pill outline"><i></i>${m.spam} spam screened</span>
        </div>
      </div>
      <div class="orb" aria-label="${m.calls} calls handled">
        <svg class="rays" viewBox="0 0 280 280" aria-hidden="true">${rays(64, 92, 132, 280)}</svg>
        <span class="halo" aria-hidden="true"></span><span class="halo" aria-hidden="true"></span>
        <div class="core"><span class="num" data-roll="${m.calls}">${m.calls}</span><span>calls answered</span></div>
      </div>
    </section>`;
}

function renderLine() {
  const calls = [...state.data.calls].reverse();
  if (!calls.length) return "";
  const max = Math.max(...calls.map((call) => call.estimated_value_cents || 0), 1);
  return `
    <section class="card line-card">
      <div class="card-h"><h2>The line</h2><span class="label">One bar per call · height is job value</span></div>
      <div class="card-b">
        <div class="wave" role="list">
          ${calls.map((call, i) => {
            const v = call.estimated_value_cents || 0;
            const h = Math.max(10, Math.round((v / max) * 100));
            const label = `${call.caller_name || "Unknown caller"} · ${intentLabel(call.intent)}${v ? ` · ${money(v)}` : ""}`;
            return `<button class="wave-bar" role="listitem" data-call="${escapeHtml(call.id)}" style="--h:${h}%;--c:${callColor(call)};--d:${i * 45}ms" aria-label="${escapeHtml(label)}"><b></b><span class="tip">${escapeHtml(label)}</span></button>`;
          }).join("")}
        </div>
        <div class="wave-legend">
          <span><i style="background:var(--hot)"></i>Hot or emergency</span>
          <span><i style="background:var(--warm)"></i>Warm</span>
          <span><i style="background:var(--cold)"></i>Cold</span>
          <span><i style="background:var(--faint)"></i>Spam</span>
        </div>
      </div>
    </section>`;
}

function renderKpis() {
  const m = state.data.metrics;
  const total = Math.max(m.calls, 1);
  const items = [
    ["Calls handled", m.calls, "every ring answered", 1, "var(--lime)"],
    ["Site visits booked", m.booked, "straight to the calendar", m.booked / total, "var(--lime)"],
    ["Hot leads", m.hot, "ready to quote", m.hot / total, "var(--hot)"],
    ["Callback queue", m.callbacks, "need Jonah", m.callbacks / total, "var(--warm)"],
  ];
  return `<div class="kpis filled-target">${items.map(([label, value, hint, p, c]) => `
    <div class="card kpi"><span class="label">${label}</span><span class="num" data-roll="${value}">${value}</span><p class="hint">${hint}</p><div class="meter"><b style="--p:${Math.min(1, p).toFixed(3)};--c:${c}"></b></div></div>`).join("")}</div>`;
}

function callRows(rows, { head = true } = {}) {
  if (!rows.length) return emptyState("No calls yet", "Talk to Avery and the call shows up here with a score and next step.");
  return `
    ${head ? `<div class="rows-head"><span></span><span>Caller</span><span class="proj">Project</span><span>Score</span><span>Next action</span></div>` : ""}
    <div class="rows">${rows.map((call) => `
      <button class="call-row" data-call="${escapeHtml(call.id)}" style="--edge:${callColor(call)}">
        <span class="avatar">${escapeHtml(initials(call.caller_name))}</span>
        <span style="min-width:0"><span class="who">${escapeHtml(call.caller_name || "Unknown caller")}</span><span class="sub">${escapeHtml(intentLabel(call.intent))} · ${escapeHtml(timeOf(call.started_at))}</span></span>
        <span class="proj">${escapeHtml(cap(call.project_type) || "No project")}</span>
        <span>${call.status === "emergency" ? `<span class="pill hot pulse"><i></i>Emergency</span>` : scorePill(call.score)}</span>
        <span class="next">${escapeHtml(call.next_action || "In progress")}</span>
      </button>`).join("")}
    </div>`;
}

function renderVisits(rows) {
  if (!rows.length) return emptyState("No visits booked yet", "When a caller is a fit, Avery offers open slots and books one.");
  return `<div class="visits">${rows.map((booking) => {
    const date = new Date(booking.starts_at);
    const ok = !Number.isNaN(date.getTime());
    return `
      <div class="visit">
        <span class="date">${ok ? `<span>${date.toLocaleString("en-US", { month: "short" })}</span><b>${date.getDate()}</b>` : `<b>·</b>`}</span>
        <span style="min-width:0"><span class="t" style="display:block">${escapeHtml(booking.label || booking.starts_at)}</span><span class="s" style="display:block">${escapeHtml(booking.caller_name)} · ${escapeHtml(cap(booking.project_type) || "Site visit")}</span></span>
      </div>`;
  }).join("")}</div>`;
}

function renderCallbackList() {
  const items = state.data.callbacks;
  if (!items.length) return emptyState("No callbacks waiting", "Avery hands a call to Jonah only when it needs a human.");
  return `<div class="cbs">${items.map((item) => {
    const urgent = item.urgency === "emergency";
    return `
      <div class="cb ${urgent ? "emergency" : ""}" id="cb-${escapeHtml(item.id)}">
        <span class="ico">${icon(urgent ? "siren" : "callback")}</span>
        <span style="min-width:0"><span class="t">${escapeHtml(item.caller_name || "Unknown caller")}<span class="pill ${urgent ? "hot pulse" : "warm"}"><i></i>${escapeHtml(cap(item.urgency))}</span></span><span class="r" style="display:block">${escapeHtml(item.reason)}${item.phone ? ` · ${escapeHtml(item.phone)}` : ""}</span></span>
        <button class="btn btn-sm" data-callback="${escapeHtml(item.id)}">${icon("check")}Mark called</button>
      </div>`;
  }).join("")}</div>`;
}

function renderDashboard() {
  const d = state.data;
  return `
    ${viewHead(escapeHtml(d.company?.name || "Ridge & Pine Remodeling"), "Every call, answered.", "Avery picks up, qualifies the job and books the site visit. Click a bar or a row to read the call.", `<a href="/talk.html" class="btn">${icon("mic")}Try a call</a>`)}
    <div class="stack stagger">
      ${renderHero()}
      ${renderLine()}
      ${renderKpis()}
      <div class="grid-2">
        <section class="card">
          <div class="card-h"><h2>Upcoming visits</h2><button class="btn btn-quiet btn-sm" data-goto="calendar">Calendar${icon("arrow")}</button></div>
          <div class="card-b">${renderVisits(d.bookings.slice(0, 4))}</div>
        </section>
        <section class="card">
          <div class="card-h"><h2>Needs a callback</h2><span class="pill warm"><i></i>${d.callbacks.length} open</span></div>
          <div class="card-b">${renderCallbackList()}</div>
        </section>
      </div>
      <section class="card">
        <div class="card-h"><h2>Latest calls</h2><button class="btn btn-quiet btn-sm" data-goto="calls">All calls${icon("arrow")}</button></div>
        ${callRows(d.calls.slice(0, 6))}
      </section>
    </div>`;
}

function renderCalls() {
  return `
    ${viewHead("Call log", "Calls", "Newest first. Each call has a score, a summary and the next step Avery set.")}
    <div class="stagger"><section class="card">${callRows(state.data.calls)}</section></div>`;
}

function renderCalendar() {
  const days = {};
  for (const slot of state.data.slots) {
    const day = slot.starts_at.slice(0, 10);
    days[day] ??= [];
    days[day].push(slot);
  }
  const booked = state.data.slots.filter((slot) => slot.status !== "open").length;
  return `
    ${viewHead("Site visits", "Bookings", "Open slots Avery can offer, and the visits she already booked.", `<span class="pill lime"><i></i>${booked} of ${state.data.slots.length} slots booked</span>`)}
    <div class="stack stagger">
      <section class="card">
        <div class="card-h"><h2>Confirmed visits</h2></div>
        <div class="card-b">${renderVisits(state.data.bookings)}</div>
      </section>
      <div class="days">${Object.entries(days).map(([day, slots]) => {
        const date = new Date(`${day}T12:00:00`);
        const ok = !Number.isNaN(date.getTime());
        return `
          <section class="card day">
            <h3>${ok ? escapeHtml(date.toLocaleDateString("en-US", { weekday: "long" })) : escapeHtml(day)}</h3>
            <p class="dsub">${ok ? escapeHtml(date.toLocaleDateString("en-US", { month: "long", day: "numeric" })) : ""}</p>
            <div class="slots">${slots.map((slot) => {
              const open = slot.status === "open";
              const time = String(slot.label).split(/,\s*/).pop();
              return `<span class="slot ${open ? "" : "booked"}"><span>${escapeHtml(time)}</span><span style="font-size:12px">${open ? "Open" : "Booked"}</span></span>`;
            }).join("")}</div>
          </section>`;
      }).join("")}</div>
    </div>`;
}

function renderCallbacks() {
  return `
    ${viewHead("Human in the loop", "Callback queue", "Calls Avery handed to Jonah: emergencies first, then follow-ups.")}
    <div class="stagger"><section class="card"><div class="card-b" style="padding-top:20px">${renderCallbackList()}</div></section></div>`;
}

function renderOutbox() {
  const box = state.data.outbox;
  return `
    ${viewHead("Demo outbox · nothing leaves this machine", "Owner outbox", "The summary Jonah gets after every call.")}
    ${box.length ? `<div class="mails stagger">${box.map((message) => `
      <article class="card mail">
        <div class="meta"><span class="pill lime"><i></i>Owner notice</span><span>${escapeHtml(message.to_addr)}</span></div>
        <h3>${escapeHtml(message.subject)}</h3>
        <pre>${escapeHtml(message.body)}</pre>
      </article>`).join("")}</div>`
      : `<section class="card">${emptyState("No owner notices yet", "Finish a call with Avery and the summary lands here.")}</section>`}`;
}

function render(animate = true) {
  document.getElementById("view-title").textContent = titles[state.view];
  document.title = `${titles[state.view]} · Ridge & Pine Reception`;
  document.querySelectorAll(".nav-btn, .tabbar button").forEach((button) => {
    const on = button.dataset.view === state.view;
    button.classList.toggle("is-active", on);
    if (on) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.querySelectorAll('[data-count="callbacks"]').forEach((el) => { el.textContent = state.data.callbacks.length ? String(state.data.callbacks.length) : ""; });
  const view = document.getElementById("view");
  const renderers = { dashboard: renderDashboard, calls: renderCalls, calendar: renderCalendar, callbacks: renderCallbacks, outbox: renderOutbox };
  view.innerHTML = renderers[state.view]();
  if (animate) { view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter"); }
  roll(view);
  requestAnimationFrame(() => view.querySelectorAll(".filled-target").forEach((el) => el.classList.add("filled")));
}

function go(view) {
  if (!titles[view]) return;
  state.view = view;
  if (state.data) render();
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}

/* ---------- Drawer ---------- */
let lastFocus = null;
function closeDrawer() {
  document.getElementById("drawer").classList.remove("open");
  document.getElementById("scrim").classList.remove("open");
  lastFocus?.focus?.();
}

async function openCall(id) {
  const drawer = document.getElementById("drawer");
  if (!drawer.classList.contains("open")) lastFocus = document.activeElement;
  const detail = await api(`/api/calls/${id}`);
  const call = detail.call;
  const facts = [
    ["Phone", call.phone],
    ["Project", cap(call.project_type)],
    ["Timeline", call.timeline],
    ["Budget", call.budget],
    ["Address", [call.address, call.zip].filter(Boolean).join(" ")],
    ["Est. value", call.estimated_value_cents ? money(call.estimated_value_cents) : ""],
  ].filter(([, value]) => value);
  drawer.innerHTML = `
    <div class="drawer-h">
      <div style="flex:1;min-width:0">
        <p class="label">${escapeHtml(call.channel)} · ${escapeHtml(timeOf(call.started_at))}</p>
        <h2 id="drawer-title">${escapeHtml(call.caller_name || "Unknown caller")}</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${call.status === "emergency" ? `<span class="pill hot pulse"><i></i>Emergency</span>` : scorePill(call.score)}<span class="pill outline">${escapeHtml(intentLabel(call.intent))}</span><span class="pill outline">${escapeHtml(cap(call.status))}</span></div>
      </div>
      <button id="close-drawer" class="btn btn-quiet btn-icon" aria-label="Close">${icon("close")}</button>
    </div>
    <div class="drawer-b">
      <div class="summary">
        <p class="k">Summary</p>
        <p>${escapeHtml(call.summary || "Call still open.")}</p>
        <p class="k" style="margin-top:12px">Next</p>
        <p>${escapeHtml(call.next_action || "Finish the call.")}</p>
        ${detail.booking ? `<p class="k" style="margin-top:12px">Visit booked</p><p>${escapeHtml(detail.booking.label)}</p>` : ""}
      </div>
      ${facts.length ? `<div class="facts">${facts.map(([k, v]) => `<div class="fact"><span>${k}</span><b>${escapeHtml(v)}</b></div>`).join("")}</div>` : ""}
      <div>
        <p class="label" style="margin-bottom:10px">Transcript · ${detail.messages.length} turns</p>
        <div class="thread">${detail.messages.map((message, i) => {
          const avery = message.role === "receptionist";
          return `<div class="bubble ${avery ? "avery" : "caller"}" style="animation-delay:${Math.min(i, 10) * 40}ms"><span class="who">${avery ? "Avery" : "Caller"}</span>${escapeHtml(message.body)}</div>`;
        }).join("") || `<p class="muted">No transcript yet.</p>`}</div>
      </div>
    </div>`;
  drawer.classList.add("open");
  document.getElementById("scrim").classList.add("open");
  window.setTimeout(() => document.getElementById("close-drawer")?.focus(), 60);
}

/* ---------- Events ---------- */
hydrateIcons();
document.getElementById("scrim").addEventListener("click", closeDrawer);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.getElementById("drawer").classList.contains("open")) closeDrawer();
});

document.addEventListener("click", async (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  try {
    const nav = target.closest("[data-view]");
    if (nav) { go(nav.dataset.view); return; }
    const goto = target.closest("[data-goto]");
    if (goto) { go(goto.dataset.goto); return; }
    const row = target.closest("[data-call]");
    if (row) { await openCall(row.dataset.call); return; }
    if (target.closest("#close-drawer")) { closeDrawer(); return; }
    const reset = target.closest("#reset-demo");
    if (reset) {
      await busy(reset, async () => {
        await api("/api/demo/reset", { method: "POST", body: "{}" });
        closeDrawer();
        await load();
      });
      toast("Sample data restored.");
      return;
    }
    const cbButton = target.closest("[data-callback]");
    if (cbButton) {
      const id = cbButton.dataset.callback;
      await busy(cbButton, () => api(`/api/callbacks/${id}/done`, { method: "POST", body: "{}" }));
      const card = document.getElementById(`cb-${id}`);
      if (card && !reduceMotion) { card.classList.add("done"); await new Promise((r) => setTimeout(r, 280)); }
      await load();
      toast("Marked as called.");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong";
    setStatus(message);
    toast(message, "error");
  }
});

load().catch((error) => {
  setStatus(error.message);
  document.getElementById("view").innerHTML = `
    <div class="error-card" role="alert">
      <p style="font-weight:700">Couldn't load the front desk</p>
      <p class="muted">${escapeHtml(error.message)}</p>
      <button class="btn" onclick="location.reload()">${icon("reset")}Try again</button>
    </div>`;
});
