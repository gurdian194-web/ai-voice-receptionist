import { PROJECT_VALUES, type CallIntent, type CollectedFields, type LeadScore } from "./types";

export function scoreLead(intent: CallIntent | null, fields: CollectedFields, booked: boolean): { score: LeadScore; rationale: string } {
  if (intent === "vendor_spam") return { score: "cold", rationale: "Vendor or spam call, not a homeowner lead." };
  if (intent === "emergency") return { score: "hot", rationale: "Emergency caller needs an owner callback now." };
  if (booked) return { score: "hot", rationale: "Caller booked a site visit." };

  let points = 0;
  if (fields.caller_name) points += 1;
  if (fields.phone) points += 2;
  if (fields.address || fields.zip) points += 2;
  if (fields.project_type) points += 2;
  if (fields.timeline) points += 1;
  if (fields.budget) points += 1;
  if (intent === "new_project" || intent === "estimate") points += 1;
  if (fields.timeline === "ASAP" || fields.timeline === "next week") points += 1;

  if (points >= 7) return { score: "hot", rationale: "Qualified homeowner with contact details and a defined project." };
  if (points >= 4) return { score: "warm", rationale: "Some project details collected; follow up to finish qualifying." };
  return { score: "cold", rationale: "Too little information to treat this as a sales-ready lead." };
}

export function estimateValueCents(projectType: string | null, budget: string | null): number {
  if (budget) {
    const numbers = [...budget.matchAll(/\$?([\d,]+)/g)].map((match) => Number(match[1]!.replace(/,/g, "")));
    const usable = numbers.filter((value) => value >= 1000);
    if (usable.length) {
      const avg = usable.reduce((sum, value) => sum + value, 0) / usable.length;
      return Math.round(avg * 100);
    }
  }
  const key = projectType && PROJECT_VALUES[projectType] ? projectType : "general";
  return (PROJECT_VALUES[key] ?? 11000) * 100;
}

export function missedRevenueCents(bookedValues: number[]): number {
  return bookedValues.reduce((sum, value) => sum + value, 0);
}
