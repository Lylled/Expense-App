-- Per-user daily receipt-scan counter (code review 2026-12-03). Every scan
-- is a paid Gemini vision call, and parse-receipt only checked that the
-- caller is signed in - a signed-in user (or a script with their token)
-- could still scan in a loop on the project's bill. Same shape as
-- chat_usage after 017: readable by its owner, writable only through the
-- security-definer increment, which always counts the caller's own row.
--
-- Run before redeploying parse-receipt: the function refuses to scan if it
-- can't count the scan.
create table if not exists public.receipt_scan_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  scan_count integer not null default 0,
  primary key (user_id, day)
);

alter table public.receipt_scan_usage enable row level security;

drop policy if exists "Users can view their own receipt scan usage" on public.receipt_scan_usage;
create policy "Users can view their own receipt scan usage" on public.receipt_scan_usage
  for select using (auth.uid() = user_id);

create or replace function public.increment_receipt_scan_usage(p_day date)
returns integer
language sql
security definer
set search_path = public
as $$
  insert into public.receipt_scan_usage (user_id, day, scan_count)
  values (auth.uid(), p_day, 1)
  on conflict (user_id, day)
  do update set scan_count = receipt_scan_usage.scan_count + 1
  returning scan_count;
$$;

revoke execute on function public.increment_receipt_scan_usage(date) from public, anon;
grant execute on function public.increment_receipt_scan_usage(date) to authenticated;
