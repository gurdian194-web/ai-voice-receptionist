import type { CallIntent } from "./types";

const SPAM = [
  "google ranking",
  "seo",
  "search engine",
  "this is not a sales call",
  "solar leads",
  "warranty department",
  "press 1",
  "final notice",
  "business listing",
  "facebook ads",
  "lead generation",
  "merchant cash",
];

const EMERGENCY = [
  "emergency",
  "flood",
  "flooding",
  "burst pipe",
  "pipe burst",
  "sewage",
  "gas smell",
  "smell gas",
  "no heat",
  "ceiling is sagging",
  "ceiling sagging",
  "water pouring",
  "active leak",
  "leaking through",
];

const ANGRY = [
  "ridiculous",
  "unacceptable",
  "nobody called",
  "no one called",
  "still waiting",
  "furious",
  "lawsuit",
  "attorney",
  "this is the third time",
  "i'm done",
  "im done",
];

const EXISTING = [
  "existing job",
  "current job",
  "your crew",
  "punch list",
  "when are you coming back",
  "you started",
  "job site",
  "my remodel with you",
];

const ESTIMATE = ["estimate", "quote", "how much", "ballpark", "bid"];

const NEW_PROJECT = [
  "kitchen",
  "bathroom",
  "bath remodel",
  "addition",
  "deck",
  "siding",
  "window",
  "flooring",
  "remodel",
  "renovat",
  "new project",
];

function includesAny(text: string, needles: string[]): boolean {
  return needles.some((needle) => text.includes(needle));
}

export function classifyIntent(text: string): CallIntent {
  const lower = text.toLowerCase();
  if (includesAny(lower, SPAM)) return "vendor_spam";
  if (includesAny(lower, EMERGENCY)) return "emergency";
  if (includesAny(lower, EXISTING) || includesAny(lower, ANGRY)) return "existing_job";
  if (includesAny(lower, ESTIMATE)) return "estimate";
  if (includesAny(lower, NEW_PROJECT)) return "new_project";
  if (/\b(hours|license|warranty|service area|do you serve)\b/.test(lower)) return "faq";
  return "unknown";
}

export function isAngry(text: string): boolean {
  return includesAny(text.toLowerCase(), ANGRY);
}

export function isEmergency(text: string): boolean {
  return classifyIntent(text) === "emergency" || includesAny(text.toLowerCase(), EMERGENCY);
}
