import { describe, expect, it } from "vitest";
import { buildUpcomingSlots, matchSlotChoice } from "../src/domain/slots";

describe("availability calendar", () => {
  it("builds weekday openings and skips Sundays", () => {
    const slots = buildUpcomingSlots(new Date("2026-12-31T18:00:00.000Z"), 8);
    expect(slots.length).toBeGreaterThan(8);
    expect(slots.every((slot) => !slot.label.startsWith("Sun"))).toBe(true);
  });

  it("matches a spoken slot choice", () => {
    const offers = [
      { id: "s1", starts_at: "a", label: "Mon, Jan 4 at 9:00 AM" },
      { id: "s2", starts_at: "b", label: "Mon, Jan 4 at 11:00 AM" },
    ];
    expect(matchSlotChoice("the first one", offers)?.id).toBe("s1");
    expect(matchSlotChoice("11:00 AM works", offers)?.id).toBe("s2");
  });
});
