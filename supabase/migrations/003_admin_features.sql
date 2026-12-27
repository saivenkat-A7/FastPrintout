-- =====================================================================
-- QuickPrint — Migration 003: Admin Dashboard, Audit Logs & Retention
-- Safe to run after 001_initial_schema.sql and 002_locations_and_shop.sql
-- =====================================================================

-- 1) Customer disable / restrict flag
alter table public.users
  add column if not exists is_disabled boolean not null default false;

-- 2) Document processing & AI warning metadata
alter table public.print_files
  add column if not exists processed boolean not null default false,
  add column if not exists processed_at timestamptz,
  add column if not exists ai_warnings jsonb not null default '[]'::jsonb;

-- 3) Shop settings: delivery availability & retention configuration
alter table public.shop_settings
  add column if not exists delivery_enabled boolean not null default true,
  add column if not exists retention_hours integer not null default 72 check (retention_hours >= 1 and retention_hours <= 720);

-- 4) Expand category constraint & add configurable service fees (scanning & minimum order amount)
alter table public.service_fees drop constraint if exists service_fees_category_check;
alter table public.service_fees
  add constraint service_fees_category_check
  check (category in ('binding', 'delivery', 'scanning', 'order'));

insert into public.service_fees (category, code, label, amount, active) values
  ('scanning', 'scan_per_page', 'Document Scanning (per page)', 5.00, true),
  ('order',    'min_order',     'Minimum Order Amount',         0.00, true)
on conflict (code) do nothing;

-- 5) Order status history (audit timeline)
create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete cascade,
  from_status text not null default '',
  to_status text not null,
  changed_by uuid references public.users(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_order_status_history_order_id
  on public.order_status_history(order_id, created_at desc);

-- 6) Administrative audit logs
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs(created_at desc);

-- 7) Row Level Security
alter table public.order_status_history enable row level security;
alter table public.admin_audit_logs enable row level security;

drop policy if exists "history_select_owner_or_admin" on public.order_status_history;
create policy "history_select_owner_or_admin"
  on public.order_status_history for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.print_orders o
      where o.id = order_status_history.order_id and o.user_id = auth.uid()
    )
  );

drop policy if exists "history_admin_insert" on public.order_status_history;
create policy "history_admin_insert"
  on public.order_status_history for insert
  with check (public.is_admin());

drop policy if exists "audit_logs_admin_only" on public.admin_audit_logs;
create policy "audit_logs_admin_only"
  on public.admin_audit_logs for all
  using (public.is_admin())
  with check (public.is_admin());
