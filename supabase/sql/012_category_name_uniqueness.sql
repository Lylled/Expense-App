-- A user could otherwise end up with two categories of the same name (e.g.
-- two top-level "Koti"), which is confusing on its own and gets worse once
-- sharing is involved - a shared category and the user's own pre-existing
-- one with the same name are already handled on the display side, but
-- nothing stopped the user from creating the duplicate in the first place.
--
-- Two partial unique indexes rather than one plain unique constraint on
-- (user_id, parent_id, name): Postgres treats NULLs as distinct from each
-- other in a unique index, so a single index including parent_id would
-- never actually catch two top-level (parent_id is null) categories with
-- the same name - only duplicate subcategories under the very same parent.
--
-- If this fails to apply, some existing user already has duplicate names
-- at one of these levels - rename or merge those first.
create unique index if not exists categories_user_top_level_name_unique
  on public.categories (user_id, name)
  where parent_id is null;

create unique index if not exists categories_user_subcategory_name_unique
  on public.categories (user_id, parent_id, name)
  where parent_id is not null;
