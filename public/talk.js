const state = {
  callId: null,
  recorder: null,
  chunks: [],
  recording: false,
};

const SAMPLE_LINE = "Hi, my name is Jordan Hale. I want a kitchen remodel at 214 SE Oak Street, zip 97214. My phone is 503-555-0199. We hope to start next month and the budget is 25 to 35 thousand.";

function setStatus(text) {
  document.getElementById("status").textContent = text;
}

/* Presentation only: orb state + line pill. */
function setOrb(mode) {
  const stage = document.getElementById("stage");
  if (stage) stage.dataset.orb = mode;
  const pill = document.getElementById("line-pill");
  if (!pill) return;
  const map = {
    idle: ["outline", "Line idle"],
    live: ["lime pulse", "On the line"],
    speaking: ["lime pulse", "Avery is speaking"],
    listening: ["hot pulse", "Listening"],
    closed: ["outline", "Call closed"],
  };
  const [tone, text] = map[mode] || map.idle;
  pill.className = `pill ${tone}`;
  pill.innerHTML = `<i></i>${text}`;
}

function drawRays() {
  const svg = document.getElementById("rays");
  if (!svg) return;
  let out = "";
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * Math.PI * 2;
    const x1 = 150 + Math.cos(a) * 104;
    const y1 = 150 + Math.sin(a) * 104;
    const x2 = 150 + Math.cos(a) * 146;
    const y2 = 150 + Math.sin(a) * 146;
    const lo = (0.25 + 0.35 * Math.abs(Math.sin(i * 1.7))).toFixed(2);
    const d = ((i % 9) * 0.11 + (i % 4) * 0.06).toFixed(2);
    out += `<line class="ray" x1="${x2.toFixed(1)}" y1="${y2.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" style="--d:-${d}s;--lo:${lo}"/>`;
  }
  svg.innerHTML = out;
}
drawRays();

function setLive(live) {
  setOrb(live ? "live" : "closed");
  document.getElementById("mic").disabled = !live;
  document.getElementById("sample-audio").disabled = !live;
  document.getElementById("end-call").disabled = !live;
  document.getElementById("chat-input").disabled = !live;
  document.getElementById("send-text").disabled = !live;
}

async function api(path, options) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function renderThread(detail) {
  const thread = document.getElementById("thread");
  const messages = detail?.messages || [];
  thread.innerHTML = messages.map((message) => `
    <div class="bubble ${message.role === "receptionist" ? "avery" : "caller"}"><span class="who">${message.role === "receptionist" ? "Avery" : "Caller"}</span>${escapeHtml(message.body)}</div>
  `).join("") || `<div class="quiet-line"><p>The line is quiet.</p></div>`;
  thread.scrollTop = thread.scrollHeight;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

async function speak(text) {
  setOrb("speaking");
  window.setTimeout(() => {
    const stage = document.getElementById("stage");
    if (stage && stage.dataset.orb === "speaking") setOrb(document.getElementById("end-call").disabled ? "closed" : "live");
  }, Math.min(9000, 1200 + String(text || "").length * 55));
  try {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const type = response.headers.get("content-type") || "";
    if (response.ok && type.includes("audio")) {
      const blob = await response.blob();
      const player = document.getElementById("player");
      player.src = URL.createObjectURL(blob);
      await player.play();
      return response.headers.get("X-TTS-Model") || "workers-ai";
    }
  } catch {
    // Browser speechSynthesis is the fallback when Workers AI TTS is unavailable.
  }
  if (window.speechSynthesis) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return "browser-speech-synthesis";
  }
  return "silent";
}

async function startCall() {
  setStatus("Connecting to Avery…");
  const started = await api("/api/calls", { method: "POST", body: JSON.stringify({ channel: "web-chat" }) });
  state.callId = started.call.call.id;
  setLive(true);
  renderThread(started.call);
  const voice = await speak(started.reply);
  setStatus(`On the line with Avery · reply via ${started.source} · voice ${voice}`);
}

async function sendText(text) {
  if (!state.callId) return;
  setStatus("Avery is answering…");
  const turn = await api(`/api/calls/${state.callId}/message`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
  renderThread(turn.call);
  const voice = await speak(turn.reply);
  if (turn.call.call.status !== "open") {
    setLive(false);
    setStatus(`Call closed · ${turn.call.call.score || "scored"} · ${turn.booked ? `booked ${turn.booked}` : turn.call.call.next_action || "logged"}`);
  } else {
    setStatus(`Avery replied via ${turn.source} · voice ${voice}`);
  }
}

async function sendAudio(base64) {
  if (!state.callId) return;
  setStatus("Transcribing with Workers AI…");
  const turn = await api(`/api/calls/${state.callId}/audio`, {
    method: "POST",
    body: JSON.stringify({ audio: base64 }),
  });
  renderThread(turn.call);
  const voice = await speak(turn.reply);
  const heard = turn.transcript?.text || "";
  if (turn.call.call.status !== "open") {
    setLive(false);
    setStatus(`Heard “${heard}” · call closed · ${turn.booked ? `booked ${turn.booked}` : "logged"}`);
  } else {
    setStatus(`Heard “${heard}” via ${turn.transcript?.model || "stt"} · Avery via ${turn.source} · voice ${voice}`);
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read audio"));
    reader.readAsDataURL(blob);
  });
}

async function startMic() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("This browser has no microphone. Use sample caller audio or type.");
    return;
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  state.chunks = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) state.chunks.push(event.data);
  };
  recorder.onstop = async () => {
    stream.getTracks().forEach((track) => track.stop());
    document.getElementById("mic").classList.remove("mic-live");
    setOrb("live");
    const blob = new Blob(state.chunks, { type: recorder.mimeType || "audio/webm" });
    try {
      await sendAudio(await blobToBase64(blob));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not send audio");
    }
  };
  state.recorder = recorder;
  recorder.start();
  state.recording = true;
  document.getElementById("mic").classList.add("mic-live");
  setOrb("listening");
  document.getElementById("mic").textContent = "Release to send";
  setStatus("Listening…");
}

function stopMic() {
  if (state.recorder && state.recording) {
    state.recording = false;
    state.recorder.stop();
    document.getElementById("mic").textContent = "Hold to talk";
  }
}

async function sendSampleAudio() {
  setStatus("Generating a sample caller clip with Workers AI…");
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: SAMPLE_LINE }),
  });
  const type = response.headers.get("content-type") || "";
  if (!response.ok || !type.includes("audio")) {
    throw new Error("Workers AI TTS could not make a sample clip. Type the caller line instead.");
  }
  const blob = await response.blob();
  await sendAudio(await blobToBase64(blob));
}

document.getElementById("start-call").addEventListener("click", () => {
  startCall().catch((error) => setStatus(error.message));
});

document.getElementById("chat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("chat-input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  sendText(text).catch((error) => setStatus(error.message));
});

document.getElementById("end-call").addEventListener("click", async () => {
  if (!state.callId) return;
  try {
    const detail = await api(`/api/calls/${state.callId}/end`, { method: "POST", body: "{}" });
    renderThread(detail);
    setLive(false);
    setStatus(`Call closed · ${detail.call.score} · ${detail.call.next_action || "logged"}`);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not end the call");
  }
});

document.getElementById("sample-audio").addEventListener("click", () => {
  sendSampleAudio().catch((error) => setStatus(error.message));
});

const mic = document.getElementById("mic");
mic.addEventListener("mousedown", () => startMic().catch((error) => setStatus(error.message)));
mic.addEventListener("mouseup", stopMic);
mic.addEventListener("mouseleave", stopMic);
mic.addEventListener("touchstart", (event) => {
  event.preventDefault();
  startMic().catch((error) => setStatus(error.message));
});
mic.addEventListener("touchend", (event) => {
  event.preventDefault();
  stopMic();
});
