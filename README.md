# AI Voice Receptionist

An AI receptionist for small US contractors. Avery answers a web call or chat, finds out what the caller needs, collects the job details, books a free site visit, and writes the owner a summary. Emergencies and angry callers go on a callback list. Vendor pitches are filtered.

**Live demo:** [https://ai-voice-receptionist.gurdian194.workers.dev](https://ai-voice-receptionist.gurdian194.workers.dev)

- Owner dashboard: [https://ai-voice-receptionist.gurdian194.workers.dev](https://ai-voice-receptionist.gurdian194.workers.dev)
- Talk to the receptionist: [https://ai-voice-receptionist.gurdian194.workers.dev/talk.html](https://ai-voice-receptionist.gurdian194.workers.dev/talk.html)

Built by **Iker Gurdian**. Sibling demos: [Contractor AI Pipeline](https://github.com/gurdian194-web/contractor-ai-pipeline) and [AI Collections Agent](https://github.com/gurdian194-web/ai-collections-agent).

## The problem

Remodeling shops miss calls while they are on a roof or in a crawlspace. Voicemail piles up. A homeowner who wanted a kitchen estimate calls the next contractor. After-hours leaks wait until morning. The owner needs a receptionist who can qualify the job, book the visit, and flag the calls that cannot wait.

## How it works

AI Voice Receptionist keeps that path in one Worker:

1. **Answer** on the browser talk page. The caller can speak into the microphone or type. Avery greets them as Ridge & Pine Remodeling in Portland.
2. **Qualify** the need: new project, estimate, existing job, emergency, or vendor/spam. The receptionist collects name, phone, address or ZIP, project type, timeline, and budget range.
3. **Answer FAQs** from the shop knowledge base: hours, service area, services, licensing, and warranty.
4. **Book** a site visit from open slots on a seeded calendar. A booked time cannot be taken twice. Avery confirms the visit back to the caller.
5. **Escalate** emergencies and angry callers for an immediate owner callback. Spam is logged and closed.
6. **Wrap the call** with a Llama summary, a hot / warm / cold score, the transcript, and a next action. The owner notice lands in the demo outbox.

The live demo does not need a phone number or a paid voice vendor. Speech-to-text uses Workers AI Whisper large v3 turbo. Spoken replies use Workers AI Deepgram Aura-2, with the browser `speechSynthesis` API as the fallback. Conversation and summaries use Llama 3.1 8B Instruct Fast.

## Architecture

```mermaid
flowchart LR
  Mic[Browser mic or chat] --> API[Cloudflare Worker API]
  Dash[Owner dashboard] --> API
  Twilio[Twilio adapter inactive] -.-> API
  Eleven[ElevenLabs adapter inactive] -.-> API
  API --> DO[(SQLite Durable Object)]
  API --> Llama[Workers AI Llama 3.1]
  API --> Whisper[Workers AI Whisper]
  API --> Aura[Workers AI Aura TTS]
  API --> Fallback[Deterministic fallback]
  API --> Outbox[Demo outbox]
```

The live Worker stores calls, transcripts, slots, bookings, callbacks, and the outbox in a SQLite-backed Durable Object (`ReceptionStore`). It does not use D1.

## Stack

- TypeScript Cloudflare Worker with Hono
- SQLite Durable Object storage (`new_sqlite_classes`)
- Cloudflare Workers AI: `@cf/meta/llama-3.1-8b-instruct-fast` for conversation and summaries
- Speech-to-text: `@cf/openai/whisper-large-v3-turbo`, with `@cf/openai/whisper` as backup
- Text-to-speech: `@cf/deepgram/aura-2-en`, with Aura 1 and the browser voice as backups
- Tailwind dashboard and talk page
- Vitest: 21 tests for intent, extraction, booking, scoring, conversation, security, and Durable Object storage

## Demo shop

The sample company is **Ridge & Pine Remodeling** in Portland. Seed data includes about ten past calls: booked visits, an emergency leak, an angry callback, a filtered vendor pitch, and FAQ-only calls.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run css
npx wrangler dev --local --port 8787
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787) for the dashboard and [http://127.0.0.1:8787/talk.html](http://127.0.0.1:8787/talk.html) to talk to Avery. Local Wrangler stores the desk in a SQLite-backed Durable Object. Workers AI needs a Cloudflare login for live Llama, Whisper, and Aura. Without the binding, the deterministic receptionist still qualifies callers and books visits, and the browser can speak replies.

## Test

```bash
npm test
```

The suite covers intent classification, field extraction, the conversation planner, double-booking protection, lead scoring, request security, inactive phone adapters, and SQLite storage.

## Demo script

1. Open **Talk to the receptionist** and start a call.
2. Type or say that you want a kitchen remodel, then give a name, phone, address or ZIP, timeline, and budget.
3. Pick one of the open visit times. Confirm Avery books it.
4. Optional audio path: click **Send sample caller audio**. Workers AI speaks a caller line, Whisper transcribes it, and Avery answers.
5. Open the dashboard. The new call is in the list, the transcript is in the drawer, and the visit is on the bookings calendar.
6. Try an emergency line such as “water is pouring through the ceiling” and confirm the callback queue.
7. Try a vendor pitch about Google ranking and confirm it is filtered.

Use **Reset sample data** to restore the seeded shop.

## Plug in a real phone line

The live demo stays on the browser page. Two adapters are in the repo and stay inactive until secrets exist.

### Twilio

1. Buy a Twilio number.
2. Set Worker secrets `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER`.
3. Point the number’s Voice webhook to `POST /api/adapters/twilio/voice`.
4. The adapter validates `X-Twilio-Signature`, then maps speech turns onto the same call, booking, and callback flow.

Without those secrets, `GET /api/adapters/twilio` returns 501 and the setup notes.

### ElevenLabs Conversational AI

1. Create an ElevenLabs Conversational AI agent with the Ridge & Pine knowledge base.
2. Set Worker secrets `ELEVENLABS_API_KEY` and `ELEVENLABS_AGENT_ID`.
3. Point the agent webhook to `POST /api/adapters/elevenlabs/events`.
4. Keep bookings in this Worker by mapping transcripts onto `POST /api/calls/:id/message`. A Twilio number can sit in front of ElevenLabs or in front of this Worker.

Without those secrets, `GET /api/adapters/elevenlabs` returns 501.

## Configuration

Copy `.env.example` to `.dev.vars` for local secrets. Do not commit real keys.

| Name | Purpose |
| --- | --- |
| `LLM_MODEL` | Workers AI chat model. Default `@cf/meta/llama-3.1-8b-instruct-fast`. |
| `STT_MODEL` | Workers AI speech-to-text model. Default `@cf/openai/whisper-large-v3-turbo`. |
| `TTS_MODEL` | Workers AI text-to-speech model. Default `@cf/deepgram/aura-2-en`. |
| `TWILIO_*` | Optional. Activates the phone adapter. |
| `ELEVENLABS_*` | Optional. Activates the Conversational AI adapter. |
| `DEMO_MODE` | Set in `wrangler.jsonc`. Owner notices stay in the outbox. |

`wrangler.jsonc` keeps the Worker name `ai-voice-receptionist` and the AI, Durable Object, and assets bindings. It does not include account IDs or API tokens.

## Deploy

```bash
npm run deploy
```

The default deploy stores the receptionist desk in the `ReceptionStore` Durable Object with SQLite. It does not create or modify a D1 database.

Health check: `GET /api/health` reports `durable-object-sqlite` and `workers-ai` on the live Worker.

## Project layout

```
src/domain/        intent, extraction, knowledge base, conversation, slots, scoring
src/providers/     Llama, Whisper/Aura, Twilio adapter, ElevenLabs adapter
src/app.ts         receptionist use cases
src/index.ts       Worker routes
src/storage/       Durable Object SQLite store
public/            dashboard and talk page
migrations/        SQL schema used by the Durable Object
tests/             conversation, booking, scoring, security, DO storage
```

## Author

Iker Gurdian

## License

MIT. See [LICENSE](LICENSE).
