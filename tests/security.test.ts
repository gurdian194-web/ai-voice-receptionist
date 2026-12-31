import { describe, expect, it } from "vitest";
import { allowRequest, clip, decodeAudioPayload } from "../src/security";
import { sanitizeSpokenReply } from "../src/providers/llm";
import { twilioConfigured } from "../src/providers/twilio";
import { elevenLabsConfigured } from "../src/providers/elevenlabs";

describe("request security", () => {
  it("clips caller text and rejects oversized audio", () => {
    expect(clip("  hello  ", 4)).toBe("hell");
    expect(() => decodeAudioPayload("")).toThrow(/audio clip/i);
    expect(() => decodeAudioPayload("%%%")).toThrow(/base64/);
  });

  it("rate limits a noisy client", () => {
    const key = `test-${crypto.randomUUID()}`;
    expect(allowRequest(key, 2, 60_000, 1_000)).toBe(true);
    expect(allowRequest(key, 2, 60_000, 1_100)).toBe(true);
    expect(allowRequest(key, 2, 60_000, 1_200)).toBe(false);
  });

  it("falls back when the model reply is unusable", () => {
    expect(sanitizeSpokenReply("", "What's your name?")).toBe("What's your name?");
    expect(sanitizeSpokenReply("See https://spam.example", "What's your name?")).toBe("What's your name?");
    expect(sanitizeSpokenReply("Happy to help. What's your name?", "fallback")).toMatch(/name/);
    expect(sanitizeSpokenReply(
      "We can see you Friday morning.",
      "I have an opening 1) Fri, Jan 1 at 9:00 AM. Which one works?",
    )).toBe("I have an opening 1) Fri, Jan 1 at 9:00 AM. Which one works?");
  });

  it("keeps Twilio and ElevenLabs adapters inactive without secrets", () => {
    expect(twilioConfigured({})).toBe(false);
    expect(elevenLabsConfigured({})).toBe(false);
  });
});
