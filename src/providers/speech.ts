export interface TranscriptResult {
  text: string;
  model: string;
  source: "workers-ai" | "unavailable";
}

export interface SpeechResult {
  audio: ArrayBuffer;
  contentType: string;
  model: string;
  source: "workers-ai" | "unavailable";
}

export interface SpeechProvider {
  readonly sttModel: string;
  readonly ttsModel: string;
  transcribe(audio: Uint8Array): Promise<TranscriptResult>;
  speak(text: string): Promise<SpeechResult | null>;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function readAudio(result: unknown): Promise<ArrayBuffer | null> {
  if (!result) return null;
  if (result instanceof ArrayBuffer) return result;
  if (result instanceof Uint8Array) {
    const copy = new Uint8Array(result.byteLength);
    copy.set(result);
    return copy.buffer;
  }
  if (typeof Response !== "undefined" && result instanceof Response) return result.arrayBuffer();
  if (typeof ReadableStream !== "undefined" && result instanceof ReadableStream) {
    return new Response(result).arrayBuffer();
  }
  if (typeof result === "object" && result && "audio" in result) {
    const audio = (result as { audio: unknown }).audio;
    if (typeof audio === "string") {
      const binary = atob(audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return bytes.buffer;
    }
  }
  return null;
}

export class WorkersAiSpeechProvider implements SpeechProvider {
  constructor(
    private readonly ai: Ai,
    readonly sttModel: string,
    readonly ttsModel: string,
  ) {}

  async transcribe(audio: Uint8Array): Promise<TranscriptResult> {
    const attempts: Array<{ model: string; run: () => Promise<unknown> }> = [
      {
        model: this.sttModel,
        run: () => this.ai.run(this.sttModel as keyof AiModels, {
          audio: bytesToBase64(audio),
          task: "transcribe",
          language: "en",
        } as never),
      },
      {
        model: "@cf/openai/whisper",
        run: () => this.ai.run("@cf/openai/whisper" as keyof AiModels, { audio: [...audio] } as never),
      },
    ];

    let lastError = "Speech-to-text failed.";
    for (const attempt of attempts) {
      try {
        const result = await attempt.run() as { text?: string };
        const text = String(result?.text ?? "").trim();
        if (text) return { text, model: attempt.model, source: "workers-ai" };
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError;
      }
    }
    throw new Error(lastError);
  }

  async speak(text: string): Promise<SpeechResult | null> {
    const spoken = text.slice(0, 500);
    const attempts: Array<{ model: string; run: () => Promise<unknown>; contentType: string }> = [
      {
        model: this.ttsModel,
        contentType: "audio/mpeg",
        run: () => this.ai.run(this.ttsModel as keyof AiModels, {
          text: spoken,
          speaker: "luna",
          encoding: "mp3",
        } as never),
      },
      {
        model: "@cf/deepgram/aura-1",
        contentType: "audio/mpeg",
        run: () => this.ai.run("@cf/deepgram/aura-1" as keyof AiModels, {
          text: spoken,
          speaker: "luna",
          encoding: "mp3",
        } as never),
      },
      {
        model: "@cf/myshell-ai/melotts",
        contentType: "audio/mpeg",
        run: () => this.ai.run("@cf/myshell-ai/melotts" as keyof AiModels, {
          prompt: spoken,
          lang: "en",
        } as never),
      },
    ];

    for (const attempt of attempts) {
      try {
        const audio = await readAudio(await attempt.run());
        if (audio && audio.byteLength > 64) {
          return { audio, contentType: attempt.contentType, model: attempt.model, source: "workers-ai" };
        }
      } catch {
        // Try the next Workers AI voice model, then the browser fallback.
      }
    }
    return null;
  }
}

export class SilentSpeechProvider implements SpeechProvider {
  readonly sttModel = "unavailable";
  readonly ttsModel = "browser-speech-synthesis";

  async transcribe(): Promise<TranscriptResult> {
    throw new Error("Workers AI speech-to-text is not bound in this environment.");
  }

  async speak(): Promise<SpeechResult | null> {
    return null;
  }
}

export function createSpeechProvider(ai: Ai | undefined, sttModel: string, ttsModel: string): SpeechProvider {
  if (ai) return new WorkersAiSpeechProvider(ai, sttModel, ttsModel);
  return new SilentSpeechProvider();
}
