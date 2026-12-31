import type { CollectedFields } from "./types";

const PROJECTS: Array<{ type: string; keys: string[] }> = [
  { type: "kitchen", keys: ["kitchen"] },
  { type: "bathroom", keys: ["bathroom", "bath remodel", "primary bath", "hall bath"] },
  { type: "addition", keys: ["addition", "adu", "add a room"] },
  { type: "deck", keys: ["deck"] },
  { type: "siding", keys: ["siding"] },
  { type: "windows", keys: ["window"] },
  { type: "flooring", keys: ["flooring", "hardwood", "lvp"] },
  { type: "roof", keys: ["roof"] },
];

export function emptyFields(): CollectedFields {
  return {
    caller_name: null,
    phone: null,
    address: null,
    zip: null,
    project_type: null,
    timeline: null,
    budget: null,
  };
}

export function extractPhone(text: string): string | null {
  const match = text.match(/(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/);
  if (!match) return null;
  const digits = match[0].replace(/\D/g, "");
  const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (local.length !== 10) return null;
  return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
}

export function extractZip(text: string): string | null {
  const match = text.match(/\b(97\d{3}|986\d{2})\b/);
  return match?.[1] ?? null;
}

export function extractName(text: string): string | null {
  const patterns = [
    /\b(?:my name is|this is|i am|i'm|it's|it is)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i,
    /\b(?:name(?:'s| is))\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    const raw = match?.[1]?.trim();
    if (raw && !/^(calling|looking|hoping|interested|a|the)$/i.test(raw.split(" ")[0] ?? "")) {
      return raw.replace(/\b\w/g, (char) => char.toUpperCase());
    }
  }
  return null;
}

export function extractAddress(text: string): string | null {
  const match = text.match(/\b(\d{2,6}\s+[A-Za-z0-9.'\s]{3,40}(?:street|st|avenue|ave|road|rd|drive|dr|lane|ln|way|blvd|court|ct)\.?)\b/i);
  return match?.[1]?.replace(/\s+/g, " ").trim() ?? null;
}

export function extractProject(text: string): string | null {
  const lower = text.toLowerCase();
  for (const project of PROJECTS) {
    if (project.keys.some((key) => lower.includes(key))) return project.type;
  }
  return null;
}

export function extractTimeline(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\b(asap|as soon as possible|right away|this week|urgent)\b/.test(lower)) return "ASAP";
  if (/\b(next week)\b/.test(lower)) return "next week";
  if (/\b(next month|in a month)\b/.test(lower)) return "next month";
  if (/\b(this spring|spring)\b/.test(lower)) return "this spring";
  if (/\b(this summer|summer)\b/.test(lower)) return "this summer";
  if (/\b(this fall|autumn)\b/.test(lower)) return "this fall";
  if (/\b(this winter|winter)\b/.test(lower)) return "this winter";
  if (/\b(few months|2-3 months|two months|three months)\b/.test(lower)) return "in a few months";
  return null;
}

export function extractBudget(text: string): string | null {
  const focused = text.replace(/(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g, " ");
  const range = focused.match(/(?:budget(?:\s+is)?|around|about)?\s*\$?\s?(\d{1,3}(?:,\d{3})+|\d{4,6}|\d{1,3})\s?(?:k|thousand)?\s*(?:-|to)\s*\$?\s?(\d{1,3}(?:,\d{3})+|\d{4,6}|\d{1,3})\s?(k|thousand)?/i);
  if (range && (/budget|thousand|\bk\b|\$/i.test(focused) || Number(range[1]) >= 10)) {
    const thousands = Boolean(range[3]) || /k|thousand/i.test(range[0]);
    const left = normalizeMoney(range[1]!, thousands);
    const right = normalizeMoney(range[2]!, thousands);
    if (left && right && left >= 1000 && right >= 1000) {
      return `$${left.toLocaleString("en-US")}–$${right.toLocaleString("en-US")}`;
    }
  }
  const single = focused.match(/\$\s?(\d{1,3}(?:,\d{3})+|\d{4,6}|\d{1,3})\s?(k|thousand)?/i)
    || focused.match(/\b(\d{1,3})\s?(k|thousand)\b/i)
    || focused.match(/\b(?:budget(?: is| of)?|around|about)\s+\$?\s?(\d{1,3}(?:,\d{3})+|\d{4,6}|\d{1,3})\s?(k|thousand)?/i);
  if (!single) return null;
  const amount = normalizeMoney(single[1]!, Boolean(single[2]));
  return amount && amount >= 1000 ? `around $${amount.toLocaleString("en-US")}` : null;
}

function normalizeMoney(raw: string, thousands: boolean): number | null {
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  if (thousands && value < 1000) return value * 1000;
  if (!thousands && value < 1000 && value >= 10) return value * 1000;
  return value;
}

export function mergeFields(current: CollectedFields, text: string): CollectedFields {
  return {
    caller_name: current.caller_name ?? extractName(text),
    phone: current.phone ?? extractPhone(text),
    address: current.address ?? extractAddress(text),
    zip: current.zip ?? extractZip(text),
    project_type: current.project_type ?? extractProject(text),
    timeline: current.timeline ?? extractTimeline(text),
    budget: current.budget ?? extractBudget(text),
  };
}

export function missingQualifyFields(fields: CollectedFields): string[] {
  const missing: string[] = [];
  if (!fields.caller_name) missing.push("name");
  if (!fields.phone) missing.push("phone");
  if (!fields.address && !fields.zip) missing.push("address");
  if (!fields.project_type) missing.push("project");
  if (!fields.timeline) missing.push("timeline");
  if (!fields.budget) missing.push("budget");
  return missing;
}
