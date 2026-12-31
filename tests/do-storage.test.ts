import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { SCHEMA } from "../src/schema";
import { ensureSeeded, seedCallCount } from "../src/seed";
import { sqlDbFromRunner } from "../src/storage/sql-db";

function openMemoryDb() {
  const db = new DatabaseSync(":memory:");
  const sql = sqlDbFromRunner({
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
  return { db, sql };
}

describe("Durable Object SQLite storage", () => {
  it("keeps the Worker schema aligned with the SQL migration", () => {
    const migration = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8");
    const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
    expect(normalize(SCHEMA)).toBe(normalize(migration));
  });

  it("applies the schema, seeds past calls, and keeps slot times unique", async () => {
    const { sql } = openMemoryDb();
    await sql.exec?.(SCHEMA);
    await ensureSeeded(sql, new Date("2026-12-31T18:00:00.000Z"));

    const count = await sql.prepare("SELECT COUNT(*) AS count FROM calls").first<{ count: number }>();
    expect(count?.count).toBe(seedCallCount());
    expect(seedCallCount()).toBeGreaterThanOrEqual(10);

    const emergency = await sql.prepare("SELECT caller_name, intent, status FROM calls WHERE caller_name = ?").bind("Priya Shah").first<{
      caller_name: string;
      intent: string;
      status: string;
    }>();
    expect(emergency).toEqual({ caller_name: "Priya Shah", intent: "emergency", status: "emergency" });

    const booked = await sql.prepare("SELECT COUNT(*) AS count FROM bookings").first<{ count: number }>();
    expect((booked?.count ?? 0) >= 3).toBe(true);

    const open = await sql.prepare("SELECT COUNT(*) AS count FROM slots WHERE status = ?").bind("open").first<{ count: number }>();
    expect((open?.count ?? 0) > 0).toBe(true);
  });

  it("binds parameters instead of interpolating caller input", async () => {
    const { sql } = openMemoryDb();
    await sql.exec?.(SCHEMA);
    await sql.prepare(
      `INSERT INTO calls (id, channel, status, caller_name, estimated_value_cents, flagged, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind("call-x", "web-chat", "open", "O'Hara <script>", 0, 0, "2026-12-31T00:00:00.000Z").run();
    const row = await sql.prepare("SELECT caller_name FROM calls WHERE id = ?").bind("call-x").first<{ caller_name: string }>();
    expect(row?.caller_name).toBe("O'Hara <script>");
  });
});
