-- Every row should say true.
select 'orders: event + contract columns' as what, (select count(*) = 6 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name in ('event_date', 'event_name', 'requires_contract', 'production_started_on', 'timeline_overrides', 'quote_request_id')) as ok
union all select 'quote_requests table', to_regclass('public.quote_requests') is not null
union all select 'contract_templates table', to_regclass('public.contract_templates') is not null
union all select 'agreements table', to_regclass('public.agreements') is not null
union all select 'agreements are append-only (guard trigger)', exists (select 1 from pg_trigger where tgname = 'agreements_guard_trg' and not tgisinternal)
union all select 'a starter contract exists', exists (select 1 from public.contract_templates)
union all select 'row level security on agreements', (select relrowsecurity from pg_class where oid = 'public.agreements'::regclass);
