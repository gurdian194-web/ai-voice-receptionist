import { describe, expect, it } from "vitest";
import { extractBudget, extractName, extractPhone, extractProject, extractTimeline, extractZip, mergeFields, missingQualifyFields, emptyFields } from "../src/domain/extract";

describe("field extraction", () => {
  it("reads name, phone, zip, project, timeline, and budget from a caller line", () => {
    const line = "Hi, my name is Jordan Hale. I want a kitchen remodel at 214 SE Oak Street, zip 97214. Phone 503-555-0199. Start next month, budget 25 to 35 thousand.";
    const fields = mergeFields(emptyFields(), line);
    expect(extractName(line)).toBe("Jordan Hale");
    expect(extractPhone(line)).toBe("(503) 555-0199");
    expect(extractZip(line)).toBe("97214");
    expect(extractProject(line)).toBe("kitchen");
    expect(extractTimeline(line)).toBe("next month");
    expect(extractBudget(line)).toBe("$25,000–$35,000");
    expect(missingQualifyFields(fields)).toEqual([]);
  });

  it("keeps earlier fields when a later turn only adds a phone number", () => {
    const first = mergeFields(emptyFields(), "This is Marisol Vega, I need a bathroom remodel.");
    const second = mergeFields(first, "You can reach me at (503) 555-0142.");
    expect(second.caller_name).toBe("Marisol Vega");
    expect(second.project_type).toBe("bathroom");
    expect(second.phone).toBe("(503) 555-0142");
  });
});
