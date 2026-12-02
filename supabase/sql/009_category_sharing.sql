-- Sharing a category with another user by email (issue #27). Only
-- top-level categories can be shared - the invite covers every one of the
-- category's subcategories too, so there's no case of a subcategory being
-- accessible while its parent (needed to group it under in the UI) isn't.
create table if not exists public.category_invites (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invited_email text not null,
  -- Filled in once the invited person responds while signed in as
  -- themselves - until then we only know the email address they were
  -- invited at, not which (if any) account it belongs to.
  invited_user_id uuid references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

-- One invite per category+email - re-inviting after a decline updates this
-- same row (upsert) rather than creating a second one.
create unique index if not exists category_invites_category_email_idx
  on public.category_invites (category_id, invited_email);

create index if not exists category_invites_invited_user_idx on public.category_invites (invited_user_id);

alter table public.category_invites enable row level security;

-- The invited person is matched by the email on their JWT, not a client-
-- supplied id - auth.jwt() ->> 'email' is Supabase's own verified claim, so
-- this can't be spoofed to read or accept someone else's invite.
create policy "Inviter or invited person can view an invite"
  on public.category_invites for select
  using (auth.uid() = inviter_id or invited_email = auth.jwt() ->> 'email');

create policy "Category owners can invite others to their top-level categories"
  on public.category_invites for insert
  with check (
    auth.uid() = inviter_id
    and exists (
      select 1 from public.categories c
      where c.id = category_id and c.user_id = auth.uid() and c.parent_id is null
    )
  );

create policy "Invited person can accept or decline their own invite"
  on public.category_invites for update
  using (invited_email = auth.jwt() ->> 'email')
  with check (invited_email = auth.jwt() ->> 'email' and invited_user_id = auth.uid());

create policy "Category owners can revoke an invite"
  on public.category_invites for delete
  using (auth.uid() = inviter_id);

-- Whether the signed-in user can see/add expenses in `target_category_id`:
-- they own it, or someone shared it (or its parent) with them and they've
-- accepted. security definer so it isn't itself blocked by the RLS it's
-- used inside (the function owner, the migration role, isn't subject to
-- RLS on tables it owns).
create or replace function public.has_category_access(target_category_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.categories c
    where c.id = target_category_id and c.user_id = auth.uid()
  )
  or exists (
    select 1
    from public.categories c
    join public.category_invites ci on ci.category_id = coalesce(c.parent_id, c.id)
    where c.id = target_category_id
      and ci.invited_user_id = auth.uid()
      and ci.status = 'accepted'
  );
$$;

grant execute on function public.has_category_access(uuid) to authenticated;

drop policy if exists "Users can view their own categories" on public.categories;
create policy "Users can view categories they own, share, or are invited to"
  on public.categories for select
  using (
    public.has_category_access(categories.id)
    -- Also visible (name only matters here) to someone with a still-pending
    -- invite, so the accept/decline banner can say which category it's for
    -- before they've accepted anything. category_invites also has its own
    -- "id" column, so the outer table must be qualified explicitly here -
    -- a bare "id" resolves to category_invites.id (the innermost match),
    -- not categories.id, silently comparing the wrong columns.
    or exists (
      select 1 from public.category_invites ci
      where ci.category_id = categories.id and ci.invited_email = auth.jwt() ->> 'email'
    )
  );

drop policy if exists "Users can view their own expenses" on public.expenses;
create policy "Users can view expenses in accessible categories"
  on public.expenses for select
  using (auth.uid() = user_id or public.has_category_access(category_id));

drop policy if exists "Users can insert their own expenses" on public.expenses;
create policy "Users can insert expenses into accessible categories"
  on public.expenses for insert
  with check (auth.uid() = user_id and public.has_category_access(category_id));

drop policy if exists "Users can view their own recurring expenses" on public.recurring_expenses;
create policy "Users can view recurring expenses in accessible categories"
  on public.recurring_expenses for select
  using (auth.uid() = user_id or public.has_category_access(category_id));

drop policy if exists "Users can insert their own recurring expenses" on public.recurring_expenses;
create policy "Users can insert recurring expenses into accessible categories"
  on public.recurring_expenses for insert
  with check (auth.uid() = user_id and public.has_category_access(category_id));
