import { id, nowIso, type SqlDb } from "./db";
import { COMPANY } from "./domain/knowledge";
import { estimateValueCents } from "./domain/scoring";
import { buildUpcomingSlots, todayPortland } from "./domain/slots";

interface SeedCall {
  channel: string;
  status: "completed" | "spam" | "emergency";
  intent: string;
  name: string | null;
  phone: string | null;
  address: string | null;
  zip: string | null;
  project: string | null;
  timeline: string | null;
  budget: string | null;
  score: "hot" | "warm" | "cold";
  summary: string;
  nextAction: string;
  transcript: string;
  hoursAgo: number;
  booked?: boolean;
  callback?: { reason: string; urgency: string };
}

const SEED_CALLS: SeedCall[] = [
  {
    channel: "seed",
    status: "completed",
    intent: "new_project",
    name: "Marisol Vega",
    phone: "(503) 555-0142",
    address: "418 SE Pine Street",
    zip: "97214",
    project: "kitchen",
    timeline: "this spring",
    budget: "$25,000–$35,000",
    score: "hot",
    summary: "Marisol Vega booked a kitchen site visit. Budget $25,000–$35,000, start this spring.",
    nextAction: "Confirm the visit and prepare a kitchen estimate.",
    transcript: "Caller: I want to remodel my kitchen.\nAvery: I can book a free site visit.",
    hoursAgo: 30,
    booked: true,
  },
  {
    channel: "seed",
    status: "completed",
    intent: "estimate",
    name: "Owen Blake",
    phone: "(503) 555-0190",
    address: "92 Lakeview Drive",
    zip: "97034",
    project: "deck",
    timeline: "next month",
    budget: "around $14,000",
    score: "hot",
    summary: "Owen Blake asked for a deck estimate in Lake Oswego and booked a visit.",
    nextAction: "Bring a deck estimate to the site visit.",
    transcript: "Caller: Can I get an estimate on a cedar deck?\nAvery: Yes, site visits are free.",
    hoursAgo: 26,
    booked: true,
  },
  {
    channel: "seed",
    status: "emergency",
    intent: "emergency",
    name: "Priya Shah",
    phone: "(503) 555-0118",
    address: "2104 SE Division Street",
    zip: "97202",
    project: "bathroom",
    timeline: "ASAP",
    budget: null,
    score: "hot",
    summary: "Priya Shah reported an active leak under the hall bath. Flagged for owner callback.",
    nextAction: "Call Priya Shah immediately.",
    transcript: "Caller: Water is pouring through the bathroom ceiling.\nAvery: I'm flagging Jonah to call you right away.",
    hoursAgo: 5,
    callback: { reason: "Active leak under the hall bath.", urgency: "emergency" },
  },
  {
    channel: "seed",
    status: "completed",
    intent: "existing_job",
    name: "Chris Nguyen",
    phone: "(971) 555-0166",
    address: "77 NW 21st Avenue",
    zip: "97209",
    project: "siding",
    timeline: null,
    budget: null,
    score: "warm",
    summary: "Chris Nguyen asked when the siding crew is coming back. Punch list still open.",
    nextAction: "Call Chris Nguyen with the crew return date.",
    transcript: "Caller: When is your crew coming back to finish the siding?\nAvery: I'll have Jonah call you with the date.",
    hoursAgo: 20,
    callback: { reason: "Existing siding job, crew return date.", urgency: "followup" },
  },
  {
    channel: "seed",
    status: "completed",
    intent: "existing_job",
    name: "Elena Ruiz",
    phone: "(503) 555-0177",
    address: "15 Alder Street",
    zip: "97212",
    project: "bathroom",
    timeline: null,
    budget: null,
    score: "warm",
    summary: "Elena Ruiz was upset that nobody called back about the tile delay.",
    nextAction: "Owner callback for Elena Ruiz.",
    transcript: "Caller: This is ridiculous. Nobody called me back.\nAvery: I'm putting you on Jonah's callback list now.",
    hoursAgo: 8,
    callback: { reason: "Angry caller about a tile delay.", urgency: "angry" },
  },
  {
    channel: "seed",
    status: "spam",
    intent: "vendor_spam",
    name: null,
    phone: "(800) 555-0100",
    address: null,
    zip: null,
    project: null,
    timeline: null,
    budget: null,
    score: "cold",
    summary: "Vendor pitch for Google ranking. Filtered as spam.",
    nextAction: "No owner action.",
    transcript: "Caller: We can get you on the first page of Google ranking.\nAvery: We don't take vendor pitches on this line.",
    hoursAgo: 12,
  },
  {
    channel: "seed",
    status: "completed",
    intent: "faq",
    name: "Hannah Brooks",
    phone: "(503) 555-0133",
    address: null,
    zip: "97205",
    project: null,
    timeline: null,
    budget: null,
    score: "cold",
    summary: "Hannah Brooks asked about hours and the service area, then hung up before qualifying.",
    nextAction: "No callback number needed; she only asked about hours.",
    transcript: "Caller: What are your hours?\nAvery: Monday through Friday 7:30 to 5:30.",
    hoursAgo: 40,
  },
  {
    channel: "seed",
    status: "completed",
    intent: "new_project",
    name: "Luis Ortega",
    phone: "(503) 555-0184",
    address: "6402 SE Foster Road",
    zip: "97206",
    project: "addition",
    timeline: "this summer",
    budget: "around $60,000",
    score: "hot",
    summary: "Luis Ortega wants a rear addition this summer, budget around $60,000. Visit booked.",
    nextAction: "Confirm the addition visit.",
    transcript: "Caller: We're thinking about a rear addition this summer.\nAvery: I can book a free site visit.",
    hoursAgo: 50,
    booked: true,
  },
  {
    channel: "seed",
    status: "completed",
    intent: "estimate",
    name: "Amelia Grant",
    phone: "(360) 555-0121",
    address: "300 Main Street",
    zip: "98660",
    project: "windows",
    timeline: "in a few months",
    budget: "around $12,000",
    score: "warm",
    summary: "Amelia Grant in Vancouver asked about window replacement. Details collected, no visit booked yet.",
    nextAction: "Follow up with Amelia Grant to book a visit.",
    transcript: "Caller: How much to replace eight windows?\nAvery: We don't quote a firm price on the phone.",
    hoursAgo: 18,
  },
  {
    channel: "seed",
    status: "completed",
    intent: "new_project",
    name: "David Kim",
    phone: "(503) 555-0155",
    address: "88 Cedar Lane",
    zip: "97005",
    project: "bathroom",
    timeline: "next week",
    budget: "$15,000–$20,000",
    score: "hot",
    summary: "David Kim wants a hall bath refresh next week and booked a site visit.",
    nextAction: "Confirm David Kim's visit.",
    transcript: "Caller: I need the hall bath done next week if possible.\nAvery: I have an opening.",
    hoursAgo: 3,
    booked: true,
  },
];

async function insertSetting(db: SqlDb, key: string, value: string): Promise<void> {
  await db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").bind(key, value).run();
}

export async function ensureSlots(db: SqlDb, now = new Date()): Promise<void> {
  const drafts = buildUpcomingSlots(now);
  for (const slot of drafts) {
    const existing = await db.prepare("SELECT id FROM slots WHERE starts_at = ?").bind(slot.starts_at).first<{ id: string }>();
    if (existing) continue;
    await db.prepare("INSERT INTO slots (id, starts_at, label, status) VALUES (?, ?, ?, ?)").bind(id(), slot.starts_at, slot.label, "open").run();
  }
}

export async function ensureSeeded(db: SqlDb, now = new Date()): Promise<void> {
  const existing = await db.prepare("SELECT COUNT(*) AS count FROM calls").first<{ count: number }>();
  await ensureSlots(db, now);
  if ((existing?.count ?? 0) > 0) return;
  await seedDemo(db, now);
}

export async function resetDemo(db: SqlDb, now = new Date()): Promise<void> {
  await db.prepare("DELETE FROM outbox").run();
  await db.prepare("DELETE FROM callbacks").run();
  await db.prepare("DELETE FROM bookings").run();
  await db.prepare("DELETE FROM messages").run();
  await db.prepare("DELETE FROM calls").run();
  await db.prepare("DELETE FROM slots").run();
  await db.prepare("DELETE FROM settings").run();
  await seedDemo(db, now);
}

export async function seedDemo(db: SqlDb, now = new Date()): Promise<void> {
  await insertSetting(db, "company", COMPANY.name);
  await insertSetting(db, "owner", COMPANY.owner);
  await insertSetting(db, "seeded_on", todayPortland(now));
  await ensureSlots(db, now);

  const openSlots = (await db.prepare("SELECT id, starts_at, label FROM slots WHERE status = ? ORDER BY starts_at ASC").bind("open").all<{
    id: string;
    starts_at: string;
    label: string;
  }>()).results;

  let bookedIndex = 0;
  for (const row of SEED_CALLS) {
    const callId = id();
    const started = new Date(now.getTime() - row.hoursAgo * 60 * 60 * 1000).toISOString();
    const ended = new Date(now.getTime() - row.hoursAgo * 60 * 60 * 1000 + 6 * 60 * 1000).toISOString();
    const value = row.booked ? estimateValueCents(row.project, row.budget) : 0;
    await db.prepare(
      `INSERT INTO calls (
        id, channel, status, intent, caller_name, phone, address, zip, project_type, timeline, budget,
        score, summary, next_action, transcript, llm_source, estimated_value_cents, flagged, started_at, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      callId,
      row.channel,
      row.status,
      row.intent,
      row.name,
      row.phone,
      row.address,
      row.zip,
      row.project,
      row.timeline,
      row.budget,
      row.score,
      row.summary,
      row.nextAction,
      row.transcript,
      "seed",
      value,
      row.callback ? 1 : 0,
      started,
      ended,
    ).run();

    for (const line of row.transcript.split("\n")) {
      const role = line.toLowerCase().startsWith("avery:") ? "receptionist" : "caller";
      const body = line.replace(/^(Caller|Avery):\s*/i, "");
      await db.prepare("INSERT INTO messages (id, call_id, role, body, created_at) VALUES (?, ?, ?, ?, ?)").bind(id(), callId, role, body, started).run();
    }

    if (row.booked) {
      const slot = openSlots[bookedIndex];
      bookedIndex += 1;
      if (slot) {
        await db.prepare("UPDATE slots SET status = ? WHERE id = ?").bind("booked", slot.id).run();
        await db.prepare(
          "INSERT INTO bookings (id, call_id, slot_id, caller_name, phone, address, project_type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(id(), callId, slot.id, row.name ?? "Caller", row.phone, row.address, row.project, "confirmed", started).run();
      }
    }

    if (row.callback) {
      await db.prepare(
        "INSERT INTO callbacks (id, call_id, caller_name, phone, reason, urgency, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(id(), callId, row.name, row.phone, row.callback.reason, row.callback.urgency, "open", started).run();
    }

    await db.prepare(
      "INSERT INTO outbox (id, call_id, to_addr, subject, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(
      id(),
      callId,
      COMPANY.email,
      `${row.score.toUpperCase()} · ${row.name ?? "Unknown caller"}`,
      `${row.summary}\nNext: ${row.nextAction}`,
      ended,
    ).run();
  }
}

export function seedCallCount(): number {
  return SEED_CALLS.length;
}
