-- Kasuwa ledger schema.
--
-- Three tables, each owned by one signed-in trader (owner_id = auth.uid()):
--   profiles   the trader's shop name, currency and language
--   customers  the people who buy on credit
--   entries    every credit sale ("credit") and every repayment ("payment")
--
-- The app is offline first: each phone keeps a full copy in IndexedDB and syncs.
-- Ids are random UUIDs made on the phone, so a row created offline keeps its id.
-- updated_at is the phone's edit time (last write wins); server_updated_at is the
-- server's clock, used as the sync cursor. Rows are soft-deleted with deleted_at so
-- a delete made on one phone reaches the others.

create schema if not exists private;

-- Keeps sync honest: an older edit never overwrites a newer one, the owner and
-- creation time never change, and every write moves the sync cursor.
create function private.kasuwa_touch_row() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then
      return null;
    end if;
    new.owner_id := old.owner_id;
    new.created_at := old.created_at;
  end if;
  new.server_updated_at := pg_catalog.now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            text primary key default auth.uid() references auth."user"(id) on delete cascade,
  business_name text not null default '' check (char_length(business_name) <= 80),
  currency      text not null default 'NGN' check (currency ~ '^[A-Z]{3}$'),
  language      text not null default 'en' check (language in ('en', 'pcm')),
  pay_note      text not null default '' check (char_length(pay_note) <= 200),
  updated_at    timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles for select
  to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert
  to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update
  to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

grant select, insert, update on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- customers
-- ---------------------------------------------------------------------------
create table public.customers (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           text not null default auth.uid() references auth."user"(id) on delete cascade,
  name               text not null check (char_length(btrim(name)) between 1 and 80),
  phone              text check (phone is null or char_length(phone) <= 24),
  note               text check (note is null or char_length(note) <= 500),
  credit_limit_minor bigint check (credit_limit_minor is null or credit_limit_minor >= 0),
  last_reminded_at   timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  server_updated_at  timestamptz not null default now()
);

create index customers_owner_sync_idx on public.customers (owner_id, server_updated_at);

create trigger customers_touch before insert or update on public.customers
  for each row execute function private.kasuwa_touch_row();

alter table public.customers enable row level security;

create policy "customers_select_own" on public.customers for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "customers_insert_own" on public.customers for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "customers_update_own" on public.customers for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "customers_delete_own" on public.customers for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.customers to authenticated;

-- ---------------------------------------------------------------------------
-- entries: credit sales and repayments
-- ---------------------------------------------------------------------------
create table public.entries (
  id                uuid primary key default gen_random_uuid(),
  owner_id          text not null default auth.uid() references auth."user"(id) on delete cascade,
  customer_id       uuid not null references public.customers(id) on delete cascade,
  kind              text not null check (kind in ('credit', 'payment')),
  amount_minor      bigint not null check (amount_minor > 0 and amount_minor <= 100000000000000),
  description       text check (description is null or char_length(description) <= 200),
  due_date          date,
  occurred_at       timestamptz not null default now(),
  source            text not null default 'manual' check (source in ('voice', 'text', 'manual')),
  raw_text          text check (raw_text is null or char_length(raw_text) <= 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  server_updated_at timestamptz not null default now()
);

create index entries_owner_sync_idx on public.entries (owner_id, server_updated_at);
create index entries_customer_idx on public.entries (customer_id);

create trigger entries_touch before insert or update on public.entries
  for each row execute function private.kasuwa_touch_row();

alter table public.entries enable row level security;

-- An entry may only point at a customer the same trader owns.
create policy "entries_select_own" on public.entries for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "entries_insert_own" on public.entries for insert
  to authenticated with check (
    (select auth.uid()) = owner_id
    and customer_id in (select c.id from public.customers c where c.owner_id = (select auth.uid()))
  );
create policy "entries_update_own" on public.entries for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and customer_id in (select c.id from public.customers c where c.owner_id = (select auth.uid()))
  );
create policy "entries_delete_own" on public.entries for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.entries to authenticated;

-- ---------------------------------------------------------------------------
-- customer_balances: what each customer owes, computed in Postgres.
-- security_invoker keeps the caller's row level security in force.
-- ---------------------------------------------------------------------------
create view public.customer_balances with (security_invoker = true) as
select
  c.id       as customer_id,
  c.owner_id as owner_id,
  c.name     as name,
  coalesce(sum(case when e.kind = 'credit' then e.amount_minor else -e.amount_minor end)
           filter (where e.id is not null and e.deleted_at is null), 0)::bigint as balance_minor,
  max(e.occurred_at) filter (where e.deleted_at is null) as last_activity_at
from public.customers c
left join public.entries e on e.customer_id = c.id
where c.deleted_at is null
group by c.id;

grant select on public.customer_balances to authenticated;
