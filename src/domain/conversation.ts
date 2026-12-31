import { answerFaq, COMPANY } from "./knowledge";
import { classifyIntent, isAngry, isEmergency } from "./intent";
import { mergeFields, missingQualifyFields } from "./extract";
import { matchSlotChoice } from "./slots";
import type { CallIntent, CollectedFields, SlotOffer } from "./types";

export interface ConversationState extends CollectedFields {
  intent: CallIntent;
  angry: boolean;
  offered: SlotOffer[];
  bookedLabel: string | null;
  closed: boolean;
}

export interface TurnPlan {
  state: ConversationState;
  reply: string;
  shouldBook: SlotOffer | null;
  flag: "emergency" | "angry" | null;
  spam: boolean;
  endSuggested: boolean;
}

export function greeting(): string {
  return `Thanks for calling ${COMPANY.name}, this is ${COMPANY.receptionist}. Are you calling about a new project, an estimate, an existing job, or something urgent?`;
}

export function startState(): ConversationState {
  return {
    intent: "unknown",
    angry: false,
    caller_name: null,
    phone: null,
    address: null,
    zip: null,
    project_type: null,
    timeline: null,
    budget: null,
    offered: [],
    bookedLabel: null,
    closed: false,
  };
}

function askNext(state: ConversationState): string {
  const missing = missingQualifyFields(state);
  if (missing.includes("name")) return "Happy to help. What's your name?";
  if (missing.includes("phone")) return `Thanks${state.caller_name ? `, ${state.caller_name}` : ""}. What's the best phone number to reach you?`;
  if (missing.includes("address")) return "What's the job address or ZIP code?";
  if (missing.includes("project")) return "What kind of project is it — kitchen, bath, addition, deck, or something else?";
  if (missing.includes("timeline")) return "When are you hoping to start?";
  if (missing.includes("budget")) return "Do you have a budget range in mind? A ballpark is fine.";
  return "I can book a free site visit. I'll read you the next open times.";
}

export function planTurn(state: ConversationState, utterance: string, openSlots: SlotOffer[]): TurnPlan {
  const text = utterance.trim();
  const next: ConversationState = {
    ...state,
    ...mergeFields(state, text),
    angry: state.angry || isAngry(text),
    offered: missingQualifyFields(mergeFields(state, text)).length === 0 ? openSlots.slice(0, 3) : state.offered,
  };

  const detected = classifyIntent(text);
  if (next.intent === "unknown" || detected === "emergency" || detected === "vendor_spam") {
    next.intent = detected === "unknown" ? next.intent : detected;
  } else if (detected !== "unknown" && detected !== "faq") {
    next.intent = detected;
  }

  if (detected === "vendor_spam" || next.intent === "vendor_spam") {
    next.closed = true;
    next.intent = "vendor_spam";
    return {
      state: next,
      reply: "Thanks for calling. We don't take vendor or sales pitches on this line. I'll make a note and let you go.",
      shouldBook: null,
      flag: null,
      spam: true,
      endSuggested: true,
    };
  }

  if (isEmergency(text) || next.intent === "emergency") {
    next.intent = "emergency";
    const nameBit = next.caller_name ? ` ${next.caller_name}` : "";
    return {
      state: next,
      reply: `I'm sorry you're dealing with that${nameBit}. I'm flagging this for ${COMPANY.owner} to call you right away. If anyone is in danger, hang up and call 911. What's the best number and address?`,
      shouldBook: null,
      flag: "emergency",
      spam: false,
      endSuggested: false,
    };
  }

  if (next.angry) {
    return {
      state: next,
      reply: `I hear you, and I'm sorry this has been frustrating. I'm putting you on ${COMPANY.owner}'s callback list now. Can I confirm your name and the best number?`,
      shouldBook: null,
      flag: "angry",
      spam: false,
      endSuggested: false,
    };
  }

  const faq = answerFaq(text);
  if (faq && missingQualifyFields(next).length === 6 && next.intent !== "new_project" && next.intent !== "estimate") {
    next.intent = next.intent === "unknown" ? "faq" : next.intent;
    return {
      state: next,
      reply: `${faq} Are you calling about a project at your home?`,
      shouldBook: null,
      flag: null,
      spam: false,
      endSuggested: false,
    };
  }

  if (next.bookedLabel) {
    next.closed = true;
    return {
      state: next,
      reply: `You're all set for ${next.bookedLabel}. We'll see you then. Anything else I can note for Jonah?`,
      shouldBook: null,
      flag: null,
      spam: false,
      endSuggested: true,
    };
  }

  if (next.offered.length) {
    const chosen = matchSlotChoice(text, next.offered);
    if (chosen) {
      return {
        state: next,
        reply: `I'll book ${chosen.label}.`,
        shouldBook: chosen,
        flag: null,
        spam: false,
        endSuggested: false,
      };
    }
  }

  const missing = missingQualifyFields(next);
  if (missing.length === 0) {
    const offers = openSlots.slice(0, 3);
    next.offered = offers;
    if (!offers.length) {
      return {
        state: next,
        reply: "I have your details. The calendar is full for the next stretch, so I'll have Jonah call you to find a time.",
        shouldBook: null,
        flag: null,
        spam: false,
        endSuggested: true,
      };
    }
    const spoken = offers.map((slot, index) => `${index + 1}) ${slot.label}`).join("; ");
    return {
      state: next,
      reply: `I have an opening ${spoken}. Which one works?`,
      shouldBook: null,
      flag: null,
      spam: false,
      endSuggested: false,
    };
  }

  if (faq && (next.intent === "faq" || next.intent === "unknown")) {
    return {
      state: next,
      reply: `${faq} ${askNext(next)}`,
      shouldBook: null,
      flag: null,
      spam: false,
      endSuggested: false,
    };
  }

  return {
    state: next,
    reply: askNext(next),
    shouldBook: null,
    flag: null,
    spam: false,
    endSuggested: false,
  };
}

export function fallbackSummary(state: ConversationState, bookedLabel: string | null): { summary: string; nextAction: string } {
  if (state.intent === "vendor_spam") {
    return { summary: "Vendor or spam call filtered by the receptionist.", nextAction: "No owner action." };
  }
  const who = state.caller_name || "Unknown caller";
  const project = state.project_type || "unspecified project";
  if (state.intent === "emergency") {
    return {
      summary: `${who} reported an emergency${state.phone ? ` at ${state.phone}` : ""}.`,
      nextAction: `Call ${who} immediately.`,
    };
  }
  if (state.angry) {
    return {
      summary: `${who} was upset about ${project}.`,
      nextAction: `Owner callback for ${who}.`,
    };
  }
  if (bookedLabel) {
    return {
      summary: `${who} booked a site visit for a ${project} on ${bookedLabel}.`,
      nextAction: `Confirm the visit and prepare an estimate for ${who}.`,
    };
  }
  return {
    summary: `${who} called about a ${project}. Details collected: ${[state.phone, state.zip, state.timeline, state.budget].filter(Boolean).join(", ") || "limited"}.`,
    nextAction: state.phone ? `Follow up with ${who} at ${state.phone}.` : "No callback number captured.",
  };
}
