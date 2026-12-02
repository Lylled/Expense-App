-- Fixes a bug in 009_category_sharing.sql's categories SELECT policy: the
-- pending-invite clause compared category_invites.id to itself instead of
-- to categories.id (a bare "id" inside that subquery resolves to the
-- innermost matching column - category_invites has its own "id" too - not
-- the outer categories row), so a still-pending invitee could never see
-- the category's name for the accept/decline banner. Re-creates the same
-- policy with both sides properly qualified.
drop policy if exists "Users can view categories they own, share, or are invited to" on public.categories;
create policy "Users can view categories they own, share, or are invited to"
  on public.categories for select
  using (
    public.has_category_access(categories.id)
    or exists (
      select 1 from public.category_invites ci
      where ci.category_id = categories.id and ci.invited_email = auth.jwt() ->> 'email'
    )
  );
