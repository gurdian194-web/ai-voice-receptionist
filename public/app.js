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

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

async function api(path, options) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function setStatus(text) {
  document.getElementById("status").textContent = text;
}

async function load() {
  state.data = await api("/api/dashboard");
  render();
  setStatus(`${state.data.calls.length} calls · ${state.data.llm} · ${state.data.bookings.length} visits booked`);
}

function scorePill(score) {
  const tones = {
    hot: "bg-[#f4d6cc] text-[#8a2f16]",
    warm: "bg-[#f3e2c8] text-[#8a4b16]",
    cold: "bg-[#dde7f4] text-[#244066]",
  };
  if (!score) return `<span class="rounded-full bg-[#efe6d8] px-2 py-1 text-xs text-[#6d6256]">Open</span>`;
  return `<span class="rounded-full px-2 py-1 text-xs ${tones[score] || tones.cold}">${escapeHtml(score)}</span>`;
}

function renderMetrics() {
  const m = state.data.metrics;
  const cards = [
    ["Calls handled", m.calls],
    ["Site visits booked", m.booked],
    ["Callback queue", m.callbacks],
    ["Missed revenue saved", money(m.missedRevenueCents)],
  ];
  document.getElementById("metrics").innerHTML = cards.map(([label, value]) => `
    <article class="rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">
      <p class="text-xs uppercase tracking-[0.16em] text-[#8a6a52]">${escapeHtml(label)}</p>
      <p class="font-display mt-2 text-3xl">${escapeHtml(value)}</p>
    </article>
  `).join("");
}

function callTable(rows) {
  if (!rows.length) return `<p class="text-[#6d6256]">No calls yet. Talk to Avery to create one.</p>`;
  return `
    <div class="overflow-x-auto rounded-2xl border border-[#e4d8c6] bg-[#fffdf9]">
      <table class="min-w-full text-left text-sm">
        <thead class="border-b border-[#e4d8c6] text-xs uppercase tracking-[0.14em] text-[#8a6a52]">
          <tr>
            <th class="px-4 py-3">Caller</th>
            <th class="px-4 py-3">Need</th>
            <th class="px-4 py-3">Project</th>
            <th class="px-4 py-3">Score</th>
            <th class="px-4 py-3">Next action</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((call) => `
            <tr class="cursor-pointer border-b border-[#f0e6d8] hover:bg-[#faf6ef]" data-call="${escapeHtml(call.id)}">
              <td class="px-4 py-3 font-medium">${escapeHtml(call.caller_name || "Unknown caller")}</td>
              <td class="px-4 py-3">${escapeHtml((call.intent || "unknown").replaceAll("_", " "))}</td>
              <td class="px-4 py-3">${escapeHtml(call.project_type || "—")}</td>
              <td class="px-4 py-3">${scorePill(call.score)}</td>
              <td class="px-4 py-3">${escapeHtml(call.next_action || "In progress")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderDashboard() {
  return `
    <div class="mb-6">${callTable(state.data.calls.slice(0, 8))}</div>
    <div class="grid gap-4 lg:grid-cols-2">
      <section class="rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">
        <h3 class="font-display text-2xl">Upcoming visits</h3>
        ${renderBookings(state.data.bookings.slice(0, 5))}
      </section>
      <section class="rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">
        <h3 class="font-display text-2xl">Needs a callback</h3>
        ${renderCallbacks()}
      </section>
    </div>
  `;
}

function renderBookings(rows) {
  if (!rows.length) return `<p class="mt-3 text-sm text-[#6d6256]">No visits booked yet.</p>`;
  return `<ul class="mt-3 space-y-3">${rows.map((booking) => `
    <li class="rounded-xl border border-[#e4d8c6] p-3">
      <p class="font-medium">${escapeHtml(booking.label || booking.starts_at)}</p>
      <p class="text-sm text-[#6d6256]">${escapeHtml(booking.caller_name)} · ${escapeHtml(booking.project_type || "site visit")}</p>
    </li>
  `).join("")}</ul>`;
}

function renderCalendar() {
  const days = {};
  for (const slot of state.data.slots) {
    const day = slot.starts_at.slice(0, 10);
    days[day] ??= [];
    days[day].push(slot);
  }
  return `<div class="grid gap-3 md:grid-cols-2">${Object.entries(days).map(([day, slots]) => `
    <section class="rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">
      <h3 class="font-medium">${escapeHtml(day)}</h3>
      <ul class="mt-2 space-y-2 text-sm">${slots.map((slot) => `
        <li class="flex justify-between gap-2">
          <span>${escapeHtml(slot.label)}</span>
          <span class="${slot.status === "open" ? "text-[#245c32]" : "text-[#8a2f16]"}">${escapeHtml(slot.status)}</span>
        </li>
      `).join("")}</ul>
    </section>
  `).join("")}</div>
  <section class="mt-6 rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">
    <h3 class="font-display text-2xl">Confirmed visits</h3>
    ${renderBookings(state.data.bookings)}
  </section>`;
}

function renderCallbacks() {
  if (!state.data.callbacks.length) return `<p class="mt-3 text-sm text-[#6d6256]">No callbacks waiting.</p>`;
  return `<ul class="mt-3 space-y-3">${state.data.callbacks.map((item) => `
    <li class="rounded-xl border border-[#e4d8c6] p-3">
      <p class="font-medium">${escapeHtml(item.caller_name || "Unknown caller")} · ${escapeHtml(item.urgency)}</p>
      <p class="text-sm text-[#6d6256]">${escapeHtml(item.reason)} ${item.phone ? `· ${escapeHtml(item.phone)}` : ""}</p>
      <button data-callback="${escapeHtml(item.id)}" class="mt-2 text-sm text-[#c45c26]">Mark called</button>
    </li>
  `).join("")}</ul>`;
}

function renderOutbox() {
  if (!state.data.outbox.length) return `<p class="text-[#6d6256]">No owner notices yet.</p>`;
  return `<div class="space-y-3">${state.data.outbox.map((message) => `
    <article class="rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">
      <p class="text-xs uppercase tracking-[0.14em] text-[#8a6a52]">${escapeHtml(message.to_addr)}</p>
      <h3 class="mt-1 font-medium">${escapeHtml(message.subject)}</h3>
      <pre class="mt-2 whitespace-pre-wrap font-sans text-sm text-[#3f3830]">${escapeHtml(message.body)}</pre>
    </article>
  `).join("")}</div>`;
}

function render() {
  document.getElementById("view-title").textContent = titles[state.view];
  document.querySelectorAll(".nav-btn").forEach((button) => {
    button.classList.toggle("bg-[#3f5c4c]", button.dataset.view === state.view);
  });
  renderMetrics();
  const view = document.getElementById("view");
  if (state.view === "dashboard") view.innerHTML = renderDashboard();
  if (state.view === "calls") view.innerHTML = callTable(state.data.calls);
  if (state.view === "calendar") view.innerHTML = renderCalendar();
  if (state.view === "callbacks") view.innerHTML = `<section class="rounded-2xl border border-[#e4d8c6] bg-[#fffdf9] p-4">${renderCallbacks()}</section>`;
  if (state.view === "outbox") view.innerHTML = renderOutbox();
}

async function openCall(id) {
  const detail = await api(`/api/calls/${id}`);
  const call = detail.call;
  const drawer = document.getElementById("drawer");
  drawer.classList.remove("hidden");
  drawer.innerHTML = `
    <div class="flex items-start justify-between gap-3">
      <div>
        <p class="text-xs uppercase tracking-[0.16em] text-[#8a6a52]">${escapeHtml(call.channel)}</p>
        <h3 class="font-display text-3xl">${escapeHtml(call.caller_name || "Unknown caller")}</h3>
        <p class="text-sm text-[#6d6256]">${escapeHtml(call.phone || "No phone yet")}</p>
      </div>
      <button id="close-drawer" class="rounded-xl border border-[#e4d8c6] px-3 py-1">Close</button>
    </div>
    <div class="mt-4 flex flex-wrap gap-2">${scorePill(call.score)}<span class="text-sm">${escapeHtml(call.status)}</span></div>
    <p class="mt-3 text-sm">${escapeHtml(call.summary || "Call still open.")}</p>
    <p class="mt-2 text-sm"><strong>Next:</strong> ${escapeHtml(call.next_action || "Finish the call.")}</p>
    ${detail.booking ? `<p class="mt-2 text-sm"><strong>Visit:</strong> ${escapeHtml(detail.booking.label)}</p>` : ""}
    <h4 class="mt-6 font-medium">Transcript</h4>
    <ol class="mt-2 space-y-3">${detail.messages.map((message) => `
      <li class="rounded-xl border border-[#e4d8c6] p-3">
        <p class="text-xs uppercase tracking-[0.14em] text-[#8a6a52]">${escapeHtml(message.role)}</p>
        <p class="mt-1 text-sm">${escapeHtml(message.body)}</p>
      </li>
    `).join("")}</ol>
  `;
}

document.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  try {
    if (target.dataset.view) {
      state.view = target.dataset.view;
      render();
    }
    const row = target.closest("[data-call]");
    if (row instanceof HTMLElement && row.dataset.call) await openCall(row.dataset.call);
    if (target.id === "close-drawer") document.getElementById("drawer").classList.add("hidden");
    if (target.id === "reset-demo") {
      await api("/api/demo/reset", { method: "POST", body: "{}" });
      document.getElementById("drawer").classList.add("hidden");
      await load();
    }
    if (target.dataset.callback) {
      await api(`/api/callbacks/${target.dataset.callback}/done`, { method: "POST", body: "{}" });
      await load();
    }
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Something went wrong");
  }
});

load().catch((error) => setStatus(error.message));
