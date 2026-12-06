-- Row Level Security tests: what each user can and cannot do when calling
-- Postgrest directly with their own JWT - i.e. without the app's UI in the
-- way, which is the threat model RLS exists for. Run with
-- `npm run test:rls` (scripts/test-rls.sh), after every migration.
--
-- Each block logs in as one user (tests.login sets the same request.jwt.claims
-- PostgREST would), switches to the `authenticated` role, and asserts with
-- the tests.expect_* helpers. "Denied" means the statement either raised a
-- permission/RLS error or touched no rows - both are how RLS refuses.

\set ON_ERROR_STOP 1
set client_min_messages = notice;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create schema tests;
grant usage on schema tests to authenticated, service_role;

create table tests.people (name text primary key, id uuid not null, email text not null);
grant select on tests.people to authenticated, service_role;

-- Failed checks are collected rather than stopping the run at the first
-- one, so a single run shows everything that's wrong; tests.finish() fails
-- the script at the end if anything did.
create table tests.failures (label text not null);
grant insert on tests.failures to authenticated, service_role;

create function tests.fail(label text, detail text) returns void language plpgsql as $$
begin
  insert into tests.failures values (label);
  raise warning 'FAIL: % - %', label, detail;
end;
$$;

create function tests.id(person text) returns uuid language sql stable as $$
  select id from tests.people where name = person;
$$;

create function tests.login(person text) returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p.id, 'email', p.email, 'role', 'authenticated')::text,
    false
  )
  from tests.people p where p.name = person;
end;
$$;

create function tests.expect_allowed(label text, stmt text) returns void language plpgsql as $$
declare affected bigint;
begin
  execute stmt;
  get diagnostics affected = row_count;
  if affected = 0 then perform tests.fail(label, 'expected allowed, no rows affected'); return; end if;
  raise notice 'ok: %', label;
end;
$$;

-- Only RLS/permission refusals (42501) and check violations count as
-- "denied"; any other error (a typo in a test, say) still fails the run.
create function tests.expect_denied(label text, stmt text) returns void language plpgsql as $$
declare affected bigint := 0;
begin
  begin
    execute stmt;
    get diagnostics affected = row_count;
  exception when insufficient_privilege or check_violation then
    affected := 0;
  end;
  if affected > 0 then
    perform tests.fail(label, format('expected denied, %s row(s) affected', affected));
    return;
  end if;
  raise notice 'ok: %', label;
end;
$$;

create function tests.expect_count(label text, query text, expected bigint) returns void language plpgsql as $$
declare actual bigint;
begin
  execute format('select count(*) from (%s) q', query) into actual;
  if actual <> expected then
    perform tests.fail(label, format('expected %s, got %s', expected, actual));
    return;
  end if;
  raise notice 'ok: %', label;
end;
$$;

grant execute on all functions in schema tests to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Fixtures (as the migration owner, like Supabase Auth creating accounts -
-- the auth.users triggers seed each one's profile and default categories)
-- ---------------------------------------------------------------------------
insert into tests.people (name, id, email) values
  ('alice',   'a0000000-0000-0000-0000-000000000001', 'alice@example.com'),
  ('bob',     'b0000000-0000-0000-0000-000000000002', 'bob@example.com'),
  ('dave',    'd0000000-0000-0000-0000-000000000004', 'dave@example.com'),
  ('mallory', 'e0000000-0000-0000-0000-000000000005', 'mallory@example.com');

insert into auth.users (id, email) select id, email from tests.people;

-- Sign-up metadata is client-controlled: an over-long name is cut to fit
-- (019) rather than failing the whole sign-up.
insert into auth.users (id, email, raw_user_meta_data)
values ('f1000000-0000-0000-0000-000000000001', 'pitka@example.com',
        jsonb_build_object('display_name', repeat('n', 500)));
select tests.expect_count('a 500-character sign-up name is stored cut to 60',
  $$select 1 from profiles where id = 'f1000000-0000-0000-0000-000000000001' and char_length(display_name) = 60$$, 1);

-- Alice's private category, never shared with anyone.
insert into public.categories (id, user_id, name)
values ('c0000000-0000-0000-0000-00000000005e', tests.id('alice'), 'SALAINEN');
insert into public.expenses (user_id, category_id, amount, description)
values (tests.id('alice'), 'c0000000-0000-0000-0000-00000000005e', 99, 'salainen meno');

-- Alice's KOTI (seeded) gets one expense; it's what she'll share with Bob.
insert into public.expenses (user_id, category_id, amount, description)
select tests.id('alice'), id, 12.5, 'kauppa'
from public.categories where user_id = tests.id('alice') and name = 'Ruoka';

-- An invite saved before the app lowercased emails (mixed case).
insert into public.category_invites (id, category_id, inviter_id, invited_email)
select '10000000-0000-0000-0000-000000000001', id, tests.id('alice'), 'Bob@Example.com'
from public.categories where user_id = tests.id('alice') and name = 'KOTI';

-- Mallory's own things, to try to redirect into Alice's data.
insert into public.expenses (id, user_id, category_id, amount)
select 'f0000000-0000-0000-0000-000000000001', tests.id('mallory'), id, 1
from public.categories where user_id = tests.id('mallory') and name = 'Ruoka';
insert into public.recurring_expenses (id, user_id, category_id, amount, start_date, last_generated_date)
select 'f0000000-0000-0000-0000-000000000002', tests.id('mallory'), id, 1, current_date, current_date
from public.categories where user_id = tests.id('mallory') and name = 'Ruoka';

-- ---------------------------------------------------------------------------
-- 1. Users only see their own data
-- ---------------------------------------------------------------------------
select tests.login('mallory');
set role authenticated;

select tests.expect_count('mallory sees none of alice''s expenses',
  $$select 1 from expenses where user_id = tests.id('alice')$$, 0);
select tests.expect_count('mallory sees none of alice''s categories',
  $$select 1 from categories where user_id = tests.id('alice')$$, 0);
select tests.expect_denied('mallory cannot update alice''s expense',
  $$update expenses set amount = 1 where user_id = tests.id('alice')$$);
select tests.expect_denied('mallory cannot delete alice''s categories',
  $$delete from categories where user_id = tests.id('alice')$$);
select tests.expect_denied('mallory cannot rename alice''s profile',
  $$update profiles set display_name = 'x' where id = tests.id('alice')$$);
select tests.expect_denied('mallory cannot save a display name over 60 characters (019)',
  $$update profiles set display_name = repeat('x', 61) where id = tests.id('mallory')$$);
select tests.expect_allowed('mallory can save a 60-character display name',
  $$update profiles set display_name = repeat('x', 60) where id = tests.id('mallory')$$);
select tests.expect_count('mallory can still read display names (needed for sharing)',
  $$select 1 from profiles where id = tests.id('alice')$$, 1);

-- ---------------------------------------------------------------------------
-- 2. Writes can't point at a category the user has no access to (017)
-- ---------------------------------------------------------------------------
select tests.expect_denied('mallory cannot insert an expense into alice''s category',
  $$insert into expenses (user_id, category_id, amount)
    values (tests.id('mallory'), 'c0000000-0000-0000-0000-00000000005e', 1)$$);
select tests.expect_denied('mallory cannot move her own expense into alice''s category',
  $$update expenses set category_id = 'c0000000-0000-0000-0000-00000000005e'
    where id = 'f0000000-0000-0000-0000-000000000001'$$);
select tests.expect_denied('mallory cannot move her recurring series into alice''s category',
  $$update recurring_expenses set category_id = 'c0000000-0000-0000-0000-00000000005e'
    where id = 'f0000000-0000-0000-0000-000000000002'$$);
select tests.expect_denied('mallory cannot create a subcategory under alice''s category',
  $$insert into categories (user_id, parent_id, name)
    values (tests.id('mallory'), 'c0000000-0000-0000-0000-00000000005e', 'roskaa')$$);
select tests.expect_denied('mallory cannot reparent her category under alice''s',
  $$update categories set parent_id = 'c0000000-0000-0000-0000-00000000005e'
    where user_id = tests.id('mallory') and name = 'Ruoka'$$);
select tests.expect_denied('mallory cannot budget alice''s category',
  $$insert into budgets (user_id, category_id, amount)
    values (tests.id('mallory'), 'c0000000-0000-0000-0000-00000000005e', 10)$$);
select tests.expect_allowed('mallory can still edit her own expense within her own categories',
  $$update expenses set amount = 2 where id = 'f0000000-0000-0000-0000-000000000001'$$);
select tests.expect_denied('mallory cannot invite people to alice''s category',
  $$insert into category_invites (category_id, inviter_id, invited_email)
    values ('c0000000-0000-0000-0000-00000000005e', tests.id('mallory'), 'mallory@example.com')$$);

reset role;

-- ---------------------------------------------------------------------------
-- 3. AI assistant's daily cap can't be reset by the user (017)
-- ---------------------------------------------------------------------------
select tests.login('bob');
set role authenticated;

select tests.expect_count('increment_chat_usage counts the caller''s messages',
  $$select 1 from (select increment_chat_usage(current_date) as n) x where n = 1$$, 1);
select increment_chat_usage(current_date);
select tests.expect_denied('bob cannot reset his message count',
  $$update chat_usage set message_count = 0$$);
select tests.expect_denied('bob cannot delete his usage row',
  $$delete from chat_usage$$);
select tests.expect_denied('bob cannot insert a usage row of his own',
  $$insert into chat_usage (user_id, day, message_count) values (tests.id('bob'), current_date + 1, 0)$$);
select tests.expect_count('bob can still read his own usage, which still says 2',
  $$select 1 from chat_usage where message_count = 2$$, 1);
select tests.expect_denied('app users cannot probe which emails have accounts',
  $$select email_has_account('alice@example.com')$$);

-- Receipt-scan cap (018), same rules as the chat cap.
select tests.expect_count('increment_receipt_scan_usage counts the caller''s scans',
  $$select 1 from (select increment_receipt_scan_usage(current_date) as n) x where n = 1$$, 1);
select tests.expect_denied('bob cannot reset his scan count',
  $$update receipt_scan_usage set scan_count = 0$$);
select tests.expect_denied('bob cannot delete his scan usage row',
  $$delete from receipt_scan_usage$$);
select tests.expect_denied('bob cannot insert a scan usage row of his own',
  $$insert into receipt_scan_usage (user_id, day, scan_count) values (tests.id('bob'), current_date + 1, 0)$$);
reset role;

select tests.login('mallory');
set role authenticated;
select tests.expect_count('mallory cannot see bob''s scan usage',
  $$select 1 from receipt_scan_usage$$, 0);

reset role;
select tests.expect_count('send-category-invite''s email lookup is case-insensitive',
  $$select 1 where email_has_account('ALICE@example.com') and not email_has_account('nobody@example.com')$$, 1);

-- ---------------------------------------------------------------------------
-- 4. Category sharing
-- ---------------------------------------------------------------------------
select tests.login('bob');
set role authenticated;

select tests.expect_count('bob sees his invite despite its mixed-case email',
  $$select 1 from category_invites where id = '10000000-0000-0000-0000-000000000001'$$, 1);
select tests.expect_count('a pending invite shows bob the category''s name, nothing else of alice''s',
  $$select 1 from categories where user_id = tests.id('alice')$$, 1);
select tests.expect_count('a pending invite gives no access to its expenses yet',
  $$select 1 from expenses where user_id = tests.id('alice')$$, 0);

select tests.expect_denied('bob cannot repoint his invite at alice''s private category',
  $$update category_invites
    set category_id = 'c0000000-0000-0000-0000-00000000005e', status = 'accepted',
        invited_user_id = tests.id('bob')
    where id = '10000000-0000-0000-0000-000000000001'$$);
select tests.expect_count('so alice''s private expense stays hidden from him',
  $$select 1 from expenses where category_id = 'c0000000-0000-0000-0000-00000000005e'$$, 0);

select tests.expect_allowed('bob accepts the invite',
  $$update category_invites set status = 'accepted', invited_user_id = tests.id('bob'),
    responded_at = now() where id = '10000000-0000-0000-0000-000000000001'$$);
select tests.expect_count('bob now sees the shared KOTI''s expenses',
  $$select 1 from expenses where description = 'kauppa'$$, 1);
select tests.expect_count('but still not alice''s private category''s',
  $$select 1 from expenses where description = 'salainen meno'$$, 0);
select tests.expect_allowed('bob can add an expense to a shared subcategory',
  $$insert into expenses (user_id, category_id, amount)
    select tests.id('bob'), id, 3 from categories where user_id = tests.id('alice') and name = 'Ruoka'$$);
select tests.expect_allowed('bob can add a subcategory under the shared category',
  $$insert into categories (user_id, parent_id, name)
    select tests.id('bob'), id, 'Bobin alaluokka' from categories where user_id = tests.id('alice') and name = 'KOTI'$$);
select tests.expect_denied('bob cannot edit alice''s expense in the shared category',
  $$update expenses set amount = 1 where description = 'kauppa'$$);

reset role;

-- Re-inviting after a decline (inviteToCategory's upsert) - 017.
select tests.login('alice');
set role authenticated;
select tests.expect_allowed('alice invites dave',
  $$insert into category_invites (id, category_id, inviter_id, invited_email)
    select '10000000-0000-0000-0000-000000000004', id, tests.id('alice'), 'dave@example.com'
    from categories where user_id = tests.id('alice') and name = 'KOTI'$$);
reset role;

select tests.login('dave');
set role authenticated;
select tests.expect_allowed('dave declines',
  $$update category_invites set status = 'declined', invited_user_id = tests.id('dave')
    where id = '10000000-0000-0000-0000-000000000004'$$);
reset role;

select tests.login('alice');
set role authenticated;
select tests.expect_allowed('alice re-sends the declined invite (upsert path)',
  $$insert into category_invites (category_id, inviter_id, invited_email, status, invited_user_id, responded_at)
    select id, tests.id('alice'), 'dave@example.com', 'pending', null, null
    from categories where user_id = tests.id('alice') and name = 'KOTI'
    on conflict (category_id, invited_email)
    do update set status = excluded.status, invited_user_id = excluded.invited_user_id,
                  responded_at = excluded.responded_at$$);
select tests.expect_denied('alice cannot accept the invite on dave''s behalf',
  $$update category_invites set status = 'accepted', invited_user_id = tests.id('dave')
    where id = '10000000-0000-0000-0000-000000000004'$$);
select tests.expect_denied('alice cannot readdress an existing invite to someone else',
  $$update category_invites set invited_email = 'mallory@example.com'
    where id = '10000000-0000-0000-0000-000000000004'$$);
reset role;

select tests.login('dave');
set role authenticated;
select tests.expect_count('dave has no access while the re-sent invite is pending',
  $$select 1 from expenses where description = 'kauppa'$$, 0);
reset role;

-- ---------------------------------------------------------------------------
-- 5. Final review hardening (020)
-- ---------------------------------------------------------------------------

-- Signed-out callers reach no data and none of the helper functions: every
-- policy is now for `authenticated` only, and EXECUTE is revoked from anon.
grant usage on schema tests to anon;
grant insert on tests.failures to anon;
grant execute on all functions in schema tests to anon;
select set_config('request.jwt.claims', '', false);
set role anon;
select tests.expect_count('anon sees no expenses', $$select 1 from expenses$$, 0);
select tests.expect_count('anon sees no categories', $$select 1 from categories$$, 0);
select tests.expect_denied('anon cannot call has_category_access',
  $$select has_category_access('c0000000-0000-0000-0000-00000000005e')$$);
select tests.expect_denied('anon cannot call can_view_category_name',
  $$select can_view_category_name('c0000000-0000-0000-0000-00000000005e')$$);
reset role;

-- The sign-up triggers' functions are no longer callable over the API...
select tests.login('mallory');
set role authenticated;
select tests.expect_denied('app users cannot call handle_new_user',
  $$select handle_new_user()$$);
select tests.expect_denied('app users cannot call seed_default_categories',
  $$select seed_default_categories()$$);
reset role;

-- ...yet still run as triggers for a role that has no EXECUTE on them (the
-- fixtures above sign up as a superuser, which would pass either way).
grant insert on auth.users to service_role;
set role service_role;
insert into auth.users (id, email) values ('f2000000-0000-0000-0000-000000000001', 'uusi@example.com');
reset role;
revoke insert on auth.users from service_role;
select tests.expect_count('sign-up still creates the profile and default categories',
  $$select 1 from profiles p where p.id = 'f2000000-0000-0000-0000-000000000001'
    and exists (select 1 from categories c where c.user_id = p.id)$$, 1);

-- Invite email cap: counted by send-category-invite (service role) only.
set role service_role;
select tests.expect_count('increment_invite_email_usage counts per user and day',
  $$select 1 from (select increment_invite_email_usage(tests.id('alice'), current_date) as n) x where n = 1$$, 1);
reset role;
select tests.login('alice');
set role authenticated;
select tests.expect_denied('app users cannot bump the invite email counter',
  $$select increment_invite_email_usage(tests.id('alice'), current_date)$$);
select tests.expect_denied('app users cannot reset the invite email counter',
  $$update invite_email_usage set email_count = 0$$);
select tests.expect_denied('app users cannot read the invite email counter',
  $$select * from invite_email_usage$$);
reset role;

-- "Tämä ja tulevat": split_recurring_series does the whole split in one
-- transaction. Mallory's series (fixtures) gets three occurrences.
insert into public.expenses (id, user_id, category_id, amount, expense_date, recurring_expense_id)
select v.id, tests.id('mallory'), r.category_id, 1, v.d, r.id
from public.recurring_expenses r,
  (values ('f0000000-0000-0000-0000-000000000003'::uuid, current_date),
          ('f0000000-0000-0000-0000-000000000004'::uuid, current_date + 30),
          ('f0000000-0000-0000-0000-000000000005'::uuid, current_date + 60)) as v(id, d)
where r.id = 'f0000000-0000-0000-0000-000000000002';

select tests.login('alice');
set role authenticated;
select tests.expect_denied('alice cannot split mallory''s recurring series',
  $$select split_recurring_series('f0000000-0000-0000-0000-000000000002',
    'f0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-00000000005e', 2, null, current_date + 30)$$);
reset role;

select tests.login('mallory');
set role authenticated;
-- A split whose new series is refused (alice's private category) undoes
-- everything before it, too: the old series is not cut short.
select tests.expect_denied('mallory cannot split her series into alice''s category',
  $$select split_recurring_series('f0000000-0000-0000-0000-000000000002',
    'f0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-00000000005e', 2, null, current_date + 30)$$);
select tests.expect_count('so her series and its occurrences are untouched',
  $$select 1 from recurring_expenses r where r.id = 'f0000000-0000-0000-0000-000000000002' and r.end_date is null
    and (select count(*) from expenses e where e.recurring_expense_id = r.id) = 3$$, 1);

select split_recurring_series('f0000000-0000-0000-0000-000000000002',
  'f0000000-0000-0000-0000-000000000004',
  (select id from categories where user_id = tests.id('mallory') and name = 'Ruoka'), 5, 'uusi', current_date + 30);
select tests.expect_count('the old series ends at the edited occurrence',
  $$select 1 from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000002' and end_date = current_date + 30$$, 1);
select tests.expect_count('the old series keeps its earlier occurrence only',
  $$select 1 from expenses where recurring_expense_id = 'f0000000-0000-0000-0000-000000000002'$$, 1);
select tests.expect_count('the edited occurrence moves to the new series with the new values',
  $$select 1 from expenses e join recurring_expenses r on r.id = e.recurring_expense_id
    where e.id = 'f0000000-0000-0000-0000-000000000004' and e.amount = 5 and e.description = 'uusi'
      and r.amount = 5 and r.start_date = current_date + 30 and r.user_id = tests.id('mallory')$$, 1);
reset role;

-- ---------------------------------------------------------------------------
-- 6. Splitting a recurring series, hardened (021)
-- ---------------------------------------------------------------------------
create function tests.expect_error(label text, stmt text, code text) returns void language plpgsql as $f$
begin
  begin
    execute stmt;
  exception when others then
    if sqlstate = code then
      raise notice 'ok: %', label;
    else
      perform tests.fail(label, format('expected %s, got %s: %s', code, sqlstate, sqlerrm));
    end if;
    return;
  end;
  perform tests.fail(label, format('expected error %s, statement succeeded', code));
end;
$f$;
grant execute on function tests.expect_error(text, text, text) to authenticated;

-- Mallory: a weekly series with an end date, and a monthly rent due on the
-- 31st whose February occurrence is clamped to the 28th.
insert into public.recurring_expenses
  (id, user_id, category_id, amount, frequency, start_date, end_date, last_generated_date)
select v.id, tests.id('mallory'), c.id, 1, v.freq::text, v.start_date, v.end_date, v.last_date
from public.categories c,
  (values ('f0000000-0000-0000-0000-000000000010'::uuid, 'weekly', current_date, current_date + 70, current_date + 14),
          ('f0000000-0000-0000-0000-000000000020'::uuid, 'monthly', '2026-01-31'::date, null::date, '2026-03-31'::date),
          ('f0000000-0000-0000-0000-000000000030'::uuid, 'monthly', '2026-01-31'::date, null::date, '2026-03-31'::date))
    as v(id, freq, start_date, end_date, last_date)
where c.user_id = tests.id('mallory') and c.name = 'Ruoka';
insert into public.expenses (id, user_id, category_id, amount, expense_date, recurring_expense_id)
select v.id, tests.id('mallory'), r.category_id, 1, v.d, r.id
from public.recurring_expenses r join
  (values ('f0000000-0000-0000-0000-000000000011'::uuid, current_date, 'f0000000-0000-0000-0000-000000000010'::uuid),
          ('f0000000-0000-0000-0000-000000000012'::uuid, current_date + 7, 'f0000000-0000-0000-0000-000000000010'::uuid),
          ('f0000000-0000-0000-0000-000000000013'::uuid, current_date + 14, 'f0000000-0000-0000-0000-000000000010'::uuid),
          ('f0000000-0000-0000-0000-000000000021'::uuid, '2026-01-31'::date, 'f0000000-0000-0000-0000-000000000020'::uuid),
          ('f0000000-0000-0000-0000-000000000022'::uuid, '2026-02-28'::date, 'f0000000-0000-0000-0000-000000000020'::uuid),
          ('f0000000-0000-0000-0000-000000000023'::uuid, '2026-03-31'::date, 'f0000000-0000-0000-0000-000000000020'::uuid),
          ('f0000000-0000-0000-0000-000000000031'::uuid, '2026-01-31'::date, 'f0000000-0000-0000-0000-000000000030'::uuid),
          ('f0000000-0000-0000-0000-000000000032'::uuid, '2026-02-28'::date, 'f0000000-0000-0000-0000-000000000030'::uuid))
    as v(id, d, series_id) on r.id = v.series_id;

-- Alice: a series in KOTI, which Bob can see as a member of the share.
insert into public.recurring_expenses (id, user_id, category_id, amount, start_date, last_generated_date)
select 'f0000000-0000-0000-0000-000000000040', tests.id('alice'), id, 7, current_date, current_date
from public.categories where user_id = tests.id('alice') and name = 'KOTI';
insert into public.expenses (id, user_id, category_id, amount, expense_date, recurring_expense_id)
select 'f0000000-0000-0000-0000-000000000041', tests.id('alice'), category_id, 7, current_date, id
from public.recurring_expenses where id = 'f0000000-0000-0000-0000-000000000040';

select tests.login('bob');
set role authenticated;
select tests.expect_count('bob sees alice''s shared series',
  $$select 1 from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000040'$$, 1);
select tests.expect_denied('but cannot split it',
  $$select split_recurring_series('f0000000-0000-0000-0000-000000000040',
    'f0000000-0000-0000-0000-000000000041', category_id, 1, null, current_date)
    from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000040'$$);
reset role;

select tests.login('mallory');
set role authenticated;
select tests.expect_error('an occurrence of another series is not found (P0002)',
  $$select split_recurring_series('f0000000-0000-0000-0000-000000000010',
    'f0000000-0000-0000-0000-000000000022', category_id, 1, null, current_date)
    from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000010'$$, 'P0002');

-- Moving the edited occurrence to a new date: the old series is still cut
-- at the occurrence's original date.
select split_recurring_series('f0000000-0000-0000-0000-000000000010',
  'f0000000-0000-0000-0000-000000000012', category_id, 3, 'siirretty', current_date + 9)
from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000010';
select tests.expect_count('the old series is cut at the original date',
  $$select 1 from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000010' and end_date = current_date + 7$$, 1);
select tests.expect_count('its later occurrence is deleted',
  $$select 1 from expenses where id = 'f0000000-0000-0000-0000-000000000013'$$, 0);
select tests.expect_count('the new series inherits the frequency and end date and starts on the new date',
  $$select 1 from recurring_expenses r join expenses e on e.recurring_expense_id = r.id
    where e.id = 'f0000000-0000-0000-0000-000000000012' and r.frequency = 'weekly'
      and r.end_date = current_date + 70 and r.start_date = current_date + 9
      and r.last_generated_date = current_date + 9 and e.expense_date = current_date + 9$$, 1);
select tests.expect_count('the new series holds the edited occurrence only',
  $$select 1 from expenses e join expenses edited on edited.recurring_expense_id = e.recurring_expense_id
    where edited.id = 'f0000000-0000-0000-0000-000000000012'$$, 1);
select tests.expect_error('splitting the same occurrence again finds nothing to split (P0002)',
  $$select split_recurring_series('f0000000-0000-0000-0000-000000000010',
    'f0000000-0000-0000-0000-000000000012', category_id, 3, 'siirretty', current_date + 9)
    from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000010'$$, 'P0002');
select tests.expect_count('and creates no second new series',
  $$select 1 from recurring_expenses where user_id = tests.id('mallory') and description = 'siirretty'$$, 1);

-- The clamped 28.02 rent edited "this and future" with its date unchanged:
-- the new series keeps the 31st as its day of the month.
select split_recurring_series('f0000000-0000-0000-0000-000000000020',
  'f0000000-0000-0000-0000-000000000022', category_id, 900, 'vuokra', '2026-02-28')
from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000020';
select tests.expect_count('an unchanged date keeps the original day of the month as the anchor',
  $$select 1 from recurring_expenses r join expenses e on e.recurring_expense_id = r.id
    where e.id = 'f0000000-0000-0000-0000-000000000022' and r.start_date = '2026-02-28'
      and r.anchor_date = '2026-01-31'$$, 1);

-- Moved to another day, the new date is the new anchor.
select split_recurring_series('f0000000-0000-0000-0000-000000000030',
  'f0000000-0000-0000-0000-000000000032', category_id, 900, 'vuokra', '2026-02-15')
from recurring_expenses where id = 'f0000000-0000-0000-0000-000000000030';
select tests.expect_count('a moved date has no separate anchor',
  $$select 1 from recurring_expenses r join expenses e on e.recurring_expense_id = r.id
    where e.id = 'f0000000-0000-0000-0000-000000000032' and r.start_date = '2026-02-15'
      and r.anchor_date is null$$, 1);
reset role;

-- ---------------------------------------------------------------------------
do $$
declare failed bigint;
begin
  select count(*) into failed from tests.failures;
  if failed > 0 then raise exception '% RLS check(s) failed', failed; end if;
end $$;
