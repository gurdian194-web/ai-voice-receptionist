const hits = new Map<string, number[]>();

export function clip(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

export function allowRequest(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [bucket, stamps] of hits) {
      if (stamps.every((stamp) => now - stamp >= windowMs)) hits.delete(bucket);
    }
  }
  return true;
}

export function clientKey(request: Request, fallback = "local"): string {
  return request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || fallback;
}

export function decodeAudioPayload(value: unknown, maxBytes = 1_500_000): Uint8Array {
  const raw = clip(value, Math.ceil(maxBytes * 1.4) + 100);
  if (!raw) throw new Error("Send an audio clip.");
  const base64 = raw.includes(",") ? raw.slice(raw.indexOf(",") + 1) : raw;
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new Error("Audio must be base64.");
  }
  if (binary.length > maxBytes) throw new Error("Audio clip is too large.");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
