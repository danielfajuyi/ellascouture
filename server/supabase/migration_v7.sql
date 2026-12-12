-- =========================================================================
-- ELLA'S COUTURE — MIGRATION v7   (Phase 3: Agreements)
-- Quote requests + estimator, approvals (quote / design), contracts with e-signature, event countdown.
-- Run once in Supabase > SQL Editor, AFTER migration_v6.sql. Safe to re-run.
-- Then run check_migration_v7.sql: every row should say true.
-- =========================================================================

-- 1) ORDERS: event date, contract requirement, production start, timeline overrides ---------
alter table public.orders add column if not exists event_date date;
alter table public.orders add column if not exists event_name text;
alter table public.orders add column if not exists quote_request_id uuid;
alter table public.orders add column if not exists requires_contract boolean not null default false;
alter table public.orders add column if not exists production_started_on date;
alter table public.orders add column if not exists timeline_overrides jsonb not null default '{}';
create index if not exists orders_event_date_idx on public.orders (event_date) where event_date is not null;

-- 2) QUOTE REQUESTS (public estimator form; a draft is saved as soon as contact details are given) ---
create table if not exists public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  client_id uuid references public.profiles(id) on delete set null,
  name text,
  phone text,
  email text,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'quoted', 'booked', 'declined', 'expired')),
  inputs jsonb not null default '{}',
  inspiration_urls text[] not null default '{}',
  estimate_low numeric,
  estimate_high numeric,
  estimate_basis jsonb,
  event_date date,
  source text,
  last_step int not null default 0,
  order_id uuid references public.orders(id) on delete set null,
  internal_notes text,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists quote_requests_token_key on public.quote_requests (token);
create index if not exists quote_requests_status_idx on public.quote_requests (status, updated_at desc);
alter table public.quote_requests enable row level security; -- the API uses the service role; no policies = the browser cannot read it

-- 3) CONTRACT TEMPLATES -------------------------------------------------------------------------------
create table if not exists public.contract_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  body text not null,
  policy jsonb not null default '{}',
  version int not null default 1,
  active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.contract_templates enable row level security;

-- 4) AGREEMENTS: who agreed to what, and when. Append-only evidence. -------------------------------
create table if not exists public.agreements (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('quote', 'design', 'contract')),
  order_id uuid references public.orders(id) on delete set null,
  order_code text,
  client_id uuid references public.profiles(id) on delete set null,
  client_name text,
  version int not null default 1,
  supersedes_id uuid,
  status text not null default 'pending' check (status in ('pending', 'agreed', 'declined', 'superseded', 'expired')),
  title text not null,
  snapshot jsonb not null,
  snapshot_hash text not null,
  template_id uuid,
  sent_by uuid,
  sent_by_name text,
  sent_at timestamptz not null default now(),
  expires_at timestamptz,
  responded_at timestamptz,
  signer_name text,
  signature_image text,
  consent_text text,
  name_match boolean,
  ip text,
  user_agent text,
  decline_reason text,
  change_request text,
  created_at timestamptz not null default now()
);
create index if not exists agreements_order_idx on public.agreements (order_id, created_at desc);
create index if not exists agreements_client_idx on public.agreements (client_id, status);
alter table public.agreements enable row level security;

-- What was agreed can never be edited, and a closed agreement can never be reopened or deleted.
-- (An order being deleted may blank order_id / client_id: that is the only change allowed afterwards.)
create or replace function public.agreements_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Agreements are a permanent record and cannot be deleted. Supersede it instead.';
  end if;
  if new.snapshot is distinct from old.snapshot or new.snapshot_hash is distinct from old.snapshot_hash
     or new.kind is distinct from old.kind or new.version is distinct from old.version or new.title is distinct from old.title then
    raise exception 'What was sent cannot be edited. Send a new version instead.';
  end if;
  if old.status <> 'pending' and (
       new.status is distinct from old.status or new.signer_name is distinct from old.signer_name
    or new.responded_at is distinct from old.responded_at or new.consent_text is distinct from old.consent_text
    or new.signature_image is distinct from old.signature_image or new.ip is distinct from old.ip
    or new.decline_reason is distinct from old.decline_reason or new.change_request is distinct from old.change_request) then
    raise exception 'This agreement is closed and cannot be changed.';
  end if;
  return new;
end $$;
drop trigger if exists agreements_guard_trg on public.agreements;
create trigger agreements_guard_trg before update or delete on public.agreements for each row execute function public.agreements_guard();

-- 5) A starter bridal contract (edit it in Settings; have a lawyer review it before real use) -------
insert into public.contract_templates (name, body, policy, is_default)
select 'Bridal & couture agreement',
$tpl$COUTURE AGREEMENT

Between {business} ("the Studio") and {client_name} ("the Client"), for order {order_code}.

1. THE PIECE
The Studio will design and make the following for the Client: {items}.
Fabric, silhouette and details are as approved in the Client's design sign-off. Changes after sign-off may change the price and the delivery date.

2. PRICE AND PAYMENT
The agreed price is {total}. {deposit_line}
Payments are made in Naira.

3. KEY DATES
Event date: {event_date}. The Studio will plan fittings and delivery to finish before this date. The Client agrees to attend fittings and to provide accurate measurements.

4. DEPOSIT AND CANCELLATION
{cancellation_policy}

5. CHANGES IN SIZE
Weight change or pregnancy after measurements are taken may require alterations, which may be charged separately.

6. COLLECTION
The balance must be settled before collection. Pieces not collected within 30 days of the ready date may incur storage charges.

7. AGREEMENT
By signing, the Client confirms they have read and accept this agreement. A typed name and the date and time of signing are recorded as the Client's electronic signature.$tpl$,
'{}'::jsonb, true
where not exists (select 1 from public.contract_templates);

-- Done. Run check_migration_v7.sql.
