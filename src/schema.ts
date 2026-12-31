export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS slots (
  id TEXT PRIMARY KEY,
  starts_at TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  status TEXT NOT NULL,
  intent TEXT,
  caller_name TEXT,
  phone TEXT,
  address TEXT,
  zip TEXT,
  project_type TEXT,
  timeline TEXT,
  budget TEXT,
  score TEXT,
  summary TEXT,
  next_action TEXT,
  transcript TEXT,
  llm_source TEXT,
  estimated_value_cents INTEGER NOT NULL DEFAULT 0,
  flagged INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  call_id TEXT NOT NULL,
  role TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  call_id TEXT,
  slot_id TEXT NOT NULL UNIQUE,
  caller_name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  project_type TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS callbacks (
  id TEXT PRIMARY KEY,
  call_id TEXT NOT NULL,
  caller_name TEXT,
  phone TEXT,
  reason TEXT NOT NULL,
  urgency TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox (
  id TEXT PRIMARY KEY,
  call_id TEXT,
  to_addr TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_calls_started ON calls(started_at);
CREATE INDEX IF NOT EXISTS idx_calls_status ON calls(status);
CREATE INDEX IF NOT EXISTS idx_messages_call ON messages(call_id, created_at);
CREATE INDEX IF NOT EXISTS idx_slots_status ON slots(status, starts_at);
CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings(slot_id);
CREATE INDEX IF NOT EXISTS idx_callbacks_status ON callbacks(status, created_at);
CREATE INDEX IF NOT EXISTS idx_outbox_created ON outbox(created_at);
`;
