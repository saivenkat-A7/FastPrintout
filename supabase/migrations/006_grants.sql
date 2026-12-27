-- =====================================================================
-- FastPrintout — Migration 006: Table, Sequence & Function Grants
-- Fixes "permission denied for table ..." on hardened Supabase projects
-- RLS policies remain enabled and continue enforcing row-level security.
-- =====================================================================

-- Schema usage
grant usage on schema public to anon, authenticated, service_role;

-- Backend service_role (bypasses RLS; required for Express server API)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Authenticated customers/staff (restricted by RLS policies)
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin() to authenticated, anon;
grant execute on function public.is_staff() to authenticated, anon;

-- Public read-only tables (pricing, service_fees, shop_settings — restricted by RLS)
grant select on table public.pricing to anon;
grant select on table public.service_fees to anon;
grant select on table public.shop_settings to anon;

-- Default privileges for any future tables created in public
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;
