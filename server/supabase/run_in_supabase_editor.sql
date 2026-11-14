-- =========================================================================
-- ELLA'S COUTURE — COMPLETE MASTER SQL MIGRATION
-- Run this ONCE in your Supabase SQL Editor (https://supabase.com/dashboard/project/hefrlenamihlyedgeswl/sql)
-- Safe and idempotent: can be run on fresh or existing databases without data loss.
-- =========================================================================

-- 1) FIX USER SIGN-UP TRIGGER (Resolves: "Database error saving/creating new user")
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;
  return new;
exception when others then
  return new; -- never abort auth.users insert if profile creation fails (the Express API ensures/creates it)
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2) PROFILES TABLE (Extend with notes and email if missing)
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  phone text,
  role text not null default 'client' check (role in ('client','admin','tailor')),
  notes text,
  email text,
  created_at timestamptz default now()
);
alter table public.profiles add column if not exists notes text;
alter table public.profiles add column if not exists email text;

-- Backfill profiles for existing auth users
insert into public.profiles (id, full_name, email)
select id, coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name'), email from auth.users
on conflict (id) do update set email = excluded.email where profiles.email is null;

-- 3) PRODUCTS & BILL OF MATERIALS
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text,
  description text,
  price_ngn numeric not null,
  images text[] default '{}',
  sizes text[] default '{XS,S,M,L,XL}',
  custom_fit boolean default false,
  in_stock boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  unit text default 'pcs',
  stock numeric not null default 0 check (stock >= 0),
  reorder_level numeric default 0,
  unit_cost_ngn numeric default 0,
  notes text,
  created_at timestamptz default now()
);
alter table public.materials add column if not exists notes text;

create table if not exists public.product_materials (
  product_id uuid references public.products(id) on delete cascade,
  material_id uuid references public.materials(id) on delete restrict,
  qty numeric not null check (qty > 0),
  primary key (product_id, material_id)
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  delta numeric not null,
  reason text,
  order_id uuid,
  created_at timestamptz default now()
);

-- 4) ORDERS & TAILORING
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id),
  product_id uuid references public.products(id),
  type text not null check (type in ('rtw','custom')),
  stage text not null default 'Consultation',
  status text not null default 'requested',
  size text,
  total_ngn numeric,
  paid_ngn numeric not null default 0,
  materials_deducted boolean not null default false,
  details jsonb default '{}',
  measurements jsonb default '{}',
  inspiration_urls text[] default '{}',
  assigned_to text,
  due_date date,
  created_at timestamptz default now()
);
alter table public.orders add column if not exists paid_ngn numeric not null default 0;
alter table public.orders add column if not exists materials_deducted boolean not null default false;

create table if not exists public.order_materials (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  material_id uuid references public.materials(id),
  qty numeric not null
);

create table if not exists public.measurement_profiles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id),
  name text,
  values jsonb not null,
  created_at timestamptz default now()
);

create table if not exists public.fitting_media (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  url text not null,
  kind text not null default 'image',
  caption text,
  created_at timestamptz default now()
);

-- 5) TASKS & FINANCE
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  assignee text,
  milestone text,
  due_date date,
  labor_cost_ngn numeric default 0,
  done boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income','expense')),
  category text,
  amount_ngn numeric not null,
  description text,
  order_id uuid references public.orders(id),
  occurred_on date not null default current_date,
  reference text,
  created_at timestamptz default now()
);
alter table public.transactions add column if not exists occurred_on date not null default current_date;
alter table public.transactions add column if not exists reference text;
create unique index if not exists transactions_reference_key on public.transactions (reference);

create table if not exists public.gift_cards (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  amount_ngn numeric not null,
  balance_ngn numeric not null,
  status text not null default 'pending' check (status in ('pending','active','void')),
  buyer_id uuid references public.profiles(id),
  recipient_name text,
  recipient_contact text,
  sender_name text,
  message text,
  send_on date,
  created_at timestamptz default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  kind text not null check (kind in ('order','gift_card')),
  order_id uuid references public.orders(id),
  gift_card_id uuid references public.gift_cards(id),
  user_id uuid references public.profiles(id),
  amount_ngn numeric not null,
  status text not null default 'pending' check (status in ('pending','success','failed')),
  paid_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  type text,
  date date not null,
  slot text not null,
  name text,
  phone text,
  email text,
  notes text,
  status text not null default 'booked',
  reminder_sent boolean not null default false,
  created_at timestamptz default now()
);
alter table public.bookings add column if not exists reminder_sent boolean not null default false;
create unique index if not exists one_booking_per_slot on public.bookings (date, slot) where status <> 'cancelled';

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text,
  phone text,
  subject text,
  message text,
  created_at timestamptz default now()
);

create table if not exists public.message_log (
  id uuid primary key default gen_random_uuid(),
  channel text,
  to_addr text,
  body text,
  status text,
  error text,
  sent_by uuid,
  created_at timestamptz default now()
);

-- 6) STORED PROCEDURES / FUNCTIONS
create or replace function public.adjust_material(p_id uuid, p_delta numeric, p_reason text default 'Manual adjustment', p_order uuid default null)
returns void language plpgsql as $$
begin
  update public.materials set stock = stock + p_delta where id = p_id;
  insert into public.stock_movements (material_id, delta, reason, order_id) values (p_id, p_delta, p_reason, p_order);
end $$;

create or replace function public.confirm_order(p_order uuid, p_items jsonb) returns void language plpgsql as $$
declare it jsonb; done boolean;
begin
  select materials_deducted into done from public.orders where id = p_order for update;
  if done is null then raise exception 'Order not found'; end if;
  if done then raise exception 'Materials were already deducted for this order'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    perform public.adjust_material((it->>'material_id')::uuid, -((it->>'qty')::numeric), 'Order ' || left(p_order::text, 8), p_order);
    insert into public.order_materials (order_id, material_id, qty)
      values (p_order, (it->>'material_id')::uuid, (it->>'qty')::numeric);
  end loop;
  insert into public.transactions (type, category, amount_ngn, description, order_id, reference)
    select 'expense', 'Materials', sum(m.unit_cost_ngn * om.qty), 'Materials for order ' || left(p_order::text, 8), p_order, 'mat:' || p_order::text
    from public.order_materials om join public.materials m on m.id = om.material_id
    where om.order_id = p_order having sum(m.unit_cost_ngn * om.qty) > 0
    on conflict do nothing;
  update public.orders set status = 'confirmed', materials_deducted = true where id = p_order;
end $$;

create or replace function public.redeem_gift_card(p_code text, p_order uuid, p_user uuid) returns numeric
language plpgsql as $$
declare g gift_cards%rowtype; o orders%rowtype; due numeric; amt numeric;
begin
  select * into g from public.gift_cards where code = upper(trim(p_code)) for update;
  if not found or g.status <> 'active' then raise exception 'Gift card not found or not active yet'; end if;
  if g.balance_ngn <= 0 then raise exception 'This gift card has no balance left'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or o.client_id <> p_user then raise exception 'Order not found'; end if;
  if coalesce(o.total_ngn, 0) <= 0 then raise exception 'This order has not been priced yet'; end if;
  due := o.total_ngn - o.paid_ngn;
  if due <= 0 then raise exception 'This order is already paid'; end if;
  amt := least(g.balance_ngn, due);
  update public.gift_cards set balance_ngn = balance_ngn - amt where id = g.id;
  update public.orders set paid_ngn = paid_ngn + amt,
    status = case when materials_deducted then status
                  when paid_ngn + amt >= coalesce(total_ngn, 0) then 'paid' else 'deposit_paid' end
  where id = o.id;
  insert into public.payments (reference, kind, order_id, user_id, amount_ngn, status, paid_at)
    values ('GC-' || g.code || '-' || to_char(now(), 'YYYYMMDDHH24MISS'), 'order', o.id, p_user, amt, 'success', now());
  return amt;
end $$;

-- Revoke dangerous public execution
revoke all on function public.adjust_material(uuid, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.confirm_order(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.redeem_gift_card(text, uuid, uuid) from public, anon, authenticated;

-- Enable RLS across all tables
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.materials enable row level security;
alter table public.product_materials enable row level security;
alter table public.stock_movements enable row level security;
alter table public.orders enable row level security;
alter table public.order_materials enable row level security;
alter table public.measurement_profiles enable row level security;
alter table public.fitting_media enable row level security;
alter table public.tasks enable row level security;
alter table public.transactions enable row level security;
alter table public.gift_cards enable row level security;
alter table public.payments enable row level security;
alter table public.bookings enable row level security;
alter table public.contact_messages enable row level security;
alter table public.message_log enable row level security;

