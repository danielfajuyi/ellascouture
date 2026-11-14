-- Run this ONCE in the Supabase SQL editor (works on top of schema.sql).
-- Fixes sign-up, adds payments, inventory history, finance dates, fitting media and messaging.

-- 1) FIX SIGN-UP: the old trigger could not find the "profiles" table ("Database error saving new user").
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;
  return new;
exception when others then
  return new; -- never block a signup because of the profile row (the API creates it if missing)
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
-- Create profiles for anyone who already signed up
insert into public.profiles (id, full_name)
select id, coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name') from auth.users
on conflict (id) do nothing;

-- 2) New columns
alter table orders add column if not exists paid_ngn numeric not null default 0;
alter table orders add column if not exists materials_deducted boolean not null default false;
alter table transactions add column if not exists occurred_on date not null default current_date;
alter table transactions add column if not exists reference text;
create unique index if not exists transactions_reference_key on transactions (reference);
alter table materials add column if not exists notes text;

-- 3) New tables
create table if not exists stock_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references materials(id) on delete cascade,
  delta numeric not null, reason text, order_id uuid references orders(id) on delete set null,
  created_at timestamptz default now()
);
create table if not exists product_materials (
  product_id uuid references products(id) on delete cascade,
  material_id uuid references materials(id) on delete restrict,
  qty numeric not null check (qty > 0),
  primary key (product_id, material_id)
);
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  kind text not null check (kind in ('order','gift_card')),
  order_id uuid references orders(id), gift_card_id uuid references gift_cards(id),
  user_id uuid references profiles(id),
  amount_ngn numeric not null,
  status text not null default 'pending' check (status in ('pending','success','failed')),
  paid_at timestamptz, created_at timestamptz default now()
);
create table if not exists fitting_media (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  url text not null, kind text not null default 'image', caption text,
  created_at timestamptz default now()
);
create table if not exists message_log (
  id uuid primary key default gen_random_uuid(),
  channel text, to_addr text, body text, status text, error text, sent_by uuid,
  created_at timestamptz default now()
);
alter table stock_movements enable row level security;
alter table product_materials enable row level security;
alter table payments enable row level security;
alter table fitting_media enable row level security;
alter table message_log enable row level security;

-- 4) Functions
drop function if exists adjust_material(uuid, numeric);
drop function if exists confirm_order(uuid, jsonb);

create function adjust_material(p_id uuid, p_delta numeric, p_reason text default 'Manual adjustment', p_order uuid default null)
returns void language plpgsql as $$
begin
  update materials set stock = stock + p_delta where id = p_id;
  insert into stock_movements (material_id, delta, reason, order_id) values (p_id, p_delta, p_reason, p_order);
end $$;

-- Confirms an order: deducts materials once, logs movements and books the material cost as an expense.
create function confirm_order(p_order uuid, p_items jsonb) returns void language plpgsql as $$
declare it jsonb; done boolean;
begin
  select materials_deducted into done from orders where id = p_order for update;
  if done is null then raise exception 'Order not found'; end if;
  if done then raise exception 'Materials were already deducted for this order'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    perform adjust_material((it->>'material_id')::uuid, -((it->>'qty')::numeric), 'Order ' || left(p_order::text, 8), p_order);
    insert into order_materials (order_id, material_id, qty)
      values (p_order, (it->>'material_id')::uuid, (it->>'qty')::numeric);
  end loop;
  insert into transactions (type, category, amount_ngn, description, order_id, reference)
    select 'expense', 'Materials', sum(m.unit_cost_ngn * om.qty), 'Materials for order ' || left(p_order::text, 8), p_order, 'mat:' || p_order::text
    from order_materials om join materials m on m.id = om.material_id
    where om.order_id = p_order having sum(m.unit_cost_ngn * om.qty) > 0
    on conflict do nothing;
  update orders set status = 'confirmed', materials_deducted = true where id = p_order;
end $$;

-- Marks a Paystack payment as paid, exactly once: updates the order/gift card and books the income.
create function apply_payment(p_reference text) returns text language plpgsql as $$
declare p payments%rowtype;
begin
  select * into p from payments where reference = p_reference for update;
  if not found then return 'not_found'; end if;
  if p.status = 'success' then return 'already'; end if;
  update payments set status = 'success', paid_at = now() where id = p.id;
  if p.kind = 'order' then
    update orders set paid_ngn = paid_ngn + p.amount_ngn,
      status = case when materials_deducted then status
                    when paid_ngn + p.amount_ngn >= coalesce(total_ngn, 0) then 'paid' else 'deposit_paid' end
    where id = p.order_id;
    insert into transactions (type, category, amount_ngn, description, order_id, reference)
      values ('income', 'Order payment', p.amount_ngn, 'Paystack ' || p_reference, p.order_id, p_reference) on conflict do nothing;
  else
    update gift_cards set status = 'active' where id = p.gift_card_id;
    insert into transactions (type, category, amount_ngn, description, reference)
      values ('income', 'Gift card', p.amount_ngn, 'Paystack ' || p_reference, p_reference) on conflict do nothing;
  end if;
  return 'applied';
end $$;

revoke all on function adjust_material(uuid, numeric, text, uuid), confirm_order(uuid, jsonb), apply_payment(text)
  from public, anon, authenticated;
