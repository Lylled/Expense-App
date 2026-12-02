-- Code-quality follow-up to 009/010, no behavior change for an accepted
-- share - only how it's expressed and how fast the pending-invite lookup
-- in it runs.

-- The categories SELECT policy duplicated the "does a pending invite let
-- this person see the category's name" check inline, next to (but outside)
-- has_category_access() - the same question answered in two different
-- places instead of one. Folding it into its own named function keeps
-- has_category_access() itself strictly about real data access (so it's
-- still safe to reuse on expenses/recurring_expenses, where a merely
-- pending invite must NOT grant access), while giving the categories
-- policy a single function to call for "can this person see this row".
create or replace function public.can_view_category_name(target_category_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.has_category_access(target_category_id)
  or exists (
    select 1 from public.category_invites ci
    where ci.category_id = target_category_id and ci.invited_email = auth.jwt() ->> 'email'
  );
$$;

grant execute on function public.can_view_category_name(uuid) to authenticated;

drop policy if exists "Users can view categories they own, share, or are invited to" on public.categories;
create policy "Users can view categories they own, share, or are invited to"
  on public.categories for select
  using (public.can_view_category_name(categories.id));

-- has_category_access()'s accepted-invite branch filters category_invites
-- on invited_user_id, status, and category_id together; the only index on
-- that table so far (category_invites_invited_user_idx, from 009) covers
-- just the first column, so Postgres still has to scan and filter the rest
-- per row. A partial composite index matching all three narrows that to a
-- direct index lookup - and since every other query against this table
-- (fetchMyAcceptedInvites, fetchInvitesForCategory, ...) goes through RLS
-- rather than this exact column combination, it doesn't duplicate work the
-- existing index already does.
create index if not exists category_invites_accepted_lookup_idx
  on public.category_invites (invited_user_id, category_id)
  where status = 'accepted';
