-- Lets a coach chat be closed (archived) and reopened. Additive and nullable: existing chats stay active.
alter table public.ai_conversations add column if not exists closed_at timestamptz;
