-- =========================================================================
-- ELLA'S COUTURE — MIGRATION v5
-- Phase 0 (roles, audit log, two-factor)  +  Phase 1 (follow-ups, reschedule)
-- Run once in Supabase > SQL Editor, AFTER migration_v4.sql. Safe to re-run.
-- =========================================================================

-- 1) STAFF ROLES ----------------------------------------------------------
-- profiles.role stays 'client' | 'admin' (admin = may enter the studio area).
-- profiles.staff_role says WHAT an admin may do. NULL on an existing admin = owner,
-- so nobody is locked out by this upgrade.
alter table public.profiles add column if not exists staff_role text;
alter table public.profiles drop constraint if exists profiles_staff_role_check;
alter table public.profiles add constraint profiles_staff_role_check
  check (staff_role is null or staff_role in ('owner', 'frontdesk', 'tailor'));
alter table public.profiles add column if not exists last_login_at timestamptz;

-- A tailor's login is linked to a team member, so "assigned to Mama Kemi" means "assigned to her account".
alter table public.team_members add column if not exists user_id uuid references public.profiles(id) on delete set null;
create index if not exists team_members_user_idx on public.team_members (user_id);

-- 2) AUDIT LOG (append-only) ----------------------------------------------
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_name text,
  actor_role text,
  action text not null,            -- e.g. "PATCH /orders/:id" or "auth.login"
  entity text,                     -- orders, clients, settings ...
  entity_id text,
  summary text,                    -- human sentence: "Updated ORD-0003: stage, status"
  before jsonb,                    -- previous values of the fields that changed
  after jsonb,                     -- what was sent (secrets removed)
  ip text,
  ok boolean not null default true -- false = a blocked or failed attempt
);
create index if not exists audit_at_idx on public.audit_log (at desc);
create index if not exists audit_entity_idx on public.audit_log (entity, entity_id, at desc);
create index if not exists audit_actor_idx on public.audit_log (actor_id, at desc);

-- Nobody (not even the API) can edit or delete history.
create or replace function public.audit_is_append_only() returns trigger language plpgsql as $$
begin raise exception 'audit_log is append-only'; end $$;
drop trigger if exists audit_no_change on public.audit_log;
create trigger audit_no_change before update or delete on public.audit_log
  for each row execute function public.audit_is_append_only();

-- 3) TWO-FACTOR (TOTP) -----------------------------------------------------
-- user_id has no foreign key on purpose: the .env admin has an id but no profile row.
create table if not exists public.admin_mfa (
  user_id uuid primary key,
  secret_enc text not null,                    -- AES-256-GCM encrypted
  enabled boolean not null default false,
  backup_hashes text[] not null default '{}',  -- sha256 of unused backup codes
  last_step bigint,                            -- stops a code being used twice
  failed int not null default 0,
  locked_until timestamptz,
  created_at timestamptz default now(),
  enabled_at timestamptz
);

-- 4) FOLLOW-UPS (messages you send yourself) ------------------------------
create table if not exists public.followup_log (
  id uuid primary key default gen_random_uuid(),
  kind text not null,              -- balance, delivery, ready, fitting, reschedule, birthday, quote, payment, delivered
  ref text not null,               -- what it is about: order id / booking id / client id (+ a suffix)
  client_id uuid references public.profiles(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  channel text not null default 'whatsapp',  -- whatsapp | sms | call | snooze | skip
  message text,
  snoozed_until timestamptz,
  sent_by uuid,
  sent_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists followup_ref_idx on public.followup_log (kind, ref, created_at desc);
create index if not exists followup_client_idx on public.followup_log (client_id, created_at desc);

-- 5) SELF-SERVICE RESCHEDULE ----------------------------------------------
alter table public.bookings add column if not exists reschedule_count int not null default 0;
alter table public.bookings add column if not exists rescheduled_at timestamptz;
alter table public.bookings add column if not exists original_date date;
alter table public.bookings add column if not exists original_slot text;

-- 6) SECURITY: only the API (service role) may touch these --------------------
alter table public.audit_log enable row level security;
alter table public.admin_mfa enable row level security;
alter table public.followup_log enable row level security;

-- Done. Refresh the admin: the setup banner clears once everything is in place.
--
-- EMERGENCY ACCESS (keep this): if an owner loses their phone AND their backup codes, run
--   delete from public.admin_mfa where user_id = '<their user id>';
-- in the SQL editor to switch their two-factor off so they can sign in and set it up again.
