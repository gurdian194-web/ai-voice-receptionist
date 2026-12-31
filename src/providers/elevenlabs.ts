/**
 * ElevenLabs Conversational AI adapter — documented, inactive until secrets exist.
 *
 * Plug in a real voice agent later:
 * 1. Create an ElevenLabs Conversational AI agent with the Ridge & Pine knowledge base.
 * 2. Set Worker secrets ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID.
 * 3. Point the agent webhook (conversation started, transcript, ended) to
 *    POST /api/adapters/elevenlabs/events.
 * 4. Optionally connect a Twilio number inside ElevenLabs, or keep Twilio on this Worker
 *    and use ElevenLabs only for the voice.
 *
 * The live demo does not call ElevenLabs. Browser speech uses Workers AI, with
 * speechSynthesis as the fallback. Without secrets the route returns 501.
 */

export interface ElevenLabsEnv {
  ELEVENLABS_API_KEY?: string;
  ELEVENLABS_AGENT_ID?: string;
}

export function elevenLabsConfigured(env: ElevenLabsEnv): boolean {
  return Boolean(env.ELEVENLABS_API_KEY && env.ELEVENLABS_AGENT_ID);
}

export function elevenLabsInactiveResponse(): Response {
  return Response.json({
    active: false,
    adapter: "elevenlabs",
    error: "ElevenLabs is not configured. The live demo uses Workers AI voice.",
    setup: [
      "Set ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID as Worker secrets.",
      "Point the ElevenLabs conversation webhook to POST /api/adapters/elevenlabs/events.",
      "Map transcript events onto POST /api/calls/:id/message so bookings stay in this Worker.",
    ],
  }, { status: 501 });
}

export interface ElevenLabsEvent {
  type?: string;
  conversation_id?: string;
  transcript?: string;
  role?: string;
}

export function readElevenLabsEvent(body: unknown): ElevenLabsEvent {
  if (!body || typeof body !== "object") return {};
  const record = body as Record<string, unknown>;
  return {
    type: typeof record.type === "string" ? record.type : undefined,
    conversation_id: typeof record.conversation_id === "string" ? record.conversation_id : undefined,
    transcript: typeof record.transcript === "string" ? record.transcript : undefined,
    role: typeof record.role === "string" ? record.role : undefined,
  };
}
