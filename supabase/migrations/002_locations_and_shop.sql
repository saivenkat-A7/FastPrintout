-- =====================================================================
-- QuickPrint — Migration 002: Extended Locations, Delivery & Shop Settings
-- Safe to run after 001_initial_schema.sql in Supabase SQL Editor
-- =====================================================================

-- 1) Extend addresses with complete Indian delivery form fields
alter table public.addresses
  add column if not exists customer_name text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists state text not null default 'Andhra Pradesh',
  add column if not exists pin_code text not null default '',
  add column if not exists delivery_instructions text not null default '';

-- 2) Link orders to saved addresses, pickup slot, and delivery coordinates
alter table public.print_orders
  add column if not exists address_id uuid references public.addresses(id) on delete set null,
  add column if not exists pickup_slot text not null default '',
  add column if not exists delivery_lat double precision,
  add column if not exists delivery_lng double precision;

-- 3) Configurable shop location & collection slots (editable later by admin)
create table if not exists public.shop_settings (
  id integer primary key default 1 check (id = 1),
  shop_name text not null default 'FastPrintout Express Hub',
  shop_address text not null default 'Masahebpeta, Payakaropeta mandalam, Tuni, Andhra Pradesh 531127, Near Hanuman Temple',
  hours text not null default 'Mon – Sun: 8:30 AM – 9:30 PM',
  latitude double precision not null default 17.349,
  longitude double precision not null default 82.556,
  max_delivery_km double precision not null default 8,
  pickup_slots jsonb not null default '["ASAP (15-30 min)", "10:00 AM - 11:00 AM", "12:00 PM - 1:00 PM", "3:00 PM - 4:00 PM", "5:30 PM - 6:30 PM", "7:30 PM - 8:30 PM"]'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.shop_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.shop_settings enable row level security;

drop policy if exists "shop_settings_public_read" on public.shop_settings;
create policy "shop_settings_public_read"
  on public.shop_settings for select
  using (true);

drop policy if exists "shop_settings_admin_manage" on public.shop_settings;
create policy "shop_settings_admin_manage"
  on public.shop_settings for all
  using (public.is_admin())
  with check (public.is_admin());
