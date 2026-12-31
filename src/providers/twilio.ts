/**
 * Twilio phone adapter — documented, inactive until secrets exist.
 *
 * Plug in a real number later:
 * 1. Buy a Twilio number.
 * 2. Set Worker secrets TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER.
 * 3. Point the number's Voice webhook to POST /api/adapters/twilio/voice.
 * 4. Twilio sends form fields CallSid, From, SpeechResult or a recording URL.
 * 5. This adapter maps that into the same start/turn/end call flow used by the browser demo.
 *
 * The live demo does not require Twilio. Without secrets the route returns 501.
 */

export interface TwilioEnv {
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_PHONE_NUMBER?: string;
}

export function twilioConfigured(env: TwilioEnv): boolean {
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_PHONE_NUMBER);
}

export function twilioInactiveResponse(): Response {
  return Response.json({
    active: false,
    adapter: "twilio",
    error: "Twilio is not configured. The live demo uses the browser receptionist.",
    setup: [
      "Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER as Worker secrets.",
      "Point the Twilio Voice webhook to POST /api/adapters/twilio/voice.",
      "Validate X-Twilio-Signature with TWILIO_AUTH_TOKEN before trusting the payload.",
    ],
  }, { status: 501 });
}

export function twimlSay(text: string, gatherAction: string): string {
  const safe = text.replace(/[<>&]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[char] ?? char));
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" action="${gatherAction}" method="POST" speechTimeout="auto">
    <Say voice="Polly.Joanna">${safe}</Say>
  </Gather>
</Response>`;
}

export async function validateTwilioSignature(
  authToken: string,
  url: string,
  params: Record<string, string>,
  signature: string | null,
): Promise<boolean> {
  if (!signature) return false;
  const data = Object.keys(params).sort().reduce((acc, key) => acc + key + params[key], url);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(authToken),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  return expected === signature;
}
