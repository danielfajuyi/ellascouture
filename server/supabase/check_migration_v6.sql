-- Run after migration_v6.sql. Every row should say ok = true.
select 'transactions.receipt_url' as item, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transactions' and column_name = 'receipt_url') as ok
union all select 'transactions.vat_ngn', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transactions' and column_name = 'vat_ngn')
union all select 'vendors table', to_regclass('public.vendors') is not null
union all select 'purchase_orders table', to_regclass('public.purchase_orders') is not null
union all select 'purchase_order_items table', to_regclass('public.purchase_order_items') is not null
union all select 'po_payments table', to_regclass('public.po_payments') is not null
union all select 'reviews table', to_regclass('public.reviews') is not null
union all select 'orders.inv_currency', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'inv_currency')
union all select 'function receive_po', exists (select 1 from pg_proc where proname = 'receive_po')
union all select 'function pay_po', exists (select 1 from pg_proc where proname = 'pay_po');
