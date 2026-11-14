-- Run in Supabase SQL editor to add client notes support
alter table profiles add column if not exists notes text;
alter table profiles add column if not exists email text;

