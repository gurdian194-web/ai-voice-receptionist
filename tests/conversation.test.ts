import { describe, expect, it } from "vitest";
import { greeting, planTurn, startState } from "../src/domain/conversation";

const slots = [
  { id: "s1", starts_at: "2027-01-04T09:00:00-08:00", label: "Mon, Jan 4 at 9:00 AM" },
  { id: "s2", starts_at: "2027-01-04T11:00:00-08:00", label: "Mon, Jan 4 at 11:00 AM" },
  { id: "s3", starts_at: "2027-01-04T14:00:00-08:00", label: "Mon, Jan 4 at 2:00 PM" },
];

describe("receptionist conversation", () => {
  it("greets and asks what the caller needs", () => {
    expect(greeting()).toMatch(/Ridge & Pine/);
  });

  it("filters spam without collecting a lead", () => {
    const turn = planTurn(startState(), "We sell SEO and Google ranking packages", slots);
    expect(turn.spam).toBe(true);
    expect(turn.endSuggested).toBe(true);
  });

  it("flags an emergency for owner callback", () => {
    const turn = planTurn(startState(), "Emergency, water is pouring through the ceiling", slots);
    expect(turn.flag).toBe("emergency");
    expect(turn.reply).toMatch(/Jonah/);
  });

  it("qualifies a kitchen lead and books the first open slot", () => {
    let state = startState();
    const lines = [
      "I want a kitchen remodel",
      "My name is Jordan Hale",
      "Phone is 503-555-0199",
      "214 SE Oak Street, zip 97214",
      "We hope to start next month",
      "Budget is 25 to 35 thousand",
    ];
    let last = planTurn(state, lines[0]!, slots);
    state = last.state;
    for (const line of lines.slice(1)) {
      last = planTurn(state, line, slots);
      state = last.state;
    }
    expect(last.reply).toMatch(/opening/i);
    const booked = planTurn(state, "The first one works", slots);
    expect(booked.shouldBook?.id).toBe("s1");
  });
});
