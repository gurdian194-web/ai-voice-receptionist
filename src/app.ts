import { id, nowIso, type SqlDb } from "./db";
import { fallbackSummary, greeting, planTurn, startState, type ConversationState } from "./domain/conversation";
import { knowledgeBlock, COMPANY } from "./domain/knowledge";
import { estimateValueCents, missedRevenueCents, scoreLead } from "./domain/scoring";
import type { CallIntent, CallRecord, SlotOffer } from "./domain/types";
import { sanitizeSpokenReply, type LlmProvider } from "./providers/llm";
import type { SpeechProvider } from "./providers/speech";
import { clip } from "./security";
import { ensureSeeded, resetDemo as resetSeed } from "./seed";
import { SCHEMA } from "./schema";

export interface AppEnv {
  db: SqlDb;
  llm: LlmProvider;
  speech: SpeechProvider;
}

interface MessageRow {
  id: string;
  call_id: string;
  role: string;
  body: string;
  created_at: string;
}

interface SlotRow {
  id: string;
  starts_at: string;
  label: string;
  status: string;
}

interface BookingRow {
  id: string;
  call_id: string | null;
  slot_id: string;
  caller_name: string;
  phone: string | null;
  address: string | null;
  project_type: string | null;
  status: string;
  created_at: string;
  label?: string;
  starts_at?: string;
}

interface CallbackRow {
  id: string;
  call_id: string;
  caller_name: string | null;
  phone: string | null;
  reason: string;
  urgency: string;
  status: string;
  created_at: string;
}

function asCall(row: Record<string, unknown>): CallRecord {
  return {
    id: String(row.id),
    channel: String(row.channel),
    status: String(row.status) as CallRecord["status"],
    intent: row.intent ? String(row.intent) as CallIntent : null,
    caller_name: row.caller_name ? String(row.caller_name) : null,
    phone: row.phone ? String(row.phone) : null,
    address: row.address ? String(row.address) : null,
    zip: row.zip ? String(row.zip) : null,
    project_type: row.project_type ? String(row.project_type) : null,
    timeline: row.timeline ? String(row.timeline) : null,
    budget: row.budget ? String(row.budget) : null,
    score: row.score ? String(row.score) as CallRecord["score"] : null,
    summary: row.summary ? String(row.summary) : null,
    next_action: row.next_action ? String(row.next_action) : null,
    transcript: row.transcript ? String(row.transcript) : null,
    llm_source: row.llm_source ? String(row.llm_source) : null,
    estimated_value_cents: Number(row.estimated_value_cents ?? 0),
    flagged: Number(row.flagged ?? 0),
    started_at: String(row.started_at),
    ended_at: row.ended_at ? String(row.ended_at) : null,
  };
}

function stateFromCall(call: CallRecord, offered: SlotOffer[], bookedLabel: string | null): ConversationState {
  return {
    intent: call.intent ?? "unknown",
    angry: call.flagged === 1 && call.intent === "existing_job",
    caller_name: call.caller_name,
    phone: call.phone,
    address: call.address,
    zip: call.zip,
    project_type: call.project_type,
    timeline: call.timeline,
    budget: call.budget,
    offered,
    bookedLabel,
    closed: call.status !== "open",
  };
}

async function addMessage(db: SqlDb, callId: string, role: string, body: string): Promise<void> {
  await db.prepare("INSERT INTO messages (id, call_id, role, body, created_at) VALUES (?, ?, ?, ?, ?)").bind(id(), callId, role, body, nowIso()).run();
}

async function openSlots(db: SqlDb): Promise<SlotOffer[]> {
  const rows = (await db.prepare("SELECT id, starts_at, label FROM slots WHERE status = ? ORDER BY starts_at ASC").bind("open").all<SlotRow>()).results;
  return rows.map((row) => ({ id: row.id, starts_at: row.starts_at, label: row.label }));
}

async function bookedLabelForCall(db: SqlDb, callId: string): Promise<string | null> {
  const row = await db.prepare(
    `SELECT slots.label AS label FROM bookings JOIN slots ON slots.id = bookings.slot_id WHERE bookings.call_id = ? AND bookings.status = ?`,
  ).bind(callId, "confirmed").first<{ label: string }>();
  return row?.label ?? null;
}

async function loadCall(db: SqlDb, callId: string): Promise<CallRecord | null> {
  const row = await db.prepare("SELECT * FROM calls WHERE id = ?").bind(callId).first<Record<string, unknown>>();
  return row ? asCall(row) : null;
}

async function saveCallState(db: SqlDb, callId: string, state: ConversationState, extra: Partial<CallRecord> = {}): Promise<void> {
  await db.prepare(
    `UPDATE calls SET intent = ?, caller_name = ?, phone = ?, address = ?, zip = ?, project_type = ?, timeline = ?, budget = ?,
     flagged = ?, status = COALESCE(?, status) WHERE id = ?`,
  ).bind(
    state.intent,
    state.caller_name,
    state.phone,
    state.address,
    state.zip,
    state.project_type,
    state.timeline,
    state.budget,
    extra.flagged ?? (state.angry || state.intent === "emergency" ? 1 : 0),
    extra.status ?? null,
    callId,
  ).run();
}

async function openCallback(db: SqlDb, call: CallRecord, reason: string, urgency: string): Promise<void> {
  const existing = await db.prepare("SELECT id FROM callbacks WHERE call_id = ? AND status = ?").bind(call.id, "open").first<{ id: string }>();
  if (existing) return;
  await db.prepare(
    "INSERT INTO callbacks (id, call_id, caller_name, phone, reason, urgency, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(id(), call.id, call.caller_name, call.phone, reason, urgency, "open", nowIso()).run();
}

export async function bookSlot(db: SqlDb, slotId: string, call: CallRecord): Promise<{ ok: true; label: string } | { ok: false; error: string }> {
  const slot = await db.prepare("SELECT * FROM slots WHERE id = ?").bind(slotId).first<SlotRow>();
  if (!slot) return { ok: false, error: "That time is not on the calendar." };
  if (slot.status !== "open") return { ok: false, error: "That time was just booked. Please pick another opening." };
  const taken = await db.prepare("SELECT id FROM bookings WHERE slot_id = ? AND status = ?").bind(slotId, "confirmed").first<{ id: string }>();
  if (taken) return { ok: false, error: "That time was just booked. Please pick another opening." };
  await db.prepare("UPDATE slots SET status = ? WHERE id = ? AND status = ?").bind("booked", slotId, "open").run();
  const still = await db.prepare("SELECT status FROM slots WHERE id = ?").bind(slotId).first<{ status: string }>();
  if (still?.status !== "booked") return { ok: false, error: "That time was just booked. Please pick another opening." };
  await db.prepare(
    "INSERT INTO bookings (id, call_id, slot_id, caller_name, phone, address, project_type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(id(), call.id, slotId, call.caller_name || "Caller", call.phone, call.address, call.project_type, "confirmed", nowIso()).run();
  return { ok: true, label: slot.label };
}

async function speakReply(env: AppEnv, fallback: string, state: ConversationState, utterance: string): Promise<{ reply: string; source: string }> {
  if (env.llm.name !== "workers-ai") return { reply: fallback, source: "fallback" };
  try {
    const drafted = await env.llm.complete([
      {
        role: "system",
        content: `You are ${COMPANY.receptionist}, the receptionist for ${COMPANY.name}. Speak in one to three short phone sentences. ${knowledgeBlock()} Never invent appointment times. If a fallback line is provided, keep its facts and questions.`,
      },
      {
        role: "user",
        content: `Caller said: ${utterance}\nKnown details: ${JSON.stringify({
          name: state.caller_name,
          phone: state.phone,
          address: state.address,
          zip: state.zip,
          project: state.project_type,
          timeline: state.timeline,
          budget: state.budget,
          intent: state.intent,
        })}\nRequired reply facts: ${fallback}\nRewrite the required reply in a warm receptionist voice.`,
      },
    ]);
    const cleaned = sanitizeSpokenReply(drafted, fallback);
    if (cleaned !== fallback) return { reply: cleaned, source: "workers-ai" };
    const retry = await env.llm.complete([
      {
        role: "system",
        content: `You are ${COMPANY.receptionist}, the receptionist for ${COMPANY.name}. Reply with only the spoken line. Keep every fact and question from the required reply, including any appointment times.`,
      },
      { role: "user", content: fallback },
    ]);
    const retried = sanitizeSpokenReply(retry, fallback);
    return { reply: retried, source: retried === fallback ? "fallback" : "workers-ai" };
  } catch (error) {
    console.error(JSON.stringify({ event: "llm.reply.fallback", message: error instanceof Error ? error.message : "llm failed" }));
    return { reply: fallback, source: "fallback" };
  }
}

async function summarizeCall(env: AppEnv, call: CallRecord, transcript: string, bookedLabel: string | null, state: ConversationState) {
  const fallback = fallbackSummary(state, bookedLabel);
  if (env.llm.name !== "workers-ai") return { ...fallback, source: "fallback" };
  try {
    const drafted = await env.llm.complete([
      { role: "system", content: "Summarize a contractor receptionist call in two sentences. Then write one next action. Return plain text only." },
      { role: "user", content: `Transcript:\n${transcript}\nBooked: ${bookedLabel ?? "none"}\nFallback summary: ${fallback.summary}\nFallback next action: ${fallback.nextAction}` },
    ]);
    const text = drafted.replace(/\s+/g, " ").trim();
    if (text.length < 20) return { ...fallback, source: "fallback" };
    return { summary: text.slice(0, 400), nextAction: fallback.nextAction, source: "workers-ai" };
  } catch {
    return { ...fallback, source: "fallback" };
  }
}

export async function bootstrap(env: AppEnv): Promise<void> {
  await env.db.exec?.(SCHEMA);
  await ensureSeeded(env.db);
}

export async function startCall(env: AppEnv, channel: string) {
  await bootstrap(env);
  const callId = id();
  const started = nowIso();
  const hello = greeting();
  await env.db.prepare(
    `INSERT INTO calls (
      id, channel, status, intent, estimated_value_cents, flagged, started_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(callId, clip(channel, 20) || "web-chat", "open", "unknown", 0, 0, started).run();
  const spoken = await speakReply(env, hello, startState(), "The call just connected.");
  await addMessage(env.db, callId, "receptionist", spoken.reply);
  return {
    call: await getCallDetail(env, callId),
    reply: spoken.reply,
    source: spoken.source,
  };
}

export async function handleTurn(env: AppEnv, callId: string, utteranceRaw: unknown) {
  await bootstrap(env);
  const utterance = clip(utteranceRaw, 1000);
  if (utterance.length < 1) throw new Error("Say or type a message.");
  const call = await loadCall(env.db, callId);
  if (!call) throw new Error("Call not found.");
  if (call.status !== "open") throw new Error("This call is already closed.");

  await addMessage(env.db, callId, "caller", utterance);
  const offers = await openSlots(env.db);
  const booked = await bookedLabelForCall(env.db, callId);
  const state = stateFromCall(call, [], booked);
  const plan = planTurn(state, utterance, offers);

  let replyFallback = plan.reply;
  let bookedLabel = booked;
  if (plan.shouldBook) {
    const fresh = await loadCall(env.db, callId);
    const result = await bookSlot(env.db, plan.shouldBook.id, {
      ...call,
      caller_name: plan.state.caller_name,
      phone: plan.state.phone,
      address: plan.state.address,
      project_type: plan.state.project_type,
    });
    if (result.ok) {
      bookedLabel = result.label;
      plan.state.bookedLabel = result.label;
      plan.state.offered = [];
      replyFallback = `You're booked for ${result.label}. Jonah will meet you at the house. We'll see you then.`;
    } else {
      plan.state.offered = await openSlots(env.db);
      replyFallback = `${result.error} ${plan.state.offered.slice(0, 3).map((slot, index) => `${index + 1}) ${slot.label}`).join("; ")}`;
    }
    void fresh;
  }

  if (plan.spam) {
    await saveCallState(env.db, callId, plan.state, { status: "spam", flagged: 0 });
  } else if (plan.flag === "emergency") {
    await saveCallState(env.db, callId, plan.state, { status: "open", flagged: 1 });
    const updated = await loadCall(env.db, callId);
    if (updated) await openCallback(env.db, updated, "Emergency reported on the call.", "emergency");
  } else if (plan.flag === "angry") {
    await saveCallState(env.db, callId, plan.state, { flagged: 1 });
    const updated = await loadCall(env.db, callId);
    if (updated) await openCallback(env.db, updated, "Angry caller asked for the owner.", "angry");
  } else {
    await saveCallState(env.db, callId, plan.state);
  }

  const spoken = await speakReply(env, replyFallback, plan.state, utterance);
  await addMessage(env.db, callId, "receptionist", spoken.reply);

  let detail = await getCallDetail(env, callId);
  if (plan.endSuggested || plan.spam || bookedLabel) {
    detail = await endCall(env, callId);
  }

  return {
    reply: spoken.reply,
    source: spoken.source,
    booked: bookedLabel,
    call: detail,
  };
}

export async function endCall(env: AppEnv, callId: string) {
  await bootstrap(env);
  const call = await loadCall(env.db, callId);
  if (!call) throw new Error("Call not found.");
  if (call.status !== "open" && call.summary) return getCallDetail(env, callId);

  const messages = (await env.db.prepare("SELECT * FROM messages WHERE call_id = ? ORDER BY created_at ASC").bind(callId).all<MessageRow>()).results;
  const transcript = messages.map((message) => `${message.role === "receptionist" ? COMPANY.receptionist : "Caller"}: ${message.body}`).join("\n");
  const bookedLabel = await bookedLabelForCall(env.db, callId);
  const state = stateFromCall(call, [], bookedLabel);
  const scored = scoreLead(call.intent, state, Boolean(bookedLabel));
  const summary = await summarizeCall(env, call, transcript, bookedLabel, state);
  const value = bookedLabel ? estimateValueCents(call.project_type, call.budget) : 0;
  const status = call.intent === "vendor_spam" ? "spam" : call.intent === "emergency" ? "emergency" : "completed";
  const ended = nowIso();

  await env.db.prepare(
    `UPDATE calls SET status = ?, score = ?, summary = ?, next_action = ?, transcript = ?, llm_source = ?,
     estimated_value_cents = ?, ended_at = ? WHERE id = ?`,
  ).bind(status, scored.score, summary.summary, summary.nextAction, transcript, summary.source, value, ended, callId).run();

  await env.db.prepare(
    "INSERT INTO outbox (id, call_id, to_addr, subject, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(
    id(),
    callId,
    COMPANY.email,
    `${scored.score.toUpperCase()} · ${call.caller_name || "Unknown caller"}`,
    `${summary.summary}\nScore: ${scored.score} (${scored.rationale})\nNext: ${summary.nextAction}\n\n${transcript}`,
    ended,
  ).run();

  return getCallDetail(env, callId);
}

export async function getCallDetail(env: AppEnv, callId: string) {
  await bootstrap(env);
  const call = await loadCall(env.db, callId);
  if (!call) return null;
  const messages = (await env.db.prepare("SELECT * FROM messages WHERE call_id = ? ORDER BY created_at ASC").bind(callId).all<MessageRow>()).results;
  const booking = await env.db.prepare(
    `SELECT bookings.*, slots.label AS label, slots.starts_at AS starts_at
     FROM bookings JOIN slots ON slots.id = bookings.slot_id WHERE bookings.call_id = ?`,
  ).bind(callId).first<BookingRow>();
  return { call, messages, booking };
}

export async function listDashboard(env: AppEnv) {
  await bootstrap(env);
  const calls = (await env.db.prepare("SELECT * FROM calls ORDER BY started_at DESC").all<Record<string, unknown>>()).results.map(asCall);
  const bookings = (await env.db.prepare(
    `SELECT bookings.*, slots.label AS label, slots.starts_at AS starts_at
     FROM bookings JOIN slots ON slots.id = bookings.slot_id
     WHERE bookings.status = ? ORDER BY slots.starts_at ASC`,
  ).bind("confirmed").all<BookingRow>()).results;
  const slots = (await env.db.prepare("SELECT * FROM slots ORDER BY starts_at ASC").all<SlotRow>()).results;
  const callbacks = (await env.db.prepare("SELECT * FROM callbacks WHERE status = ? ORDER BY created_at DESC").bind("open").all<CallbackRow>()).results;
  const outbox = (await env.db.prepare("SELECT * FROM outbox ORDER BY created_at DESC LIMIT 40").all<Record<string, unknown>>()).results;
  const saved = missedRevenueCents(calls.filter((call) => call.estimated_value_cents > 0).map((call) => call.estimated_value_cents));
  return {
    company: COMPANY,
    metrics: {
      calls: calls.length,
      booked: bookings.length,
      callbacks: callbacks.length,
      spam: calls.filter((call) => call.status === "spam" || call.intent === "vendor_spam").length,
      missedRevenueCents: saved,
      hot: calls.filter((call) => call.score === "hot").length,
    },
    calls,
    bookings,
    slots,
    callbacks,
    outbox,
    llm: env.llm.name,
    sttModel: env.speech.sttModel,
    ttsModel: env.speech.ttsModel,
  };
}

export async function completeCallback(env: AppEnv, callbackId: string) {
  await bootstrap(env);
  await env.db.prepare("UPDATE callbacks SET status = ? WHERE id = ?").bind("done", callbackId).run();
  return { ok: true };
}

export async function resetDemo(env: AppEnv) {
  await env.db.exec?.(SCHEMA);
  await resetSeed(env.db);
}

export async function transcribeAndTurn(env: AppEnv, callId: string, audio: Uint8Array) {
  await bootstrap(env);
  await env.db.prepare("UPDATE calls SET channel = ? WHERE id = ? AND status = ?").bind("web-voice", callId, "open").run();
  const transcript = await env.speech.transcribe(audio);
  const turn = await handleTurn(env, callId, transcript.text);
  return { transcript, ...turn };
}
