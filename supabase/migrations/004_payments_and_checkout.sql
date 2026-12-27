-- =====================================================================
-- QuickPrint — Migration 004: Checkout, Razorpay Test Payments & Webhooks
-- Safe to run after 001, 002, and 003 migrations in Supabase SQL Editor
-- =====================================================================

-- 1) Extend payments with Razorpay transaction tracking & idempotency
alter table public.payments
  add column if not exists gateway text not null default 'offline',
  add column if not exists currency text not null default 'INR',
  add column if not exists razorpay_order_id text unique,
  add column if not exists razorpay_payment_id text unique,
  add column if not exists razorpay_signature text,
  add column if not exists verified_at timestamptz,
  add column if not exists failure_reason text not null default '',
  add column if not exists idempotency_key text unique,
  add column if not exists refund_reference text not null default '',
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- 2) Order payment status & estimated preparation time
alter table public.print_orders
  add column if not exists payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded', 'cancelled')),
  add column if not exists estimated_prep_minutes integer not null default 25;

-- 3) Admin-configurable offline payment toggles & prep time
alter table public.shop_settings
  add column if not exists cod_enabled boolean not null default true,
  add column if not exists pay_at_shop_enabled boolean not null default true,
  add column if not exists estimated_prep_minutes integer not null default 25;

-- 4) Webhook deduplication / idempotency log
create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  event_type text not null,
  razorpay_order_id text not null default '',
  razorpay_payment_id text not null default '',
  status text not null default 'processed',
  created_at timestamptz not null default now()
);

create index if not exists idx_webhook_events_type on public.payment_webhook_events(event_type);

alter table public.payment_webhook_events enable row level security;

drop policy if exists "webhooks_admin_only" on public.payment_webhook_events;
create policy "webhooks_admin_only"
  on public.payment_webhook_events for all
  using (public.is_admin())
  with check (public.is_admin());
