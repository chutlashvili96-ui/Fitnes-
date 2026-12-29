# FORM AI

FORM AI is a Next.js App Router foundation for personal training, nutrition, progress, and coaching. The current first stage provides a responsive product shell, secure Supabase client helpers, the initial database schema/RLS, and a server-only Gemini coach endpoint.

## Requirements

- Node.js 20.9 or newer
- A Supabase project
- A Gemini API key for coach responses

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set the values in `.env.local` before connecting user accounts or requesting AI responses. Never add real secrets to `.env.example` or commit `.env.local`.

## Languages

The interface supports English (default), Georgian, and German. The language selector is available on the dashboard and sign-in screen. The selected language is saved in the browser and, for signed-in users, in Supabase preferences.

## Supabase

1. Create a Supabase project.
2. Copy the project URL and anon key into `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Apply `supabase/migrations/202612290001_initial_schema.sql` using the Supabase SQL editor or Supabase CLI.
4. Email/password sign-in must be enabled in Supabase Auth. Configure the production site URL and add `https://YOUR-DOMAIN/auth/callback` to the allowed redirect URLs so email confirmation can establish a session.
5. The migration creates a private `progress-photos` bucket and owner-only database/storage policies. Keep the service role key server-only.

## Gemini

Create an API key in Google AI Studio and set `GEMINI_API_KEY` only in server environment variables. `GEMINI_MODEL` defaults to `gemini-3.8-flash`. FORM AI calls the model through server routes and validates requests/responses with Zod. The model is configurable for future provider/model changes.

## Commands

- `npm run dev` starts the local app.
- `npm run typecheck` checks TypeScript.
- `npm run lint` runs ESLint.
- `npm run build` creates a production build.

## Vercel deployment

Import the repository into Vercel and set the same environment variables in project settings. Apply the Supabase migration before enabling the production app. Add the Vercel URL to Supabase Auth redirect settings. Do not expose service-role or Gemini secrets with a `NEXT_PUBLIC_` prefix.

## Current scope

The initial UI intentionally displays empty states until real user records exist. Workout generation, food logging/scanning, analytics, persisted AI conversation history, account screens, and the complete onboarding flow are subsequent product stages; no sample health values are shown as real data.
