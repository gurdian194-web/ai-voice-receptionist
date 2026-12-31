import { describe, expect, it } from "vitest";
import { estimateValueCents, missedRevenueCents, scoreLead } from "../src/domain/scoring";

describe("lead scoring and missed revenue", () => {
  it("scores a booked visit as hot", () => {
    const result = scoreLead("new_project", {
      caller_name: "Jordan Hale",
      phone: "(503) 555-0199",
      address: "214 SE Oak Street",
      zip: "97214",
      project_type: "kitchen",
      timeline: "next month",
      budget: "$25,000–$35,000",
    }, true);
    expect(result.score).toBe("hot");
  });

  it("scores spam as cold and estimates kitchen value from the budget", () => {
    expect(scoreLead("vendor_spam", {
      caller_name: null, phone: null, address: null, zip: null, project_type: null, timeline: null, budget: null,
    }, false).score).toBe("cold");
    expect(estimateValueCents("kitchen", "$25,000–$35,000")).toBe(3_000_000);
    expect(missedRevenueCents([2800000, 1400000])).toBe(4200000);
  });
});
