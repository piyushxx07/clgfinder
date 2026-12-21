# Development Error Log

This log records the chat and voice errors observed while bringing College Finder up locally. It distinguishes application errors from browser development-server messages and upstream Deepgram responses.
The [Excalidraw challenge map](./DEVELOPMENT_CHALLENGES.excalidraw) summarizes the main incidents and open verification items visually.

## Resolved

| Observed error | Code | Cause and resolution |
| --- | --- | --- |
| `POST http://localhost:8001/voice/token` failed to connect | `net::ERR_CONNECTION_REFUSED` | FastAPI was already running on port 8000. The frontend configuration and README were aligned to port 8000, and Next.js was restarted to load the updated URL. |
| `POST /voice/token` returned Bad Gateway | Local HTTP `502`; Deepgram returned `403` | The configured Deepgram API key did not have Member-level authorization or higher. A properly authorized key allowed the token request to work. |
| Typed chat messages and replies appeared only after starting voice | No HTTP error code | Messages were being added, but the chat panel remained scrolled at the top. The transcript now scrolls to the newest text or voice message. |
| `ws://localhost:3000/_next/hmr` failed to connect | `net::ERR_CONNECTION_REFUSED` | The local Next.js development server was stopped. Restarting it restored the hot-reload connection; this was not a FastAPI or Deepgram failure. |

## Observed 429 responses

| Observed error | Code | Meaning and handling |
| --- | --- | --- |
| `POST http://localhost:8000/voice/token` returned Too Many Requests | Local HTTP `429` | FastAPI's per-IP guard allows 12 token requests in a rolling 60-second window. Once reached, the route rejects new requests before contacting Deepgram. Wait until the window expires, then start the voice agent once. `GET /health` can still return `200` because it is a separate endpoint. |
| `wss://agent.deepgram.com/v1/agent/converse` failed during the WebSocket handshake | WebSocket HTTP `429 Too Many Requests` | This was also observed in the browser, but is separate from the local token-route limit. It means Deepgram refused a session; the browser log does not identify the account-side limit. Automatic reconnects are disabled to avoid repeatedly retrying. If this happens again after `/voice/token` succeeds, check Deepgram project usage, concurrency, and plan limits. |
| Voice agent reported `Failed to speak. Please check your agent.speak settings.` | `FAILED_TO_SPEAK` | `aura-2-priya-en` is not a supported Aura voice. Priya is available as the Flux TTS v2 model `flux-priya-en`; the provider must specify `version: "v2"`. The configured voice was later changed to Flux Alexis (`flux-alexis-en`) at the user's request. |

## Current voice-quality challenge

| Observed issue | Code | Notes |
| --- | --- | --- |
| Deepgram's voice sometimes pronounces “Pune” like “pun” | No HTTP error | This is a pronunciation issue, not a connection failure. Flux TTS has an Early Access IPA pronunciation override, but support through the Voice Agent path has not yet been verified. A suggested pronunciation is “Poo-nay” (`ˈpuːneɪ`); test with the selected voice before relying on it. |

## 503 status

No HTTP `503 Service Unavailable` has been confirmed in the reviewed College Finder history. If one appears, record its endpoint and response body before diagnosing it; do not confuse it with the local or Deepgram `429` rate limits. A `503` found in a separate project's history is unrelated and is not included as a College Finder incident.

## Current Supabase PDF-library challenge

| Observed error | Code | Findings and next action |
| --- | --- | --- |
| `GET /rag/documents` returned an API `502` | Supabase HTTP `403`; PostgreSQL `42501` | A safe empty-select probe confirmed `permission denied for table rag_documents`; Supabase recommended granting `SELECT` to `service_role`. The admin upload form was also hidden because the UI returned before applying the verified admin status. The UI ordering is fixed and a migration now grants `service_role` schema usage plus `SELECT`, `INSERT`, `UPDATE`, and `DELETE` on the RAG tables. The user later confirmed that both the RAG grants and chat-memory migrations were applied; retest document listing and account deletion to verify the grants. |

## Current account-memory and voice-continuity challenge

| Observed error | Code | Findings and resolution |
| --- | --- | --- |
| Voice sessions forgot the student's name and repeated `POST /api/v1/assistant/memory/turns` failures | Browser showed HTTP `502`; response body was not provided | The failed saves meant the next session had no saved transcript to load. Separately, the installed Deepgram SDK clears queued `UpdatePrompt` runtime updates when a new session connects; the app had sent saved context while idle, so it was discarded. The app now applies the prompt after the session is connected, preserves explicitly stated names in summaries, queues failed voice saves for explicit retry, and keeps the latest 16 turns if Gemini summarization fails (with a warning). Supabase table-not-found and access errors now have actionable details. User reported both migrations applied, but the original 502's exact upstream cause remains unverified; inspect the chat's memory error or the failed request response if it continues. |

## Informational messages

- “Download the React DevTools for a better development experience” is a development suggestion, not an application error.
- A `favicon.ico` 404 is an unrelated missing browser icon, not the cause of memory-save failures.
- ESLint reports an existing unused `INTERESTS` constant in `components/home-client.tsx`; it does not prevent the app from building.
