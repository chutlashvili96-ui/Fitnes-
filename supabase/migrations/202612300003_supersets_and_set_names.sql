-- Additive only: two nullable columns, a backfill of the new one, and a trigger.
alter table public.workout_exercises add column if not exists superset_group smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'workout_exercises_superset_group_check') then
    alter table public.workout_exercises add constraint workout_exercises_superset_group_check
      check (superset_group is null or superset_group between 1 and 3);
  end if;
end $$;

-- Sets keep their exercise name even after the plan is edited or deleted.
alter table public.workout_sets add column if not exists exercise_name text;

update public.workout_sets as s set exercise_name = e.exercise_name
from public.workout_exercises as e
where s.workout_exercise_id = e.id and s.user_id = e.user_id and s.exercise_name is null;

create or replace function public.set_workout_set_exercise_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  select e.exercise_name into new.exercise_name
  from public.workout_exercises as e
  where e.id = new.workout_exercise_id and e.user_id = new.user_id;
  return new;
end $$;

drop trigger if exists workout_sets_exercise_name on public.workout_sets;
create trigger workout_sets_exercise_name before insert on public.workout_sets
  for each row execute function public.set_workout_set_exercise_name();
