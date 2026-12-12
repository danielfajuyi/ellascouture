-- =========================================================================
-- ELLA'S COUTURE — MIGRATION v8   (Phase 4: Measurements and design)
-- Measurement requests, repeat/alteration orders, moodboards, pattern & design library.
-- Run once in Supabase > SQL Editor, AFTER migration_v7.sql. Safe to re-run.
-- Then run check_migration_v8.sql: every row should say true.
-- =========================================================================

-- 1) MEASUREMENT REQUESTS: a private link the client uses to enter their own measurements ----
create table if not exists public.measurement_requests (
  id uuid primary key default gen_random_uuid(),
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  client_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'submitted', 'cancelled', 'expired')),
  unit text not null default 'in' check (unit in ('in', 'cm')),
  note text,
  requested_by_name text,
  expires_at timestamptz not null default (now() + interval '30 days'),
  submitted_at timestamptz,
  profile_id uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists measurement_requests_token_key on public.measurement_requests (token);
create index if not exists measurement_requests_client_idx on public.measurement_requests (client_id, status);
alter table public.measurement_requests enable row level security;

-- Self-measured sets are marked, so the studio knows to check them at the fitting.
alter table public.measurement_profiles add column if not exists source text not null default 'studio';
alter table public.measurement_profiles add column if not exists verified boolean not null default true;
alter table public.measurement_profiles add column if not exists request_id uuid;

-- 2) REPEAT / ALTERATION ORDERS ---------------------------------------------------------------
alter table public.orders add column if not exists order_kind text not null default 'new';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'orders_order_kind_check') then
    alter table public.orders add constraint orders_order_kind_check check (order_kind in ('new', 'repeat', 'alteration'));
  end if;
end $$;
alter table public.orders add column if not exists repeat_of uuid references public.orders(id) on delete set null;
create index if not exists orders_repeat_of_idx on public.orders (repeat_of) where repeat_of is not null;

-- 3) MOODBOARD: pins and comments, shared by the client and the studio --------------------------
create table if not exists public.mood_pins (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  author_id uuid,
  author_name text,
  author_role text not null default 'client' check (author_role in ('client', 'staff')),
  image_url text not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists mood_pins_order_idx on public.mood_pins (order_id, created_at);
create table if not exists public.mood_comments (
  id uuid primary key default gen_random_uuid(),
  pin_id uuid not null references public.mood_pins(id) on delete cascade,
  author_id uuid,
  author_name text,
  author_role text not null default 'client' check (author_role in ('client', 'staff')),
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists mood_comments_pin_idx on public.mood_comments (pin_id, created_at);
alter table public.mood_pins enable row level security;
alter table public.mood_comments enable row level security;

-- 4) PATTERN & DESIGN LIBRARY ---------------------------------------------------------------------
create table if not exists public.design_library (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'pattern' check (kind in ('pattern', 'sketch', 'swatch', 'note')),
  tags text[] not null default '{}',
  fabric text,
  notes text,
  images text[] not null default '{}',
  source_order_id uuid references public.orders(id) on delete set null,
  archived boolean not null default false,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists design_library_tags_idx on public.design_library using gin (tags);
create table if not exists public.order_library (
  order_id uuid not null references public.orders(id) on delete cascade,
  library_id uuid not null references public.design_library(id) on delete cascade,
  attached_by_name text,
  created_at timestamptz not null default now(),
  primary key (order_id, library_id)
);
alter table public.design_library enable row level security;
alter table public.order_library enable row level security;

-- Done. Run check_migration_v8.sql.
