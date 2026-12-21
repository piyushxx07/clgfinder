# College Finder engineering instructions

## Stack and direction

- This project uses **Next.js 16 App Router**, React 19, TypeScript, and Python FastAPI. The Next.js frontend is the primary UI; FastAPI remains the recommendation and AI service.
- Use the App Router only. Do not add a `pages/` router.
- App Router route pages and layouts should be React Server Components by default. Put `'use client'` only on components that need state, event handlers, effects, browser APIs, or client hooks. Keep client components as small and close to the interaction as practical.
- Use current Next.js 16 conventions: `proxy.ts` instead of the deprecated `middleware.ts`; async `params`, `searchParams`, `cookies()`, and `headers()`; ESLint CLI instead of `next lint`.
- Node.js 20.9 or newer is required by Next.js 16.
- Keep API keys and database secrets on the server. Never expose them through `NEXT_PUBLIC_*` variables.

## Route and file organization

- Organize routes by responsibility with route groups. Parentheses do not appear in URLs:
  - `app/(marketing)/` for landing and informational pages.
  - `app/(auth)/` for sign-in, sign-up, and password recovery pages and their shared layout.
  - `app/(catalog)/` for college discovery, filters, and college profiles.
  - `app/(workspace)/` for a student's saved colleges, comparisons, and preferences.
- Keep authentication UI and its shared layout in `(auth)`; do not create a flat `app/auth/` tree unless the URL must literally contain `/auth`.
- Use dynamic segments for real resources, for example `colleges/[collegeId]`. Use nested segments for subresources, for example `colleges/[collegeId]/branches/[branchId]`.
- Reserve catch-all segments for the learning guide or genuinely hierarchical filters; don't use them in place of a clear resource route.
- Put Next.js Route Handlers under `app/api/v1/.../route.ts`. Use them as a same-origin backend-for-frontend that validates requests and calls FastAPI. Keep recommendation and Gemini business logic in Python unless a feature specifically needs Next.js server behavior.
- Keep shared UI in `components/`, domain types and data access in `lib/`, and Python service code in `backend/`.

## Next.js learning map

Read and maintain [`docs/NEXTJS_LEARNING_MAP.md`](docs/NEXTJS_LEARNING_MAP.md). The user's 26 Next.js concepts are the curriculum for this project. Add each concept through a useful College Finder feature or a clearly labeled learning example. Do not insert parallel routes, intercepting routes, catch-all routes, Server Actions, or caching directives into unrelated production flows just to check a box.

When implementing one of the concepts:

1. Prefer the App Router convention over a custom implementation.
2. Preserve URLs, loading states, error recovery, and browser back/forward behavior.
3. Add the file(s) in the mapped route group and update the learning map with the code location and a short explanation.
4. Explain the server/client boundary and the rendering or cache behavior in the code or learning page.

For AI work, also read and maintain `docs/AI_PRODUCT_SCOPE.md`. College Finder is for students and parents choosing colleges; do not copy company-only employee, HR, or payroll workflows into the product. Ground college-specific answers in catalog facts and source links, identify missing values, and never present heuristic fit as an admission chance. Do not add external tools or write actions until authentication, authorization, and explicit user approval are in place.

## Rendering, data, and security rules

- Use Server Components for catalog reads and initial page data. Use Client Components for preference controls, voice APIs, optimistic interactions, and browser navigation state.
- Fetch independent data in parallel with `Promise.all`; make dependencies explicit when fetches must be sequential. Avoid waterfalls caused only by component nesting.
- Use `generateStaticParams` only for stable, source-backed college slugs. Make source year and revalidation behavior visible for data that changes each admissions year.
- `cacheComponents` and React Compiler are enabled in `next.config.mjs`. Use `'use cache'`, `cacheLife`, and `cacheTag` deliberately. Never put user-specific data, auth state, or private conversations in a shared cache.
- Use Server Actions for first-party form mutations such as saving/removing a college when the Next.js server can own the mutation. Validate authorization inside the action; a hidden button or `proxy.ts` check is not authorization.
- Use `proxy.ts` for lightweight request redirects or request shaping, not as the only authentication or authorization check. Verify access again in Server Components, Route Handlers, and Server Actions that read or mutate protected data.
- Route Handlers must validate inputs, return appropriate HTTP status codes, avoid leaking provider keys, and handle upstream FastAPI/Gemini errors. Implement only the HTTP methods a resource needs.
- Keep the college data's source URLs, academic year, and uncertainty attached to the values. AI comparison must not turn missing data into claims.

## Learning quality

- Prefer readable examples over clever abstractions. Explain new Next.js behavior in plain comments or in the learning guide.
- Keep Next.js 16-specific code consistent with the official version 16 docs. If a concept or API changes, update this file and the learning map.
- Do not claim a concept is implemented merely because a dependency or config flag exists; point to the route or component that demonstrates it.

## Interview-ready change summaries

- After each implementation task, summarize every changed project file with its relevant 1-based line number(s), what changed, and why.
- Explain the key logic in plain language suitable for discussing the project in an interview, and report the validation run and its result.
- Use the final post-edit line numbers so the user can navigate directly to the implementation.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
