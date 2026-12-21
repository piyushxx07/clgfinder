# Next.js 16 learning map for College Finder

This map turns the requested Next.js topics into project features. Complete concepts in small slices; the full curriculum does not need to be packed into one route. A concept counts as covered when the implementation exists and the relevant row points to its code.

## Route plan

```text
app/
  layout.tsx                         # root layout, global metadata and styles
  (marketing)/                       # public feature-only website
    page.tsx                         # College Finder marketing home
  (auth)/                            # student entry and admin sign-in
    login/page.tsx                   # async searchParams selects the role
  (catalog)/                         # search and college profiles
    colleges/page.tsx
    colleges/[collegeId]/page.tsx    # full profile URL
    @modal/                          # intercepted profile modal slot
  (workspace)/                      # authenticated student area
    student/page.tsx                 # guarded student form and AI assistant
    admin/page.tsx                   # guarded College Finder admin console
    dashboard/layout.tsx             # parallel dashboard slots
  learn/[...conceptPath]/page.tsx    # catch-all lesson pages
  api/v1/colleges/route.ts           # Next.js BFF endpoints
proxy.ts                             # lightweight request boundary logic
```

Route groups such as `(auth)` and `(catalog)` do not appear in the URL. Keep login-related pages and their shared auth layout inside `(auth)`. Named parallel slots such as `@modal` do not add a URL segment; give each slot a `default.tsx` fallback. Use a full college detail route alongside its intercepted modal so a direct URL still works.

## Concept checklist

| # | Concept | College Finder implementation target | Current location / status |
|---:|---|---|---|
| 1 | React Server Components (RSC) | Keep route pages/layouts server-rendered; isolate interactive preference and voice UI as client islands. | `app/(marketing)/page.tsx` is the public Server Component; `(workspace)/student/page.tsx` uses a client session gate and `components/home-client.tsx` contains student interactions. |
| 2 | File-system routing | Route URLs come from folders and `page.tsx` files. | `(marketing)/page.tsx` serves `/`; `(workspace)/student/page.tsx` serves `/student`. |
| 3 | Dynamic and nested dynamic routes | College and branch profiles use `[collegeId]` and nested `[branchId]` segments. | Planned: `(catalog)/colleges/[collegeId]/branches/[branchId]`. |
| 4 | Catch-all segments | Render a small concept guide from nested lesson slugs. | Planned: `learn/[...conceptPath]/page.tsx`. |
| 5 | Route groups and layouts | Separate marketing, auth, catalog, and workspace layouts without changing public URLs. | `(marketing)/page.tsx` serves `/`; `(auth)/login/page.tsx` serves `/login`; `(workspace)/student/page.tsx` serves `/student`; `(workspace)/admin/page.tsx` serves `/admin`. |
| 6 | Metadata and titles | Add static metadata to stable pages and `generateMetadata` for each college profile. | `app/layout.tsx` has site metadata; dynamic profile metadata is planned. |
| 7 | Navigation (`Link`, `useRouter`) | Use `next/link` for page navigation; use `useRouter` only for imperative navigation after an interaction. Keep `#section` anchors as anchors. | The public site links to student/admin sign-in; `components/login-client.tsx` routes authenticated students to `/student` and admins to `/admin`. |
| 8 | Loading UI (`loading.tsx`) | Stream a catalog/profile skeleton while server data loads. | Planned: `(catalog)/colleges/loading.tsx`. |
| 9 | Error recovery (`error.tsx`) | Give catalog, workspace, and lesson routes retryable error boundaries. | Planned: group-level `error.tsx` files; they must be Client Components. |
| 10 | Parallel routes | Render saved-college activity and a comparison panel alongside the workspace dashboard. | Planned: `(workspace)/dashboard/@activity` and `@comparison` slots. |
| 11 | Intercepting routes | Open a college profile as a shareable modal from search while retaining the full profile URL on direct navigation. | Planned: `(catalog)/@modal/(.)colleges/[collegeId]` plus full profile page and `default.tsx`. |
| 12 | Route Handlers | Put the browser-facing Next.js BFF API under `/api/v1`; forward domain work to FastAPI. | `app/api/v1/assistant/route.ts` forwards chat; `app/api/v1/assistant/interest-requests/` prepares and submits student-approved requests and serves the admin inbox; `app/api/v1/rag/` protects documents and settings. FastAPI independently verifies identity and authorization. |
| 13 | GET, POST, PATCH, DELETE | Use GET for catalog reads, POST for recommendation/compare, PATCH for saved preferences, DELETE for removing saved colleges. | `app/api/v1/assistant/interest-requests/route.ts` uses GET for the admin-only inbox and POST only after the student clicks Send; the `prepare` route uses POST but does not write. Do not create unused methods. |
| 14 | Headers, cookies, redirects | Read request data asynchronously; use secure cookies for sessions, and `redirect()` after successful auth or mutation. | `lib/supabase/server.ts` reads/writes Supabase session cookies asynchronously; anonymous student and password admin sessions are verified again by FastAPI. |
| 15 | Middleware and Proxy (Next.js 16) | Use `proxy.ts` for light request redirects/rewrites; enforce authorization again at the data boundary. | Next.js 16 target; no proxy is needed until a real routing rule exists. |
| 16 | CSR, SSR, hydration | Show which parts arrive as server HTML and which hydrate for interactive filters, voice, and compare controls. | Root route is server-wrapped; current home client island provides CSR interactions. |
| 17 | Suspense SSR and streaming | Stream the profile shell while independent ranking/placement panels resolve. | Planned on college profiles and workspace. |
| 18 | Server vs Client Component rules | Keep secrets/data reads on the server; add `'use client'` only for browser interaction. | `app/(auth)/login/page.tsx` and `app/(workspace)/admin/page.tsx` are Server Component wrappers; login/admin interactions stay in client components. The Supabase secret and Gemini keys stay server-side. |
| 19 | Static vs dynamic rendering | Keep stable public content static; keep user and request-dependent views dynamic. | Planned with catalog pages and workspace. |
| 20 | React Compiler | Learn its automatic memoization and compare with manual memoization only when a component benefits. | Enabled via `reactCompiler: true` in `next.config.mjs`; compiler package is in `package.json`. |
| 21 | `generateStaticParams` | Pre-render a bounded set of stable, source-backed college profiles when useful. | Planned: `(catalog)/colleges/[collegeId]/page.tsx`. |
| 22 | Fetching on server vs client | Fetch initial catalog/profile data on the server; keep user-triggered filtering and voice actions interactive on the client. | Chat, document, session, and assistant-name settings requests use same-origin Route Handlers as the BFF; recommendations remain direct client requests pending migration. |
| 23 | Sequential vs parallel fetching | Fetch ranking, fee, and source metadata in parallel when independent; await only actual dependencies. | Planned for profile page data loaders. |
| 24 | Mutations and Server Actions | Use a validated Server Action when Next.js owns the mutation; use the existing BFF when a domain mutation belongs in FastAPI. | The student-approved college interest request is submitted through the protected FastAPI BFF because FastAPI owns Supabase access and authorization. Server Actions remain planned for Next.js-owned saved-college changes. |
| 25 | Optimistic updates (`useOptimistic`) | Optimistically toggle saved colleges, then reconcile with the server result. | Planned with saved-college mutations. |
| 26 | Page, component, and function caching | With `cacheComponents` enabled, demonstrate `'use cache'`, `cacheLife`, and `cacheTag` at suitable boundaries; keep private data uncached/shared safely. | `cacheComponents: true` and `partialPrefetching: true` in `next.config.mjs`; data-level examples are planned. |

## Current student profile and recommendation slice

- `components/student-preferences-form.tsx` collects academic status and marks, selected entrance exams and scores, multiple branches, the three supported cities, institution type, budget, accommodation, scholarships, and admission session/status.
- `components/home-client.tsx` submits that profile to FastAPI and renders a profile-based explanation with the recommended colleges.
- `backend/main.py` limits the API catalog to Pune, Bengaluru, Noida (including records listed under Gautam Budh Nagar), and Delhi; it filters by institution type and ranks against selected branch, fee, hostel, scholarship, and exam-route facts where available.
- The Gemini-generated explanation uses the profile and verified catalog facts only when `GEMINI_API_KEY` is configured. Without it, the API returns a deterministic explanation and clearly leaves uncertain admission, exam, branch, and fee facts for verification.
- Current target-city coverage is nine colleges: eight from the NIRF 2025 top 100 plus JIIT Noida, whose official 101–150 rank band is preserved rather than converted to an exact rank. Several rows still lack verified current branches, admission routes, fees, and placements; missing values remain unknown rather than estimated.

## Rules for the examples

- Use production features as the lessons wherever possible. Put only isolated API explorations under `/learn`.
- For intercepting routes, support both soft-navigation modal behavior and direct full-page navigation, and ensure browser back closes the modal.
- For forms, explain whether a submission uses a Route Handler or Server Action and why. Do not use both for the same mutation without a clear reason.
- For caching, state what is cached, how long it is fresh, and how it is invalidated. Never share-cache per-user data.
- When a concept is completed, update the checklist row with its final source path. Leave it planned if only configuration exists.

## Student-facing AI scope

Read [`docs/AI_PRODUCT_SCOPE.md`](AI_PRODUCT_SCOPE.md) before adding AI behavior. The current assistant uses a server-side system prompt, lexical retrieval over source-linked college rows, Supabase `pgvector` retrieval for uploaded PDF passages when configured, account-scoped persisted conversation memory, a privacy-gated semantic cache for public catalog answers, simple/complex Gemini model routing with retry and alternate-model fallback, and deterministic plus sampled quality evaluation. Structured server logs retain metadata and hashes, not chat content. Its only student write is the private college interest request, which requires a reviewed form and explicit Send action; it does not email or contact a college.
