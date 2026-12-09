# RouteSync Web

RouteSync Web is the transport administration console for the RouteSync Android app. Both clients use the same RouteSync API, with Supabase as the durable workspace store.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and configure the Supabase URL, publishable key, and server-only secret key.
3. Run the schema migration in `supabase/migrations/20261209160000_routesync_shared_schema.sql` in the Supabase SQL Editor.
4. Start the app with `npm run dev`.

The Supabase secret key must stay server-side. Never add it to the Android app, a `VITE_` variable, or a committed file.

## Vercel deployment

Deploy this repository as a Vite project. Vercel serves the static frontend; `vercel.json` rewrites every `/api/*` request to the shared Node function in `api/index.ts`, which forwards the original path and query to Express.

Configure these Vercel environment variables for every deployment environment:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (server-side only; use the rotated key)

Run the schema migration before using the deployed API. The API intentionally fails to initialize if required Supabase settings or the workspace table are missing; it does not fall back to process-local data on Vercel.

## Android app connection

Set `ROUTESYNC_API_BASE_URL` in the Android app's local `.env` to the production Vercel origin, then rebuild the app. Do not put Supabase secret keys in the Android project. The Android app authenticates through the RouteSync API and reads/writes the same workspace as the web console.
