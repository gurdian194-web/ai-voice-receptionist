import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { bookSlot } from "../src/app";
import { SCHEMA } from "../src/schema";
import { sqlDbFromRunner } from "../src/storage/sql-db";
import type { CallRecord } from "../src/domain/types";

function openMemoryDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA);
  return sqlDbFromRunner({
    all(query, params) {
      return db.prepare(query).all(...params) as Record<string, unknown>[];
    },
    run(query, params) {
      db.prepare(query).run(...params);
    },
    exec(query) {
      db.exec(query);
    },
  });
}

const call = {
  id: "call-1",
  caller_name: "Jordan Hale",
  phone: "(503) 555-0199",
  address: "214 SE Oak Street",
  project_type: "kitchen",
} as CallRecord;

describe("site visit booking", () => {
  it("books an open slot and refuses a second booking of the same time", async () => {
    const sql = openMemoryDb();
    await sql.prepare("INSERT INTO slots (id, starts_at, label, status) VALUES (?, ?, ?, ?)").bind("slot-1", "2027-01-04T09:00:00-08:00", "Mon, Jan 4 at 9:00 AM", "open").run();
    await sql.prepare(
      `INSERT INTO calls (id, channel, status, estimated_value_cents, flagged, started_at) VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind("call-1", "web-chat", "open", 0, 0, "2026-12-31T00:00:00.000Z").run();

    const first = await bookSlot(sql, "slot-1", call);
    expect(first).toEqual({ ok: true, label: "Mon, Jan 4 at 9:00 AM" });

    const second = await bookSlot(sql, "slot-1", { ...call, id: "call-2", caller_name: "Other" });
    expect(second.ok).toBe(false);

    const bookings = await sql.prepare("SELECT COUNT(*) AS count FROM bookings").first<{ count: number }>();
    expect(bookings?.count).toBe(1);
  });
});
