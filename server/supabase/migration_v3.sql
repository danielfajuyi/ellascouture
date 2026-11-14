-- Run ONCE in the Supabase SQL editor (after migration_v2.sql).
-- Adds appointment reminders and gift card redemption on orders.

alter table bookings add column if not exists reminder_sent boolean not null default false;

-- Applies a gift card balance to an order, atomically.
create or replace function redeem_gift_card(p_code text, p_order uuid, p_user uuid) returns numeric
language plpgsql as $$
declare g gift_cards%rowtype; o orders%rowtype; due numeric; amt numeric;
begin
  select * into g from gift_cards where code = upper(trim(p_code)) for update;
  if not found or g.status <> 'active' then raise exception 'Gift card not found or not active yet'; end if;
  if g.balance_ngn <= 0 then raise exception 'This gift card has no balance left'; end if;
  select * into o from orders where id = p_order for update;
  if not found or o.client_id <> p_user then raise exception 'Order not found'; end if;
  if coalesce(o.total_ngn, 0) <= 0 then raise exception 'This order has not been priced yet'; end if;
  due := o.total_ngn - o.paid_ngn;
  if due <= 0 then raise exception 'This order is already paid'; end if;
  amt := least(g.balance_ngn, due);
  update gift_cards set balance_ngn = balance_ngn - amt where id = g.id;
  update orders set paid_ngn = paid_ngn + amt,
    status = case when materials_deducted then status
                  when paid_ngn + amt >= coalesce(total_ngn, 0) then 'paid' else 'deposit_paid' end
  where id = o.id;
  insert into payments (reference, kind, order_id, user_id, amount_ngn, status, paid_at)
    values ('GC-' || g.code || '-' || to_char(now(), 'YYYYMMDDHH24MISS'), 'order', o.id, p_user, amt, 'success', now());
  return amt;
end $$;
revoke all on function redeem_gift_card(text, uuid, uuid) from public, anon, authenticated;
