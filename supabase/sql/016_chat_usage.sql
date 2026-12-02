-- Per-user daily message counter for the AI assistant (issue #37).
-- Every chat message costs real money (Anthropic API usage), so the
-- chat-assistant edge function checks and increments this before calling
-- Claude, and refuses once a user's count for today reaches its limit.
-- One row per user per day.
create table if not exists public.chat_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  message_count integer not null default 0,
  primary key (user_id, day)
);

alter table public.chat_usage enable row level security;

-- The edge function always acts as the calling user (forwards their JWT,
-- never the service role key - see chat-assistant/index.ts), so it needs
-- its own ordinary user-level policies here, same as every other table.
create policy "Users can view their own chat usage" on public.chat_usage
  for select using (auth.uid() = user_id);

create policy "Users can insert their own chat usage" on public.chat_usage
  for insert with check (auth.uid() = user_id);

create policy "Users can update their own chat usage" on public.chat_usage
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- "Insert or bump" the caller's own row for `p_day` and return the new
-- count, in one round trip and atomically - a plain select-then-upsert from
-- the edge function would let two concurrent messages both read the same
-- count and under-count each other. security invoker: runs as whichever
-- user calls it, so the policies above still decide what it may touch.
create or replace function public.increment_chat_usage(p_day date)
returns integer
language sql
security invoker
as $$
  insert into public.chat_usage (user_id, day, message_count)
  values (auth.uid(), p_day, 1)
  on conflict (user_id, day)
  do update set message_count = chat_usage.message_count + 1
  returning message_count;
$$;
