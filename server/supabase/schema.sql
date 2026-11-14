-- Run in the Supabase SQL editor.
-- RLS is ON with no policies: only the Express API (service role) can read/write.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text, phone text,
  role text not null default 'client' check (role in ('client','admin','tailor')),
  created_at timestamptz default now()
);
create table products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null, name text not null, category text, description text,
  price_ngn numeric not null,
  images text[] default '{}', sizes text[] default '{XS,S,M,L,XL}',
  custom_fit boolean default false, in_stock boolean default true,
  created_at timestamptz default now()
);
create table orders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references profiles(id),
  product_id uuid references products(id),
  type text not null check (type in ('rtw','custom')),
  stage text not null default 'Consultation',
  status text not null default 'requested',
  size text, total_ngn numeric,
  details jsonb default '{}', measurements jsonb default '{}',
  inspiration_urls text[] default '{}',
  assigned_to text, due_date date,
  created_at timestamptz default now()
);
create table measurement_profiles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references profiles(id),
  name text, values jsonb not null, created_at timestamptz default now()
);
create table materials (
  id uuid primary key default gen_random_uuid(),
  name text not null, category text, unit text default 'pcs',
  stock numeric not null default 0 check (stock >= 0),
  reorder_level numeric default 0, unit_cost_ngn numeric default 0,
  created_at timestamptz default now()
);
create table order_materials (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  material_id uuid references materials(id), qty numeric not null
);
create table tasks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  assignee text, milestone text, due_date date,
  labor_cost_ngn numeric default 0, done boolean default false,
  created_at timestamptz default now()
);
create table transactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income','expense')),
  category text, amount_ngn numeric not null, description text,
  order_id uuid references orders(id), created_at timestamptz default now()
);
create table gift_cards (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  amount_ngn numeric not null, balance_ngn numeric not null,
  status text not null default 'pending' check (status in ('pending','active','void')),
  buyer_id uuid references profiles(id),
  recipient_name text, recipient_contact text, sender_name text, message text, send_on date,
  created_at timestamptz default now()
);
create table bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  type text, date date not null, slot text not null,
  name text, phone text, email text, notes text,
  status text not null default 'booked',
  created_at timestamptz default now()
);
create unique index one_booking_per_slot on bookings (date, slot) where status <> 'cancelled';
create table contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text, email text, phone text, subject text, message text,
  created_at timestamptz default now()
);

-- Create a profile row on signup
create function handle_new_user() returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, full_name) values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Atomic stock helpers (stock can never go below zero)
create function adjust_material(p_id uuid, p_delta numeric) returns void language sql as
$$ update materials set stock = stock + p_delta where id = p_id $$;

create function confirm_order(p_order uuid, p_items jsonb) returns void language plpgsql as $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    update materials set stock = stock - (it->>'qty')::numeric where id = (it->>'material_id')::uuid;
    insert into order_materials (order_id, material_id, qty)
      values (p_order, (it->>'material_id')::uuid, (it->>'qty')::numeric);
  end loop;
  update orders set status = 'confirmed' where id = p_order;
end $$;

revoke all on function adjust_material(uuid, numeric), confirm_order(uuid, jsonb) from public, anon, authenticated;

alter table profiles enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table measurement_profiles enable row level security;
alter table materials enable row level security;
alter table order_materials enable row level security;
alter table tasks enable row level security;
alter table transactions enable row level security;
alter table gift_cards enable row level security;
alter table bookings enable row level security;
alter table contact_messages enable row level security;

-- Sample products (replace with real ones)
insert into products (slug, name, category, description, price_ngn, custom_fit) values
 ('sample-gown','Sample Gown','Gowns','Replace with a real product.',250000,true),
 ('sample-dress','Sample Dress','Dresses','Replace with a real product.',120000,true),
 ('sample-set','Sample Two-piece','Two-piece sets','Replace with a real product.',95000,false),
 ('sample-skirt','Sample Skirt','Tops & skirts','Replace with a real product.',60000,false);
