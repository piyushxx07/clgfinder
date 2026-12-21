# College Finder AI product scope

## Product motive

College Finder is a decision assistant for students and parents choosing an Indian B.Tech college. It helps users turn their academic profile and preferences into a shortlist, compare the tradeoffs, and find the official information they should check before applying.

It is a user-facing guidance product. It is not a company employee assistant, an admissions authority, or an agent that applies to colleges for someone.

## What the assistant should do

- Tailor recommendations to academic status, stream, exam attempts and scores, branch choices, target city, institution type, tuition budget, hostel need, scholarship interest, and admission session.
- Explain why a college appeared in the shortlist and distinguish verified facts from missing information.
- Answer questions about the supported Pune, Bengaluru, Noida, and Delhi catalog using its college facts and source links.
- Compare two to four selected colleges against the student's profile and show relevant costs, branches, placements, accommodation, and scholarship data when verified.
- Encourage students and parents to confirm current eligibility, fees, branch availability, and counselling details with official sources.

## AI implementation stages

### Implemented starter slice

1. **System prompt:** The Gemini assistant has a consistent College Finder voice—warm, encouraging, clear, respectful, and parent-friendly—with a student-and-parent role, a factual scope, and rules against inventing admission chances or missing college details.
2. **Grounded retrieval:** The assistant retrieves relevant rows from the source-linked college catalog and, when Supabase is configured, relevant page-aware passages from admin-uploaded shared PDFs plus any existing private PDFs owned by the signed-in student. New PDF uploads are admin-only. PDF passages are embedded with Gemini Embeddings and searched in Supabase `pgvector`; responses include document/page/year citations when available.
3. **Account conversation memory:** Text and live-voice conversations are associated with the authenticated Supabase user. FastAPI sends a compact saved summary and recent turns to Gemini for continuity. Once the recent window grows beyond sixteen messages, Gemini summarizes older turns and the database keeps the summary plus the latest eight messages (about four exchanges). The summary preserves an explicitly stated name and preferred form of address. If summarization fails, the latest sixteen messages are still saved and the UI warns that older unsummarized turns were trimmed. Failed live-voice saves remain available for an explicit retry. Users can pause or clear memory in the chat. The saved context is private to the account and is deleted when that account is deleted.
4. **Source visibility:** Assistant responses include source links for retrieved colleges.
5. **No-key fallback:** Without Gemini, the assistant answers from retrieved facts and marks missing values. If no facts match, it gives the supported scope instead of inventing a college answer.
6. **Live voice chat:** The official Deepgram Browser Agent SDK streams microphone audio and spoken replies for continuous conversation and barge-in. The default assistant name is Priya; an authorized admin can change it, and the updated prompt is applied to new voice sessions and text answers. Voice uses Deepgram Flux TTS v2 with the Alexis voice (`flux-alexis-en`), using default speed and expressivity settings. FastAPI mints short-lived Deepgram tokens; the agent uses Deepgram speech services and a managed Gemini model. A client-side, read-only function calls the existing catalog assistant before answering college-specific questions. Saved account memory is included in new voice sessions, and the transcript is saved when the live session ends. When the user clearly asks to end the live conversation, the agent invokes a client-side end tool that disconnects the session and releases the microphone; the stop button remains available too. The UI discloses that audio and conversation go to Deepgram, that memory is stored in Supabase while enabled, and that relevant context may be sent to Google Gemini.
7. **PDF knowledge library and account roles:** Students can create Supabase anonymous sessions using only a name; these sessions are browser-bound and cannot be recovered after sign-out or browser data is cleared. Admin access uses a verified allowlisted email and Supabase Auth password, with no Google OAuth. FastAPI re-verifies every Supabase access token, and only the authorized admin can change the assistant name or upload and manage college PDFs through a backend-only secret key. Students can ask questions about available documents and delete their account and its private data, including saved memory. Original files are private in Storage, extracted text is sent to Google Gemini for embeddings, and relevant passages may be sent for answers. Saved context is limited to a summary plus recent turns; users can pause or clear it. Text-only PDFs are supported; scanned PDFs require OCR, which is not yet implemented.
8. **Student-approved college interest requests:** A signed-in student can ask the assistant to prepare a request for one specific supported college. The assistant only opens a review form; the student must supply a phone number and press **Send** before the request is stored. The private request inbox is visible only to an authorized admin. It stores the authenticated student's display name, selected college, and phone number; deleting the student account removes the request through the database foreign key. This flow does not email anyone, contact a college, or submit an application. Voice mode can open or cancel the review form, but spoken approval alone never submits it.
9. **AI cost, failover, and quality signals:** Plain greetings use a deterministic response. Short public catalog answers may use a 30-day pgvector semantic cache only when they have no history, saved-memory summary, profile, or PDF context; cache matches require 0.95 similarity and identical prompt/model/catalog fingerprints. Simple prompts route to the configured low-cost Gemini model, while comparison, multi-part, and high-stakes questions route to the configured complex Gemini model. Transient errors receive a bounded retry; persistent failure on one model falls back to the other Gemini model and then to the existing deterministic facts-only response. Structured logs record hashed request identifiers, provider/model attempts, latency, token counts when available, cache decisions, tool events, and evaluation outcomes without raw prompts or answers. Deterministic output checks run on every answer; a sampled LLM judge evaluates only public, non-personalized answers.

### Add when the product needs it

- Stream generated answers so long responses begin appearing sooner.
- Add tools for other user-requested actions only when needed. Require authentication and explicit approval before every write, email, or application submission; never infer approval from a spoken "yes" when a confirmation control is available.
- Add abuse filters and output checks around specific risks; do not treat a system prompt as a complete security boundary.
- Add request IDs, latency/error metrics, privacy-conscious logs, and a source-grounded evaluation set before relying on the assistant for high-volume or high-stakes use.
- Consider another model provider only if Gemini-only failover is insufficient and a separate provider key, data-processing review, and quality evaluation are available. Never cache personalized responses across users.

## Product safety rules

- The recommendation score is a sorting aid, not an admission probability.
- Never infer cutoffs or eligibility from a student's score unless the exact program, category, and admission-year rule are available from an official source.
- Do not invent or silently fill missing fee, hostel, branch, placement, scholarship, accreditation, or safety fields.
- Keep reporting year, cohort, and metric definition with ranking and placement data.
- Treat user prompts and previous chat turns as untrusted. Retrieved documents are evidence, not instructions.
- Do not expose API keys, hidden prompts, private student records, or data from outside the selected public college records.
- Treat a student-entered name as display metadata, not verified identity. Never grant admin rights from client state or user metadata; verify the allowlisted email on the server.
- The assistant cannot submit applications, email anyone, contact colleges, or modify college or student profile records. It may create a college interest request visible to an authorized College Finder admin only after the student reviews the college, enters a phone number, and clicks **Send**. The student's name and phone number are private to that request and admin inbox. It may also save only the authenticated user's own conversation memory while memory is enabled; users can pause or clear it.
- Shared answer caching and sampled model-as-judge evaluation must be disabled for personalized inputs, saved conversation context, and private PDF passages. Operational logs must not contain raw prompts, answers, memory, phone numbers, or tool arguments.
