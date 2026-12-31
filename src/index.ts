import { Hono } from "hono";
import {
  bootstrap,
  completeCallback,
  endCall,
  getCallDetail,
  handleTurn,
  listDashboard,
  resetDemo,
  startCall,
  transcribeAndTurn,
  type AppEnv,
} from "./app";
import { createLlmProvider } from "./providers/llm";
import { createSpeechProvider } from "./providers/speech";
import { elevenLabsConfigured, elevenLabsInactiveResponse, readElevenLabsEvent } from "./providers/elevenlabs";
import { twilioConfigured, twilioInactiveResponse, twimlSay, validateTwilioSignature } from "./providers/twilio";
import { allowRequest, clientKey, clip, decodeAudioPayload } from "./security";
import { durableObjectSql } from "./storage/adapters";
import { ReceptionStore } from "./storage/durable";

export { ReceptionStore };

type Bindings = {
  RECEPTION: DurableObjectNamespace<ReceptionStore>;
  AI?: Ai;
  ASSETS: Fetcher;
  DEMO_MODE?: string;
  LLM_MODEL?: string;
  STT_MODEL?: string;
  TTS_MODEL?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_PHONE_NUMBER?: string;
  ELEVENLABS_API_KEY?: string;
  ELEVENLABS_AGENT_ID?: string;
};

function appEnv(env: Bindings): AppEnv {
  return {
    db: durableObjectSql(env.RECEPTION.getByName("ridge-and-pine")),
    llm: createLlmProvider(env.AI, env.LLM_MODEL || "@cf/meta/llama-3.1-8b-instruct-fast"),
    speech: createSpeechProvider(
      env.AI,
      env.STT_MODEL || "@cf/openai/whisper-large-v3-turbo",
      env.TTS_MODEL || "@cf/deepgram/aura-2-en",
    ),
  };
}

function limited(request: Request, bucket: string, limit: number): boolean {
  return allowRequest(`${bucket}:${clientKey(request)}`, limit, 10 * 60 * 1000);
}

const app = new Hono<{ Bindings: Bindings }>();

app.onError((error, c) => {
  console.error(JSON.stringify({ event: "request.error", message: error.message }));
  return c.json({ error: error.message }, 400);
});

app.get("/api/health", async (c) => {
  const runtime = appEnv(c.env);
  await bootstrap(runtime);
  return c.json({
    ok: true,
    service: "ai-voice-receptionist",
    storage: "durable-object-sqlite",
    llm: runtime.llm.name,
    model: runtime.llm.model,
    stt: c.env.AI ? "workers-ai" : "unavailable",
    sttModel: runtime.speech.sttModel,
    tts: c.env.AI ? "workers-ai" : "browser-speech-synthesis",
    ttsModel: runtime.speech.ttsModel,
    twilio: twilioConfigured(c.env) ? "configured" : "inactive",
    elevenlabs: elevenLabsConfigured(c.env) ? "configured" : "inactive",
    demoMode: c.env.DEMO_MODE !== "false",
  });
});

app.get("/api/dashboard", async (c) => c.json(await listDashboard(appEnv(c.env))));

app.get("/api/calls/:id", async (c) => {
  const detail = await getCallDetail(appEnv(c.env), c.req.param("id"));
  if (!detail) return c.json({ error: "Call not found" }, 404);
  return c.json(detail);
});

app.post("/api/calls", async (c) => {
  if (!limited(c.req.raw, "call-start", 30)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  const body = await c.req.json<{ channel?: string }>().catch(() => ({ channel: "web-chat" }));
  return c.json(await startCall(appEnv(c.env), body.channel || "web-chat"));
});

app.post("/api/calls/:id/message", async (c) => {
  if (!limited(c.req.raw, "call-turn", 60)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  const body = await c.req.json<{ text?: string }>();
  return c.json(await handleTurn(appEnv(c.env), c.req.param("id"), body.text));
});

app.post("/api/calls/:id/audio", async (c) => {
  if (!limited(c.req.raw, "call-audio", 30)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  const body = await c.req.json<{ audio?: string }>();
  const bytes = decodeAudioPayload(body.audio);
  return c.json(await transcribeAndTurn(appEnv(c.env), c.req.param("id"), bytes));
});

app.post("/api/calls/:id/end", async (c) => c.json(await endCall(appEnv(c.env), c.req.param("id"))));

app.post("/api/tts", async (c) => {
  if (!limited(c.req.raw, "tts", 40)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  const body = await c.req.json<{ text?: string }>();
  const text = clip(body.text, 500);
  if (!text) return c.json({ error: "Send text to speak." }, 400);
  const spoken = await appEnv(c.env).speech.speak(text);
  if (!spoken) return c.json({ fallback: "browser-speech-synthesis", text }, 200);
  return new Response(spoken.audio, {
    headers: {
      "Content-Type": spoken.contentType,
      "X-TTS-Model": spoken.model,
      "X-TTS-Source": spoken.source,
    },
  });
});

app.post("/api/stt", async (c) => {
  if (!limited(c.req.raw, "stt", 30)) return c.json({ error: "Too many requests. Try again shortly." }, 429);
  const body = await c.req.json<{ audio?: string }>();
  const bytes = decodeAudioPayload(body.audio);
  return c.json(await appEnv(c.env).speech.transcribe(bytes));
});

app.post("/api/callbacks/:id/done", async (c) => c.json(await completeCallback(appEnv(c.env), c.req.param("id"))));

app.post("/api/demo/reset", async (c) => {
  await resetDemo(appEnv(c.env));
  return c.json({ ok: true });
});

app.post("/api/adapters/twilio/voice", async (c) => {
  if (!twilioConfigured(c.env) || !c.env.TWILIO_AUTH_TOKEN) return twilioInactiveResponse();
  const form = await c.req.parseBody();
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(form)) {
    if (typeof value === "string") params[key] = value;
  }
  const valid = await validateTwilioSignature(
    c.env.TWILIO_AUTH_TOKEN,
    c.req.url,
    params,
    c.req.header("X-Twilio-Signature") ?? null,
  );
  if (!valid) return c.text("Invalid Twilio signature", 403);
  const runtime = appEnv(c.env);
  const speech = clip(params.SpeechResult, 1000);
  if (!speech) {
    const started = await startCall(runtime, "twilio");
    return c.body(twimlSay(started.reply, `/api/adapters/twilio/voice?callId=${started.call?.call.id ?? ""}`), 200, {
      "Content-Type": "text/xml",
    });
  }
  const callId = clip(c.req.query("callId"), 80);
  const turn = await handleTurn(runtime, callId, speech);
  return c.body(twimlSay(turn.reply, `/api/adapters/twilio/voice?callId=${callId}`), 200, {
    "Content-Type": "text/xml",
  });
});

app.post("/api/adapters/elevenlabs/events", async (c) => {
  if (!elevenLabsConfigured(c.env)) return elevenLabsInactiveResponse();
  const event = readElevenLabsEvent(await c.req.json());
  return c.json({ ok: true, received: event.type ?? "unknown", active: true });
});

app.get("/api/adapters/twilio", (c) => twilioInactiveResponse());
app.get("/api/adapters/elevenlabs", (c) => elevenLabsInactiveResponse());

export default {
  fetch: app.fetch,
};
