-- =========================================================================
-- ELLA'S COUTURE — MIGRATION v9   (Phase 7: Reach and safety)
-- Backups + data export, enquiry-source analytics, installable app + push notifications.
-- Run once in Supabase > SQL Editor, AFTER migration_v8.sql. Safe to re-run.
-- Then run check_migration_v9.sql: every row should say true.
-- =========================================================================

-- 1) WHERE PEOPLE CAME FROM (first-party only: a short label like 'instagram', never a tracking id) ----
alter table public.orders add column if not exists source text;
alter table public.bookings add column if not exists source text;
alter table public.contact_messages add column if not exists source text;
alter table public.profiles add column if not exists source text;

-- 2) BACKUP RUNS: a log of every backup (the files themselves live in a private storage bucket) -------
create table if not exists public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'manual' check (kind in ('manual', 'scheduled')),
  status text not null default 'running' check (status in ('running', 'ok', 'failed')),
  bytes bigint,
  rows int,
  tables int,
  sha256 text,
  path text,
  error text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists backup_runs_created_idx on public.backup_runs (created_at desc);
alter table public.backup_runs enable row level security;

-- A PRIVATE bucket for the backup files (never public: they contain customer data).
do $$ begin
  insert into storage.buckets (id, name, public) values ('backups', 'backups', false) on conflict (id) do nothing;
exception when others then
  raise notice 'Could not create the backups bucket automatically (%). Create a PRIVATE bucket named "backups" in Supabase > Storage.', sqlerrm;
end $$;

-- 3) PUSH SUBSCRIPTIONS: one row per phone/computer that said "yes, notify me" ----------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  failures int not null default 0,
  last_ok_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists push_subscriptions_endpoint_key on public.push_subscriptions (endpoint);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

-- Done. Run check_migration_v9.sql.
