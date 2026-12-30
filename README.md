# FORM AI

FORM AI is a Next.js App Router fitness and nutrition application with private Supabase data, Georgian/English/German UI, meal analysis and search, workout sessions, water tracking, progress logs, and a server-side Gemini coach.

## Requirements

- Node.js 20.9 or newer
- A Supabase project
- A Gemini API key for coach responses
- A USDA FoodData Central API key for food search

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set the values in `.env.local` before connecting user accounts or requesting AI responses. Set `USDA_FDC_API_KEY` to a data.gov key. Never add real secrets to `.env.example` or commit `.env.local`.

## Languages

The interface supports English (default), Georgian, and German. The language selector is available on the dashboard and sign-in screen. The selected language is saved in the browser and, for signed-in users, in Supabase preferences.

## Nutrition estimate

For adult profiles with height, weight, and a supported sex value, BMR uses Mifflin–St Jeor. TDEE uses the selected activity level. Fat-loss targets use an approximate 15% deficit, muscle-gain targets an approximate 8% surplus, and maintenance/recomposition use estimated maintenance. Protein uses 1.6 g/kg for general fitness/strength and 1.8 g/kg for fat loss/muscle gain/recomposition; fat is estimated at 25% of calories and carbohydrates fill the remainder. The app withholds calorie targets for users under 18 or when required details are missing. Water guidance is a rough 35 ml/kg estimate. These are general estimates, not medical advice.

## Supabase

1. Create a Supabase project.
2. Copy the project URL and anon key into `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Apply the migrations in order using the Supabase SQL editor or Supabase CLI: `202612290001_initial_schema.sql`, then `202612290002_recovery_and_effort.sql`, then `202612300003_supersets_and_set_names.sql`. They are additive and safe to rerun; they do not delete existing profile rows. The second migration adds private recovery check-ins and optional effort ratings for logged sets.
4. Email/password sign-in must be enabled in Supabase Auth. Configure the production site URL and add `https://YOUR-DOMAIN/auth/callback` to the allowed redirect URLs so email confirmation can establish a session.
5. The migration creates a private `progress-photos` bucket and owner-only database/storage policies. Keep the service role key server-only; this app does not need it for its user-owned requests.

## Gemini

Create an API key in Google AI Studio and set `GEMINI_API_KEY` only in server environment variables. The server pins Gemini requests to model ID `gemini-3.8-flash`. It uses Gemini for consent-gated food photo/text estimates, workout drafts, and the persisted personal coach; Zod validates structured output. Food estimates are labeled and editable before saving.

## Food search

Food search uses the USDA FoodData Central API from a server route. Set `USDA_FDC_API_KEY` in local/Vercel server environment variables. USDA results show FoodData Central as their source; serving basis can vary by data type, so review the displayed serving before saving.

## Commands

- `npm run dev` starts the local app.
- `npm run typecheck` checks TypeScript.
- `npm run lint` runs ESLint.
- `npm run build` creates a production build.

## Vercel deployment

Import the repository into Vercel and set the same environment variables in project settings. Apply the Supabase migration before enabling the production app. Add the Vercel URL to Supabase Auth redirect settings. Do not expose service-role or Gemini secrets with a `NEXT_PUBLIC_` prefix.

## Current scope

The app supports user-created workouts, a categorized exercise library, AI workout drafts using saved profile and recovery context, session/set logging, rest timing, previous-session comparisons, cautious overload suggestions after the user reports manageable effort, and history. Recovery check-ins track user-reported fatigue, soreness, sleep, and pain. The AI coach can use those records and avoids recommending training through reported pain. For workout requests, the coach can return a validated structured draft that the user may save to workouts. Existing saved workout plans still do not have an edit-in-place flow. Progress includes weight charting, 7/30-day recorded-weight changes, private photos, and before/after comparison; it does not estimate body fat from photos. The live Supabase project cannot be verified from the repository alone, so run the second migration and confirm environment variables in the Supabase/Vercel dashboards.
