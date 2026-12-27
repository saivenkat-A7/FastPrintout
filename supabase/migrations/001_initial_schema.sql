-- =====================================================================
-- QuickPrint — Supabase PostgreSQL Initial Schema & RLS Policies
-- Migration: 001_initial_schema.sql
-- Safe to run inside Supabase SQL Editor (idempotent where possible)
-- =====================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. USERS (profile table linked 1:1 with auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  phone text not null default '',
  preferred_language text not null default 'en' check (preferred_language in ('en', 'te')),
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

-- Automatically provision public.users row when a Supabase Auth user signs up
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, full_name, email, phone, preferred_language, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    case when (new.raw_user_meta_data ->> 'preferred_language') = 'te' then 'te' else 'en' end,
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Helper function for RLS admin checks (avoids infinite recursion on public.users)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------
-- 2. PRICING & SERVICE FEES (server-authoritative rate card)
-- ---------------------------------------------------------------------
create table if not exists public.pricing (
  id uuid primary key default gen_random_uuid(),
  print_type text not null check (print_type in ('bw', 'color')),
  paper_size text not null check (paper_size in ('A4', 'A3', 'Legal')),
  print_sides text not null default 'single' check (print_sides in ('single', 'double')),
  price_per_page numeric(10, 2) not null check (price_per_page >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (print_type, paper_size, print_sides)
);

create table if not exists public.service_fees (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('binding', 'delivery', 'scanning', 'order')),
  code text not null unique,
  label text not null,
  amount numeric(10, 2) not null check (amount >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Seed configurable sample pricing (idempotent)
insert into public.pricing (print_type, paper_size, print_sides, price_per_page, active) values
  ('bw',    'A4',    'single', 2.00,  true),
  ('bw',    'A4',    'double', 1.50,  true),
  ('color', 'A4',    'single', 10.00, true),
  ('color', 'A4',    'double', 8.00,  true),
  ('bw',    'A3',    'single', 5.00,  true),
  ('bw',    'A3',    'double', 4.00,  true),
  ('color', 'A3',    'single', 20.00, true),
  ('color', 'A3',    'double', 16.00, true),
  ('bw',    'Legal', 'single', 3.00,  true),
  ('bw',    'Legal', 'double', 2.25,  true),
  ('color', 'Legal', 'single', 12.00, true),
  ('color', 'Legal', 'double', 10.00, true)
on conflict (print_type, paper_size, print_sides) do nothing;

insert into public.service_fees (category, code, label, amount, active) values
  ('binding',  'none',      'No Binding',          0.00,  true),
  ('binding',  'staple',    'Corner Stapled',      5.00,  true),
  ('binding',  'spiral',    'Spiral Binding',      35.00, true),
  ('binding',  'softcover', 'Soft Cover Binding',  70.00, true),
  ('delivery', 'pickup',    'Store Pickup',        0.00,  true),
  ('delivery', 'near',      'Within 2 km',         25.00, true),
  ('delivery', 'mid',       '2 - 5 km',            40.00, true),
  ('delivery', 'far',       '5 - 8 km',            60.00, true)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------
-- 3. ADDRESSES
-- ---------------------------------------------------------------------
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  house_number text not null default '',
  village text not null default '',
  district text not null default '',
  landmark text not null default '',
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now()
);

create index if not exists idx_addresses_user_id on public.addresses(user_id);

-- ---------------------------------------------------------------------
-- 4. PRINT ORDERS
-- ---------------------------------------------------------------------
create table if not exists public.print_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references public.users(id) on delete set null,
  guest_name text not null default '',
  guest_phone text not null default '',
  guest_email text not null default '',
  idempotency_key text unique,
  print_type text not null check (print_type in ('bw', 'color')),
  paper_size text not null check (paper_size in ('A4', 'A3', 'Legal')),
  print_sides text not null check (print_sides in ('single', 'double')),
  orientation text not null default 'portrait' check (orientation in ('portrait', 'landscape')),
  binding text not null default 'none',
  copies integer not null check (copies >= 1 and copies <= 500),
  selected_pages jsonb not null default '[]'::jsonb,
  total_pages integer not null check (total_pages >= 1),
  items_breakdown jsonb not null default '[]'::jsonb,
  printing_cost numeric(10, 2) not null default 0,
  duplex_savings numeric(10, 2) not null default 0,
  binding_cost numeric(10, 2) not null default 0,
  delivery_fee numeric(10, 2) not null default 0,
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  order_status text not null default 'received'
    check (order_status in ('received', 'reviewing', 'printing', 'ready', 'out_for_delivery', 'completed', 'cancelled')),
  delivery_type text not null default 'pickup' check (delivery_type in ('pickup', 'delivery')),
  delivery_zone text not null default 'near',
  delivery_address text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_print_orders_user_id on public.print_orders(user_id);
create index if not exists idx_print_orders_status on public.print_orders(order_status);
create index if not exists idx_print_orders_created_at on public.print_orders(created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_print_orders_updated_at on public.print_orders;
create trigger trg_print_orders_updated_at
  before update on public.print_orders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 5. PRINT FILES (private metadata referencing private Supabase Storage)
-- ---------------------------------------------------------------------
create table if not exists public.print_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.print_orders(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  original_filename text not null,
  storage_path text not null unique,
  file_type text not null check (file_type in ('application/pdf', 'image/jpeg', 'image/png')),
  file_size bigint not null check (file_size > 0 and file_size <= 26214400),
  page_count integer not null default 1 check (page_count >= 1),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '72 hours')
);

create index if not exists idx_print_files_order_id on public.print_files(order_id);
create index if not exists idx_print_files_user_id on public.print_files(user_id);
create index if not exists idx_print_files_expires_at on public.print_files(expires_at);

-- ---------------------------------------------------------------------
-- 6. PAYMENTS (table ready for upcoming payment gateway phase)
-- ---------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.print_orders(id) on delete cascade,
  payment_reference text not null default '',
  amount numeric(10, 2) not null check (amount >= 0),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  payment_method text not null default 'pay_on_pickup',
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_order_id on public.payments(order_id);

-- ---------------------------------------------------------------------
-- 7. PRIVATE STORAGE BUCKET (quickprint-documents)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quickprint-documents',
  'quickprint-documents',
  false,
  26214400,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 26214400,
      allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png'];

-- ---------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (RLS) POLICIES
-- ---------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.pricing enable row level security;
alter table public.service_fees enable row level security;
alter table public.addresses enable row level security;
alter table public.print_orders enable row level security;
alter table public.print_files enable row level security;
alter table public.payments enable row level security;

-- USERS: users can view/update their own profile (cannot self-promote to admin); admins see all
create policy "users_select_own_or_admin"
  on public.users for select
  using (auth.uid() = id or public.is_admin());

create policy "users_update_own_safe"
  on public.users for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select u.role from public.users u where u.id = auth.uid()));

-- PRICING & SERVICE FEES: public read active rows; admin write
create policy "pricing_public_read"
  on public.pricing for select
  using (active = true or public.is_admin());

create policy "pricing_admin_manage"
  on public.pricing for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "service_fees_public_read"
  on public.service_fees for select
  using (active = true or public.is_admin());

create policy "service_fees_admin_manage"
  on public.service_fees for all
  using (public.is_admin())
  with check (public.is_admin());

-- ADDRESSES: owner-only CRUD (admins can read)
create policy "addresses_owner_all"
  on public.addresses for all
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id);

-- PRINT ORDERS: owner or admin can view; only owner can cancel via API; admin manages all
create policy "orders_select_owner_or_admin"
  on public.print_orders for select
  using (auth.uid() = user_id or public.is_admin());

create policy "orders_admin_update"
  on public.print_orders for update
  using (public.is_admin())
  with check (public.is_admin());

-- PRINT FILES: owner or admin only — NEVER public
create policy "files_select_owner_or_admin"
  on public.print_files for select
  using (auth.uid() = user_id or public.is_admin());

create policy "files_delete_owner_or_admin"
  on public.print_files for delete
  using (auth.uid() = user_id or public.is_admin());

-- PAYMENTS: owner of parent order or admin can view
create policy "payments_select_owner_or_admin"
  on public.payments for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.print_orders o
      where o.id = payments.order_id and o.user_id = auth.uid()
    )
  );

-- STORAGE POLICIES (defense-in-depth; backend also enforces signed URLs via service role)
drop policy if exists "qp_docs_owner_read" on storage.objects;
create policy "qp_docs_owner_read"
  on storage.objects for select
  using (
    bucket_id = 'quickprint-documents'
    and (
      public.is_admin()
      or (auth.uid() is not null and (storage.foldername(name))[1] = auth.uid()::text)
    )
  );

drop policy if exists "qp_docs_owner_insert" on storage.objects;
create policy "qp_docs_owner_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'quickprint-documents'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "qp_docs_owner_delete" on storage.objects;
create policy "qp_docs_owner_delete"
  on storage.objects for delete
  using (
    bucket_id = 'quickprint-documents'
    and (
      public.is_admin()
      or (auth.uid() is not null and (storage.foldername(name))[1] = auth.uid()::text)
    )
  );
