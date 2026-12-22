# Deploy College Finder to Cloudflare Workers

The frontend is a Next.js 16 App Router application. This existing app uses Cloudflare's documented OpenNext adapter; Cloudflare currently recommends vinext for new Next.js projects and documents OpenNext for maintaining existing ones. The Python FastAPI service is not deployed by this Worker and must remain on a Python-capable host.

## One-time setup for automatic deployments

The repository includes a Render Blueprint for FastAPI and a GitHub Actions workflow for the Worker. After setup, pushes to `main` deploy the API through Render and the frontend through Cloudflare.

1. In Render, create a new Blueprint from this GitHub repository and use `render.yaml`. Set the requested backend environment values in Render; never commit them. Render will provide an HTTPS URL for `college-finder-api`.
2. In GitHub, add these Actions **variables** for the repository:

   - `NEXT_PUBLIC_API_URL`: the Render API URL, for example `https://college-finder-api.onrender.com`.
   - `NEXT_PUBLIC_SUPABASE_URL`: the Supabase project URL.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the Supabase publishable key.

   Add these Actions **secrets**:

   - `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with permission to deploy Workers.
   - `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID.

3. In Cloudflare, enable the `college-finder` Worker `workers.dev` domain. In Worker **Settings → Variables and Secrets**, add the three `NEXT_PUBLIC_...` values so server Route Handlers can read them at runtime. The workflow preserves existing Worker variables. The frontend values are also injected during the build; changing them requires a new deployment.
4. After the first Worker deployment, copy its `https://...workers.dev` URL into Render as `FRONTEND_ORIGIN`. This permits browser-origin requests from the production frontend.
5. Apply any pending SQL migrations in Supabase. Keep `GEMINI_API_KEY`, `DEEPGRAM_API_KEY`, and `SUPABASE_SECRET_KEY` only in Render, never in GitHub variables or the Worker.

The workflow deliberately fails instead of deploying if the API URL is missing or points at localhost. Do not share deployment tokens or backend secrets in chat.

## Local Worker preview

Install dependencies and run the adapter's Worker-runtime preview:

```sh
npm ci
npm run preview
```

For local preview, keep the frontend values in `.env.local`. Create a local `.dev.vars` containing `NEXTJS_ENV=development` so the Worker preview loads the development environment. `.dev.vars` is ignored by Git.

## Deploy manually from the command line

For a manual Cloudflare deployment instead of GitHub Actions, authenticate Wrangler and set the three frontend environment values before building:

```sh
npx wrangler login
npm run deploy
```

`npm run deploy` runs the OpenNext build and deploy commands, preserving variables already configured in the Cloudflare dashboard.

This CLI workflow does not require changing Cloudflare’s dashboard Build or Deploy commands. Use `npm run deploy` for this OpenNext app; `npm run build` alone only creates the standard Next.js build and is not the Worker deployment command.

The repository includes `wrangler.jsonc` and `open-next.config.ts`. The Worker uses the Node.js compatibility flag, serves OpenNext's generated assets, and applies immutable caching to Next.js static chunks. `npm run cf-typegen` is available if Cloudflare bindings are added later.

## Official references

- [Cloudflare: OpenNext adapter](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)
- [OpenNext: Cloudflare setup](https://opennext.js.org/cloudflare/get-started)
- [OpenNext: Environment variables](https://opennext.js.org/cloudflare/howtos/env-vars)
