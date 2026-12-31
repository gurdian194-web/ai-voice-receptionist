export type CallIntent =
  | "new_project"
  | "estimate"
  | "existing_job"
  | "emergency"
  | "vendor_spam"
  | "faq"
  | "unknown";

export type LeadScore = "hot" | "warm" | "cold";

export type CallStatus = "open" | "completed" | "spam" | "emergency";

export type Channel = "web-voice" | "web-chat" | "seed" | "twilio" | "elevenlabs";

export interface CollectedFields {
  caller_name: string | null;
  phone: string | null;
  address: string | null;
  zip: string | null;
  project_type: string | null;
  timeline: string | null;
  budget: string | null;
}

export interface SlotOffer {
  id: string;
  starts_at: string;
  label: string;
}

export interface CallRecord extends CollectedFields {
  id: string;
  channel: string;
  status: CallStatus;
  intent: CallIntent | null;
  score: LeadScore | null;
  summary: string | null;
  next_action: string | null;
  transcript: string | null;
  llm_source: string | null;
  estimated_value_cents: number;
  flagged: number;
  started_at: string;
  ended_at: string | null;
}

export const PROJECT_VALUES: Record<string, number> = {
  kitchen: 28000,
  bathroom: 16500,
  addition: 62000,
  deck: 14000,
  siding: 19000,
  windows: 12000,
  flooring: 9000,
  roof: 18000,
  general: 11000,
};
