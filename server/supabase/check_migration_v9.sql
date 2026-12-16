-- Every row should say true.
select 'source columns (orders, bookings, contact_messages, profiles)' as what, (select count(*) = 4 from information_schema.columns where table_schema = 'public' and column_name = 'source' and table_name in ('orders', 'bookings', 'contact_messages', 'profiles')) as ok
union all select 'backup_runs table', to_regclass('public.backup_runs') is not null
union all select 'push_subscriptions table', to_regclass('public.push_subscriptions') is not null
union all select 'private "backups" storage bucket exists', exists (select 1 from storage.buckets where id = 'backups')
union all select 'the backups bucket is NOT public', coalesce((select not public from storage.buckets where id = 'backups'), false)
union all select 'row level security on the new tables', (select bool_and(relrowsecurity) from pg_class where oid in ('public.backup_runs'::regclass, 'public.push_subscriptions'::regclass));
