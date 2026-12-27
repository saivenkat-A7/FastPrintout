-- =====================================================================
-- FastPrintout — Migration 005: Secure Order ID + OTP Handover System
-- Safe to run after 001, 002, 003, and 004 in Supabase SQL Editor
-- =====================================================================

-- 1) Allow 'delivery' staff role alongside 'customer' and 'admin'
alter table public.users drop constraint if exists users_role_check;
alter table public.users
  add constraint users_role_check check (role in ('customer', 'delivery', 'admin'));

-- 2) Atomic daily Order ID counter (produces FPYYYYMMDD0001 without duplicates)
create table if not exists public.fp_order_sequences (
  seq_date date primary key,
  last_value integer not null default 0
);

create or replace function public.generate_fp_order_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_seq integer;
begin
  insert into public.fp_order_sequences (seq_date, last_value)
  values (v_today, 1)
  on conflict (seq_date)
  do update set last_value = public.fp_order_sequences.last_value + 1
  returning last_value into v_seq;

  return 'FP' || to_char(v_today, 'YYYYMMDD') || lpad(v_seq::text, 4, '0');
end;
$$;

-- 3) Handover & OTP columns on existing print_orders table (preserves all records)
alter table public.print_orders
  add column if not exists otp_hash text,
  add column if not exists otp_ciphertext text,
  add column if not exists otp_expires_at timestamptz,
  add column if not exists otp_verified_at timestamptz,
  add column if not exists otp_consumed_at timestamptz,
  add column if not exists verification_attempts integer not null default 0,
  add column if not exists verification_blocked_until timestamptz,
  add column if not exists verified_by_admin_id uuid references public.users(id) on delete set null,
  add column if not exists assigned_staff_id uuid references public.users(id) on delete set null,
  add column if not exists handover_type text not null default 'pickup'
    check (handover_type in ('pickup', 'delivery')),
  add column if not exists handover_status text not null default 'awaiting_customer'
    check (handover_status in ('awaiting_customer', 'otp_verified', 'received_by_customer'));

create index if not exists idx_print_orders_handover_status on public.print_orders(handover_status);
create index if not exists idx_print_orders_assigned_staff on public.print_orders(assigned_staff_id);
create index if not exists idx_print_orders_order_number_upper on public.print_orders (upper(order_number));

-- 4) Handover verification audit history (NEVER stores OTP values)
create table if not exists public.order_handover_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete cascade,
  order_number text not null default '',
  staff_id uuid references public.users(id) on delete set null,
  handover_type text not null default 'pickup' check (handover_type in ('pickup', 'delivery')),
  event_type text not null,
  result text not null check (result in ('success', 'failed', 'blocked', 'expired', 'issued', 'regenerated')),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_handover_history_order_id
  on public.order_handover_history(order_id, created_at desc);

-- 5) Helper for RLS staff checks (admin or delivery)
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role in ('admin', 'delivery') and is_disabled = false
  );
$$;

-- 6) Row Level Security
alter table public.fp_order_sequences enable row level security;
alter table public.order_handover_history enable row level security;

drop policy if exists "sequences_admin_only" on public.fp_order_sequences;
create policy "sequences_admin_only"
  on public.fp_order_sequences for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "handover_history_select" on public.order_handover_history;
create policy "handover_history_select"
  on public.order_handover_history for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.print_orders o
      where o.id = order_handover_history.order_id
        and (o.user_id = auth.uid() or o.assigned_staff_id = auth.uid())
    )
  );

drop policy if exists "handover_history_staff_insert" on public.order_handover_history;
create policy "handover_history_staff_insert"
  on public.order_handover_history for insert
  with check (public.is_staff());

-- 7) Atomic server-side verification consumption helper (prevents race/double handover)
create or replace function public.consume_order_handover_otp(
  p_order_id uuid,
  p_staff_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  update public.print_orders
  set
    otp_verified_at = now(),
    otp_consumed_at = now(),
    otp_ciphertext = null,
    verified_by_admin_id = p_staff_id,
    handover_status = 'received_by_customer',
    order_status = 'completed',
    verification_blocked_until = null,
    updated_at = now()
  where id = p_order_id
    and otp_consumed_at is null
    and handover_status <> 'received_by_customer'
    and (otp_expires_at is null or otp_expires_at > now());

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;
