-- Every row should say true.
select 'measurement_requests table' as what, to_regclass('public.measurement_requests') is not null as ok
union all select 'measurement_profiles: source, verified, request_id', (select count(*) = 3 from information_schema.columns where table_schema = 'public' and table_name = 'measurement_profiles' and column_name in ('source', 'verified', 'request_id'))
union all select 'orders: order_kind, repeat_of', (select count(*) = 2 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name in ('order_kind', 'repeat_of'))
union all select 'mood_pins table', to_regclass('public.mood_pins') is not null
union all select 'mood_comments table', to_regclass('public.mood_comments') is not null
union all select 'design_library table', to_regclass('public.design_library') is not null
union all select 'order_library table', to_regclass('public.order_library') is not null
union all select 'row level security on the new tables', (select bool_and(relrowsecurity) from pg_class where oid in ('public.measurement_requests'::regclass, 'public.mood_pins'::regclass, 'public.mood_comments'::regclass, 'public.design_library'::regclass, 'public.order_library'::regclass));
