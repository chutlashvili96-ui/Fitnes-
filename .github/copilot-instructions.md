# Copilot instructions

## Product and architecture
- FORM AI is a Next.js 15 App Router fitness/nutrition app. The dashboard is a client-side section shell in `src/app/page.tsx`; reusable feature UI lives in `src/components/sections/` and `src/components/dashboard/`.
- Browser actions call same-origin route handlers under `src/app/api/`. Keep provider credentials and data aggregation server-side; the browser Supabase client is for auth/preferences and user-scoped storage, not secrets.
- Supabase is the system of record. Tables are user-scoped with RLS; server handlers use the public anon key plus the authenticated cookie session, and must filter records by the verified `user.id` even with RLS enabled. See `src/lib/supabase/server.ts`, `src/middleware.ts`, and `supabase/migrations/202612290001_initial_schema.sql`.
- Feature flow examples: `workout-section.tsx` → `/api/workouts*` and `/api/workout-sessions*`; `nutrition-section.tsx` → `/api/nutrition*`; recovery check-ins → `/api/recovery`; the dashboard refreshes on the `formai:data-change` window event.
- External services are isolated behind server routes/helpers: Gemini in `src/lib/ai/gemini.ts` (structured output), USDA FoodData Central in `/api/nutrition/search`. Do not expose `GEMINI_API_KEY`, `USDA_FDC_API_KEY`, or service-role credentials to client code.

## Implementation patterns
- API handlers create the authenticated client with `createSupabaseServerClient()`, call `auth.getUser()`, validate request bodies with Zod, return `Response.json(...)` with explicit status codes, and use generic client-facing errors for unexpected failures. Follow nearby route handlers for table-specific behavior.
- AI routes require saved `ai_data_consent_at`, consume `consume_ai_request_limit`, request structured Gemini output, and validate it again with Zod before returning or persisting. AI-generated meals/workouts are estimates or drafts, not silently saved facts.
- Add database changes as ordered, additive, rerunnable SQL migrations in `supabase/migrations/`; enable RLS and add owner policies for user data. Preserve existing user rows and storage privacy. Update route/UI assumptions when changing schema.
- UI is React client components using TypeScript, Tailwind utilities plus global design CSS (`src/app/globals.css`, `design-system.css`, `i18n.css`). Use `@/*` aliases for `src/*` imports.
- All visible UI copy goes through `useLanguage()` / `t(key)` and `src/lib/i18n.ts`; supported locales are `en`, `ka`, `de`. Add keys in all locale maps (English is fallback) and keep the document language synchronized.
- Use `localDateString` and `localDayBounds` from `src/lib/local-date.ts` for local calendar-day filtering. Avoid UTC `toISOString().slice(0, 10)` for UI date boundaries.

## Data, privacy, and safety
- Migrations in README order are `202612290001_initial_schema.sql`, then `202612290002_recovery_and_effort.sql`; the latter adds recovery logs and optional set effort ratings.
- Keep profile, nutrition, recovery, workout, progress, and photo data private. Progress photos use the private `progress-photos` bucket with UID-prefixed paths and storage policies.
- Nutrition targets and AI meal nutrition are estimates; preserve their labels and disclaimers. Recovery/pain is user-reported, not a diagnosis; do not make medical claims or suggest training through reported pain.

## Developer workflow
- Requirements and environment: Node.js 20.9+, `cp .env.example .env.local`, configure Supabase URL/anon key, `GEMINI_API_KEY`, and `USDA_FDC_API_KEY` as needed. Never commit `.env.local` or real credentials.
- Run `npm run dev` for local development, `npm run typecheck` for TypeScript, `npm run lint` for ESLint, and `npm run build` for production validation. There is no test script configured in `package.json`.
- Supabase Auth email/password and callback redirect URLs must be configured in the Supabase dashboard; apply both migrations before exercising persistence. See `README.md` for deployment and provider setup.
