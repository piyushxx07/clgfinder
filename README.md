# College Finder

A learning project for Indian B.Tech college discovery with Next.js, React, Python, FastAPI, REST, and SQL. The source catalog contains the Government of India's NIRF Engineering 2025 top 100 plus JIIT Noida, listed separately with its official 101–150 rank band. The recommendation API serves entries in Pune, Bengaluru, Noida/Gautam Budh Nagar, and Delhi. Many fee, branch, admission, placement, facilities, scholarship, and safety fields remain blank until verified from institution sources; the UI and AI must disclose those gaps.

## Run locally

Requirements: Node.js 22.19+ and Python 3.10+. The current pinned Pydantic version supports Python 3.14 on Windows. Node 22.19+ is required by the Cloudflare Wrangler deployment toolchain.

1. Install frontend packages: `npm install`
2. Create a Python environment and install API requirements:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r backend\requirements.txt
   ```

3. Start the API in one terminal: `uvicorn backend.main:app --reload --port 8000`
4. Start Next.js in another: `npm run dev`
5. Open `http://localhost:3000`. API docs are at `http://localhost:8000/docs`.

The frontend uses `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:8000`). Copy `.env.example` to `.env.local` to change it. If the API is offline, the page explains how to start it.

To enable AI comparison, set `GEMINI_API_KEY` in the environment where FastAPI runs. The optional key is available from Google AI Studio. Without the key, `/compare` returns a fact-only comparison with missing-data reminders. Keep the key in the Python backend; never put it in a `NEXT_PUBLIC_` variable. Gemini API free-tier availability and quotas depend on current Google account/project limits.

In PowerShell, set it for the current backend terminal with `$env:GEMINI_API_KEY = "your-key"` before starting Uvicorn. Google may change available free models and quotas; check the [Gemini API pricing and limits](https://ai.google.dev/gemini-api/docs/pricing) before relying on a free tier.

To enable live voice chat, copy `backend\.env.example` to `backend\.env.local` and set `DEEPGRAM_API_KEY` to an active Deepgram API key with Member-level authorization or higher. FastAPI exchanges the key for a 30-second token; the official Deepgram Browser Agent SDK then streams audio directly between the browser and Deepgram for continuous conversation and interruption. The key stays on the backend. The live agent uses Deepgram's managed Gemini model and Flux TTS v2 with the Alexis voice (`flux-alexis-en`) using default speed and expressivity, and calls the existing read-only catalog assistant for college-specific facts. Users can say that they want to end the current conversation to disconnect and release the microphone, or use the stop button. The chat UI discloses these data flows. See [the development error log](./docs/DEVELOPMENT_ERROR_LOG.md) and [the visual challenge map](./docs/DEVELOPMENT_CHALLENGES.excalidraw) for known chat and voice issues.

## Supabase PDF knowledge library

1. Create a Supabase project, enable email/password and anonymous sign-ins, and require email confirmation for permanent accounts. In the Supabase SQL Editor, run the migrations in order: [`20260122000000_college_pdf_rag.sql`](./supabase/migrations/20260122000000_college_pdf_rag.sql), [`20260608000000_admin_settings.sql`](./supabase/migrations/20260608000000_admin_settings.sql), [`20261205000000_grant_rag_service_role.sql`](./supabase/migrations/20261205000000_grant_rag_service_role.sql), [`20261205150000_assistant_chat_memory.sql`](./supabase/migrations/20261205150000_assistant_chat_memory.sql), [`20261205220000_college_interest_requests.sql`](./supabase/migrations/20261205220000_college_interest_requests.sql), [`20261205230000_ai_answer_cache.sql`](./supabase/migrations/20261205230000_ai_answer_cache.sql), and [`20261222013500_allow_completed_college_interest_requests.sql`](./supabase/migrations/20261222013500_allow_completed_college_interest_requests.sql).
2. Copy the project URL and publishable key into the root `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The publishable key is intended for browser use; never put the secret key in the Next.js environment.
3. Add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `GEMINI_API_KEY` to `backend\.env.local`. Set `RAG_ADMIN_EMAILS` to a comma-separated admin allowlist; the example config includes `piyushkumaryadav2027@gmail.com`. Keep the Supabase secret key and Gemini key only on the backend.
4. Restart Next.js and FastAPI. The public home page explains the product. Students can choose **Log in / Sign up** and enter only a name to access the student workspace. Anonymous accounts are tied to the current browser and cannot be recovered after signing out or clearing browser data; a name is not verified identity. Students can use **Delete account & data** in the student navigation to permanently remove their account, saved conversation memory, college interest requests, and any existing private PDFs and indexed passages. Only authorized admins can upload PDFs.
5. In Supabase Auth URL settings, allow `http://localhost:3000/login?role=admin` as a redirect. From **Admin** on the login page, create the allowlisted account with a unique password of at least 12 characters, confirm its email, then sign in. The password is handled by Supabase Auth and is not stored in this project. Verified allowlisted admins can open `/admin` to review student-approved college interest requests, change the assistant name, and upload/remove shared college PDFs. FastAPI verifies the Supabase identity and admin allowlist before each protected operation.

Uploads are limited to 10 MB, 250 pages, and 300 text chunks. This first version indexes selectable PDF text; scanned/image-only files receive a clear OCR-not-supported error. Supabase Storage keeps the source PDF private, while `pgvector` stores the 768-dimensional Gemini text embeddings. Extracted text is sent to Google Gemini for embeddings, and relevant passages may be sent again for answer generation. Chat retrieval uses shared passages plus only the signed-in student's private passages, and responses include document title, academic year, and page citations where available. With account memory enabled, typed and live-voice conversation turns are stored per Supabase user. After 16 recent messages, Gemini summarizes older turns and the latest 8 remain as recent context. If summarization fails, the latest 16 are still saved and the UI displays a warning; failed voice saves can be retried from the chat. Students can pause or clear memory. Memory is deleted with the account. Name-only anonymous accounts remain browser-bound and cannot be recovered on another device.

The model does **not** need to be trained or fine-tuned for this feature. PDF text is extracted, split into page-aware chunks, and embedded at upload; at question time relevant chunks are retrieved and provided to Gemini as context. Updates to a PDF require removing and uploading the updated file so its vectors are rebuilt. For college interest, Gemini can only prepare the review form; the student must provide a phone number and click **Send** before FastAPI stores a request in the private admin inbox. Nothing is emailed or sent to a college.

## AI cost controls, reliability, and quality signals

- `GEMINI_MODEL_SIMPLE` handles short, direct questions (defaults to `gemini-2.5-flash`). `GEMINI_MODEL_COMPLEX` handles comparisons, detailed or multi-part questions, eligibility, and other complex questions (defaults to `gemini-2.5-pro`). Existing `GEMINI_MODEL` remains a compatibility fallback for the simple model.
- Provider calls have a timeout (`AI_PROVIDER_TIMEOUT_SECONDS`, default 25 seconds) and one retry for transient failures (`AI_PROVIDER_RETRIES`, default 1). If the selected Gemini model still fails, FastAPI tries the other configured Gemini model. If both fail, chat uses its source-backed facts-only response; comparison and recommendation endpoints use their existing deterministic fallback. This project currently routes among Gemini models only; it does not switch vendors.
- The assistant has a no-model-call response for plain greetings. It also has a 30-day semantic cache for short, public catalog questions when there is no chat history, saved-memory summary, student profile, or PDF context. A cache hit requires at least 0.95 cosine similarity and an identical policy/model/catalog context fingerprint. It reuses source links. Raw prompt text and user IDs are not written to the cache; it stores a one-way query hash, query embedding, public answer, source metadata, and model name. Personalized and private-PDF answers never use the shared cache.
- FastAPI writes structured AI events to its normal server log: request start/completion, route, model attempts, retries/fallback, latency, token counts when Gemini supplies them, cache outcome, tool name/outcome, and evaluation results. Logs contain question hashes and non-content metadata, not raw prompts, answers, memory, phone numbers, or tool arguments. Check the FastAPI/Uvicorn process logs while developing; production log retention is controlled by the hosting platform.
- A deterministic evaluator runs on every generated assistant response and flags empty responses, unsupported URLs, admission guarantees, and claims that an unapproved action was completed. An LLM quality judge samples only public, non-personalized contexts at `AI_EVAL_SAMPLE_RATE` (default 5%); set it to `0` to disable or `1` for every eligible public answer. The judge adds API cost and latency, so it is intentionally not run on personalized conversations, saved memory, or PDF passages. These checks surface review signals; they do not prove every factual claim is correct.

## What is implemented

- Responsive Next.js and React interface with a multi-section student profile, college cards, and API calls.
- FastAPI `GET /health`, `GET /colleges`, `POST /recommendations`, and `POST /assistant` endpoints.
- Public College Finder landing page, student workspace with personalized college form and AI assistant, and a separate admin workspace.
- Transparent weighted matching restricted to Pune, Bengaluru, Noida, and Delhi; considers selected branches, institution type, annual tuition, selected exam routes, accommodation, scholarships, and NIRF 2025 ranking when those fields are verified. The displayed fit score is a heuristic, not an admission probability.
- Select two to four colleges and compare them with the Gemini API. The prompt asks the model to use only supplied facts, call out missing or mismatched years, and avoid inventing tuition, placements, facilities, or safety claims.
- Parent comparison fields include first-year and four-year cost, hostel/mess, scholarships, branch-specific placement rate and median salary, accreditation, facilities, commute/location, and campus safety. The schema supports these; most values are currently blank pending official source review.
- Deepgram live voice agent using the Browser Agent SDK, short-lived server-minted access tokens, interruptible streaming audio, and a read-only college-catalog lookup function.
- College interest request flow with a non-writing AI preparation step, explicit phone-number review and Send confirmation, server-validated supported college and student identity, and an admin-only private inbox.
- Supabase Auth anonymous name-only student sessions and verified admin email/password access, private Supabase Storage, pgvector-backed PDF retrieval, server-verified ownership, and an admin-only control for the shared assistant name and college PDFs.
- 100 NIRF 2025 Engineering institutions plus one JIIT Noida record with an official rank band in `data/colleges.json`, generated by `data/generate_colleges.py`. The API serves only the nine records in the supported cities. Every college record keeps its source URLs; many details still need source review.
- PostgreSQL/Supabase starter college schema at `supabase/schema.sql`, with the PDF vector schema and policies in `supabase/migrations/`.

## Learning sequence

1. Trace `backend/main.py`: Pydantic request models, functions, loops, filtering, sorting, validation, and exception responses.
2. Trace `app/page.tsx` and `components/home-client.tsx`: see the Server Component route boundary, then follow client state, event handlers, hooks, and JSON API calls.
3. Edit the scoring weights and compare results. Add tests for empty preferences, budget boundaries, invalid requests, and location matching when ready.
4. Apply the Supabase SQL schema and replace the JSON catalog with PostgreSQL queries; add sign-in and saved preferences.
5. The assistant uses Gemini with a system prompt, catalog and PDF retrieval, and account-scoped conversation memory for signed-in students. Older turns are summarized; students can pause or clear memory from the chat. Memory requires the latest Supabase migration. Without a Gemini key, the assistant returns a factual catalog summary. See `docs/AI_PRODUCT_SCOPE.md` for the user-facing product goal and later AI stages.
6. Deploy the Next.js frontend to Cloudflare Workers with OpenNext and the Python API to a separate Python-capable host. See the [Cloudflare Workers deployment guide](./docs/DEPLOY_CLOUDFLARE_WORKERS.md) for the supported commands, build/runtime variables, and CORS setup.

## Next.js curriculum

The project follows Next.js 16 App Router conventions. The public website is at `/`, students sign in to use `/student`, and admins use `/admin`. See [AGENTS.md](AGENTS.md) for implementation rules and [the Next.js learning map](docs/NEXTJS_LEARNING_MAP.md) for where each of the requested 26 concepts fits into College Finder. After changing frontend dependencies, run `npm install` to update the lockfile before starting the app.

Placement numbers may refer to different cohorts and definitions (overall vs B.Tech, average vs median, eligible vs placed); compare with care. Confirm fee category, four-year total cost, branch availability, admissions, accreditation, facilities, scholarships, and student safety policies with each college before making decisions.
