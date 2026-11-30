-- Run after migration_v5.sql. Every row should say ok = true.
select 'profiles.staff_role' as item, exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'staff_role') as ok
union all select 'team_members.user_id', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'team_members' and column_name = 'user_id')
union all select 'audit_log table', to_regclass('public.audit_log') is not null
union all select 'audit_log is append-only (trigger)', exists (select 1 from pg_trigger where tgname = 'audit_no_change')
union all select 'admin_mfa table', to_regclass('public.admin_mfa') is not null
union all select 'followup_log table', to_regclass('public.followup_log') is not null
union all select 'bookings.reschedule_count', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'bookings' and column_name = 'reschedule_count');
