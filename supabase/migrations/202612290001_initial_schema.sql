create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  birth_date date,
  age smallint check (age between 13 and 110),
  sex text check (sex in ('female','male','intersex','prefer_not_to_say')),
  height_cm numeric(5,2) check (height_cm between 80 and 250),
  current_weight_kg numeric(5,2) check (current_weight_kg between 25 and 400),
  target_weight_kg numeric(5,2) check (target_weight_kg between 25 and 400),
  goal text check (goal in ('fat_loss','muscle_gain','recomposition','weight_maintenance','general_fitness','strength')),
  experience text,
  activity_level text not null default 'moderate' check (activity_level in ('sedentary','light','moderate','active','very_active')),
  training_days smallint check (training_days between 1 and 7),
  training_location text,
  equipment text[] not null default '{}',
  preferred_exercises text[] not null default '{}',
  disliked_exercises text[] not null default '{}',
  injuries text[] not null default '{}',
  limitations text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep an existing profile table and its rows; add columns used by this app when missing.
alter table public.profiles
  add column if not exists display_name text,
  add column if not exists birth_date date,
  add column if not exists age smallint,
  add column if not exists sex text,
  add column if not exists height_cm numeric(5,2),
  add column if not exists current_weight_kg numeric(5,2),
  add column if not exists target_weight_kg numeric(5,2),
  add column if not exists goal text,
  add column if not exists experience text,
  add column if not exists activity_level text not null default 'moderate',
  add column if not exists training_days smallint,
  add column if not exists training_location text,
  add column if not exists equipment text[] not null default '{}',
  add column if not exists preferred_exercises text[] not null default '{}',
  add column if not exists disliked_exercises text[] not null default '{}',
  add column if not exists injuries text[] not null default '{}',
  add column if not exists limitations text[] not null default '{}',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
alter table public.profiles drop constraint if exists profiles_goal_check;
alter table public.profiles add constraint profiles_goal_check check (goal is null or goal in ('fat_loss','muscle_gain','recomposition','weight_maintenance','general_fitness','strength'));

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  language text not null default 'en' check (language in ('en','ka','de')),
  theme text not null default 'system' check (theme in ('light','dark','system')),
  dietary_preferences text[] not null default '{}',
  allergies text[] not null default '{}',
  food_restrictions text[] not null default '{}',
  disliked_foods text[] not null default '{}',
  meals_per_day smallint check (meals_per_day between 1 and 8),
  food_budget numeric(10,2),
  calorie_mode text check (calorie_mode in ('deficit','maintenance','surplus','recomposition')),
  ai_data_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.user_preferences
  add column if not exists language text not null default 'en',
  add column if not exists theme text not null default 'system',
  add column if not exists dietary_preferences text[] not null default '{}',
  add column if not exists allergies text[] not null default '{}',
  add column if not exists food_restrictions text[] not null default '{}',
  add column if not exists disliked_foods text[] not null default '{}',
  add column if not exists meals_per_day smallint,
  add column if not exists food_budget numeric(10,2),
  add column if not exists calorie_mode text,
  add column if not exists ai_data_consent_at timestamptz,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, goal text, status text not null default 'active' check (status in ('active','archived')),
  generated_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.workout_plans(id) on delete set null, title text not null,
  scheduled_for date, notes text, created_at timestamptz not null default now()
);
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  name text not null, description text, muscle_groups text[] not null default '{}', equipment text[] not null default '{}',
  difficulty text, is_custom boolean not null default false, created_at timestamptz not null default now()
);
create unique index if not exists exercises_public_name_idx on public.exercises (lower(name)) where user_id is null;
insert into public.exercises (user_id,name,description,muscle_groups,equipment,difficulty,is_custom) values
  (null,'Barbell bench press','Lie on a flat bench, lower the bar with control to the mid chest, then press upward.','{Chest}','{Barbell,Bench}','intermediate',false),
  (null,'Push-up','Keep a straight body line, lower chest toward the floor, then push away.','{Chest,Triceps,Core}','{Bodyweight}','beginner',false),
  (null,'Incline dumbbell press','Press dumbbells from an inclined bench with wrists stacked above elbows.','{Chest,Shoulders,Triceps}','{Dumbbells,Incline bench}','beginner',false),
  (null,'Lat pulldown','Pull the bar toward the upper chest while keeping the torso stable.','{Back,Biceps}','{Cable,Lat pulldown machine}','beginner',false),
  (null,'Seated cable row','Pull the handle toward the torso without rounding the lower back.','{Back,Biceps}','{Cable}','beginner',false),
  (null,'One-arm dumbbell row','Brace on a bench and pull the dumbbell toward the hip with a neutral spine.','{Back,Biceps}','{Dumbbells,Bench}','beginner',false),
  (null,'Dumbbell shoulder press','Press from shoulder height while keeping ribs controlled and wrists neutral.','{Shoulders,Triceps}','{Dumbbells}','beginner',false),
  (null,'Lateral raise','Raise light dumbbells out to the sides with a soft elbow bend.','{Shoulders}','{Dumbbells}','beginner',false),
  (null,'Dumbbell curl','Curl without swinging the torso and lower the weight under control.','{Biceps}','{Dumbbells}','beginner',false),
  (null,'Hammer curl','Keep palms facing inward and curl without moving the upper arms.','{Biceps,Forearms}','{Dumbbells}','beginner',false),
  (null,'Cable triceps pressdown','Keep elbows close to the body and extend the arms without leaning.','{Triceps}','{Cable}','beginner',false),
  (null,'Overhead triceps extension','Brace the torso and extend the elbows while keeping upper arms steady.','{Triceps}','{Dumbbell}','beginner',false),
  (null,'Goblet squat','Hold a weight at chest height, sit between the hips, and stand with a steady torso.','{Legs,Glutes,Core}','{Dumbbell,Kettlebell}','beginner',false),
  (null,'Barbell back squat','Brace, sit down between the hips, and keep the whole foot planted.','{Legs,Glutes,Core}','{Barbell,Rack}','intermediate',false),
  (null,'Romanian deadlift','Hinge at the hips with a neutral back and lower the weight close to the legs.','{Hamstrings,Glutes,Back}','{Barbell,Dumbbells}','intermediate',false),
  (null,'Walking lunge','Step forward, lower with control, and keep the front knee tracking over the foot.','{Legs,Glutes}','{Bodyweight,Dumbbells}','beginner',false),
  (null,'Hip thrust','Brace the torso, drive through the feet, and pause at the top without overextending.','{Glutes,Hamstrings}','{Bench,Barbell}','beginner',false),
  (null,'Glute bridge','Press through the feet and lift the hips while keeping the ribs down.','{Glutes,Core}','{Bodyweight}','beginner',false),
  (null,'Plank','Brace the trunk and maintain a straight line from shoulders to heels.','{Core,Shoulders}','{Bodyweight}','beginner',false),
  (null,'Dead bug','Keep the lower back gently against the floor while extending opposite arm and leg.','{Core}','{Bodyweight}','beginner',false),
  (null,'Treadmill walk','Walk at a pace that allows controlled breathing and stable posture.','{Cardio,Legs}','{Treadmill}','beginner',false),
  (null,'Stationary cycling','Pedal at a sustainable cadence with the seat adjusted for a slight knee bend.','{Cardio,Legs}','{Stationary bike}','beginner',false)
on conflict (lower(name)) where user_id is null do nothing;
create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null, exercise_name text not null,
  sort_order smallint not null default 0, target_sets smallint, target_reps text, rest_seconds smallint,
  technique text, created_at timestamptz not null default now()
);
create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  workout_id uuid references public.workouts(id) on delete set null, started_at timestamptz not null default now(),
  completed_at timestamptz, notes text
);
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  workout_exercise_id uuid references public.workout_exercises(id) on delete set null,
  set_number smallint not null, reps smallint, weight_kg numeric(7,2), completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.food_items (
  id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
  name text not null, source text not null default 'custom', external_id text,
  serving_g numeric(8,2), calories numeric(8,2), protein_g numeric(8,2), carbs_g numeric(8,2), fat_g numeric(8,2),
  is_estimate boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, eaten_at timestamptz, is_favorite boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.meal_items (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  meal_id uuid not null references public.meals(id) on delete cascade, food_item_id uuid references public.food_items(id) on delete set null,
  food_name text not null, quantity_g numeric(8,2), calories numeric(8,2), protein_g numeric(8,2), carbs_g numeric(8,2), fat_g numeric(8,2),
  is_estimate boolean not null default false, source text not null default 'manual_estimate', created_at timestamptz not null default now()
);
alter table public.meal_items add column if not exists source text not null default 'manual_estimate';
create table if not exists public.nutrition_logs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  logged_on date not null default current_date, calorie_target numeric(8,2), protein_target_g numeric(8,2), carbs_target_g numeric(8,2), fat_target_g numeric(8,2),
  created_at timestamptz not null default now(), unique(user_id, logged_on)
);
create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_ml integer not null check (amount_ml between 50 and 2000),
  logged_on date not null default current_date,
  created_at timestamptz not null default now()
);
create table if not exists public.progress_entries (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  measured_at date not null default current_date, weight_kg numeric(6,2), chest_cm numeric(6,2), waist_cm numeric(6,2), hips_cm numeric(6,2), arms_cm numeric(6,2), thighs_cm numeric(6,2), notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null, taken_at date not null default current_date, label text, created_at timestamptz not null default now()
);
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')), content text not null,
  context_labels text[] not null default '{}', created_at timestamptz not null default now()
);
create table if not exists public.ai_request_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0
);

create index if not exists workouts_user_schedule_idx on public.workouts(user_id, scheduled_for);
create index if not exists sessions_user_started_idx on public.workout_sessions(user_id, started_at desc);
create index if not exists workout_sets_session_idx on public.workout_sets(session_id, set_number);
create index if not exists meals_user_eaten_idx on public.meals(user_id, eaten_at desc);
create index if not exists water_logs_user_day_idx on public.water_logs(user_id, logged_on desc);
create index if not exists nutrition_logs_user_day_idx on public.nutrition_logs(user_id, logged_on desc);
create index if not exists progress_entries_user_date_idx on public.progress_entries(user_id, measured_at desc);
create index if not exists ai_messages_conversation_idx on public.ai_messages(conversation_id, created_at);
create index if not exists ai_conversations_user_updated_idx on public.ai_conversations(user_id, updated_at desc);

-- RLS is enabled for every table. Owners can only access rows carrying their auth UID.
do $$ declare t text; begin
  foreach t in array array['profiles','user_preferences','workout_plans','workouts','exercises','workout_exercises','workout_sessions','workout_sets','food_items','meals','meal_items','nutrition_logs','water_logs','progress_entries','progress_photos','ai_conversations','ai_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    if t = 'profiles' then
      if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'profile_owner') then
        execute 'create policy profile_owner on public.profiles for all using (id = auth.uid()) with check (id = auth.uid())';
      end if;
    elsif t = 'user_preferences' then
      if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'preferences_owner') then
        execute 'create policy preferences_owner on public.user_preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid())';
      end if;
    elsif not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_owner') then
      execute format('create policy %I on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_owner', t);
    end if;
  end loop;
end $$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'exercises' and policyname = 'exercises_public_read') then
    execute 'create policy exercises_public_read on public.exercises for select using (user_id is null)';
  end if;
end $$;

alter table public.ai_request_limits enable row level security;
create or replace function public.consume_ai_request_limit() returns boolean
language plpgsql security definer set search_path = '' as $$
declare current_user_id uuid := auth.uid();
declare allowed boolean;
begin
  if current_user_id is null then return false; end if;
  insert into public.ai_request_limits(user_id, window_started_at, request_count)
    values (current_user_id, now(), 1)
  on conflict (user_id) do update set
    window_started_at = case when public.ai_request_limits.window_started_at < now() - interval '1 hour' then now() else public.ai_request_limits.window_started_at end,
    request_count = case when public.ai_request_limits.window_started_at < now() - interval '1 hour' then 1 else public.ai_request_limits.request_count + 1 end
  returning request_count <= 20 into allowed;
  return allowed;
end $$;
revoke all on function public.consume_ai_request_limit() from public;
grant execute on function public.consume_ai_request_limit() to authenticated;

-- Private bucket for user progress photos; storage object names must begin with the owner's UID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'progress_photo_read_own') then
    execute 'create policy progress_photo_read_own on storage.objects for select to authenticated using (bucket_id = ''progress-photos'' and (storage.foldername(name))[1] = auth.uid()::text)';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'progress_photo_insert_own') then
    execute 'create policy progress_photo_insert_own on storage.objects for insert to authenticated with check (bucket_id = ''progress-photos'' and (storage.foldername(name))[1] = auth.uid()::text)';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'progress_photo_delete_own') then
    execute 'create policy progress_photo_delete_own on storage.objects for delete to authenticated using (bucket_id = ''progress-photos'' and (storage.foldername(name))[1] = auth.uid()::text)';
  end if;
end $$;
