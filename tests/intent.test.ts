import { describe, expect, it } from "vitest";
import { classifyIntent, isAngry, isEmergency } from "../src/domain/intent";

describe("call intent", () => {
  it("filters vendor and spam pitches", () => {
    expect(classifyIntent("We can improve your Google ranking this month")).toBe("vendor_spam");
    expect(classifyIntent("This is the warranty department, press 1")).toBe("vendor_spam");
  });

  it("flags emergencies and angry callers", () => {
    expect(classifyIntent("Water is pouring through the ceiling, this is an emergency")).toBe("emergency");
    expect(isEmergency("There is a gas smell in the kitchen")).toBe(true);
    expect(isAngry("This is ridiculous, nobody called me back")).toBe(true);
  });

  it("separates estimates, new projects, and existing jobs", () => {
    expect(classifyIntent("Can I get an estimate on a cedar deck?")).toBe("estimate");
    expect(classifyIntent("I want to remodel my kitchen")).toBe("new_project");
    expect(classifyIntent("When is your crew coming back to finish the punch list?")).toBe("existing_job");
  });
});
