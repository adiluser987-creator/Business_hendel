-- ============================================================================
-- NamkeenFlow — Complete Supabase (PostgreSQL) Schema, RLS & Realtime Setup
-- ============================================================================
-- HOW TO RUN IN SUPABASE:
-- 1. Create a free project at https://supabase.com
-- 2. Open SQL Editor -> New Query
-- 3. Paste this entire file and click "Run"
-- 4. Enable Google Auth in Authentication -> Providers -> Google
-- ============================================================================

-- 1. User Profiles
create table if not exists public.user_profiles (
  uid text primary key,
  display_name text not null,
  email text not null default '',
  phone text not null default '',
  active_business_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Businesses
create table if not exists public.businesses (
  id text primary key,
  name text not null,
  owner_id text not null,
  currency text not null default 'INR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Business Roles
create table if not exists public.business_roles (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  name text not null,
  base_type text not null check (base_type in ('owner', 'production', 'packing', 'custom')),
  description text not null default '',
  permissions jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_business_roles_biz on public.business_roles(business_id);

-- 4. Business Members
create table if not exists public.business_members (
  business_id text not null references public.businesses(id) on delete cascade,
  uid text not null,
  display_name text not null,
  email text not null,
  role_id text not null,
  role_name text not null,
  base_type text not null check (base_type in ('owner', 'production', 'packing', 'custom')),
  permissions jsonb not null,
  status text not null default 'active' check (status in ('active', 'disabled')),
  invite_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, uid)
);
create index if not exists idx_business_members_uid on public.business_members(uid);

-- 5. Business Invites
create table if not exists public.business_invites (
  id text primary key,
  email text not null,
  display_name text not null,
  business_id text not null references public.businesses(id) on delete cascade,
  business_name text not null,
  role_id text not null,
  role_name text not null,
  base_type text not null check (base_type in ('owner', 'production', 'packing', 'custom')),
  permissions jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  invited_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_business_invites_email on public.business_invites(email);
create index if not exists idx_business_invites_biz on public.business_invites(business_id);

-- 6. Products & Stock
create table if not exists public.products (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  name text not null,
  category text not null check (category in ('standard', 'custom_order')),
  loose_stock_kg double precision not null default 0,
  default_price_per_kg double precision not null default 0,
  packed_counts jsonb not null default '{"plain05kg":0,"plain1kg":0,"named05kg":0,"named1kg":0,"other05kg":0,"other1kg":0}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_products_biz on public.products(business_id);

-- 7. Raw Materials (Kacho Mall)
create table if not exists public.raw_materials (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  name text not null,
  category text not null check (category in ('ingredient', 'packaging', 'fuel')),
  unit text not null check (unit in ('kg', 'liter', 'pcs')),
  current_stock double precision not null default 0,
  min_threshold double precision not null default 0,
  cost_per_unit double precision not null default 0,
  supplier_name text not null default '',
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_raw_materials_biz on public.raw_materials(business_id);

-- 8. Raw Material Logs
create table if not exists public.raw_material_logs (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  material_id text not null,
  material_name text not null,
  type text not null check (type in ('purchase', 'usage', 'adjustment')),
  quantity double precision not null,
  unit text not null check (unit in ('kg', 'liter', 'pcs')),
  note text not null default '',
  recorded_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_raw_material_logs_biz on public.raw_material_logs(business_id, created_at desc);

-- 9. Production Orders
create table if not exists public.production_orders (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  product_id text not null,
  product_name text not null,
  target_kg double precision not null,
  produced_kg double precision not null default 0,
  order_type text not null check (order_type in ('regular', 'customer_order')),
  customer_id text not null default '',
  customer_name text not null default '',
  raw_materials_used jsonb not null default '[]'::jsonb,
  status text not null default 'assigned' check (status in ('assigned', 'in_progress', 'completed')),
  notes text not null default '',
  assigned_by text not null,
  completed_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_production_orders_biz on public.production_orders(business_id, created_at desc);

-- 10. Packing Orders
create table if not exists public.packing_orders (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  product_id text not null,
  product_name text not null,
  brand_type text not null check (brand_type in ('plain', 'named', 'other_name')),
  custom_brand_name text not null default '',
  pack_size_kg double precision not null check (pack_size_kg in (0.5, 1)),
  target_packets integer not null,
  packed_packets integer not null default 0,
  total_kg_required double precision not null,
  status text not null default 'assigned' check (status in ('assigned', 'in_progress', 'completed')),
  notes text not null default '',
  assigned_by text not null,
  completed_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_packing_orders_biz on public.packing_orders(business_id, created_at desc);

-- 11. Customers
create table if not exists public.customers (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text not null default '',
  address text not null default '',
  route_area text not null default '',
  custom_prices jsonb not null default '{}'::jsonb,
  total_billed double precision not null default 0,
  total_paid double precision not null default 0,
  pending_due double precision not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_customers_biz on public.customers(business_id);

-- 12. Feri Trips
create table if not exists public.feri_trips (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  trip_date text not null,
  driver_name text not null,
  route_area text not null,
  status text not null default 'on_route' check (status in ('loaded', 'on_route', 'returned_settled')),
  loaded_items jsonb not null default '[]'::jsonb,
  total_loaded_value double precision not null default 0,
  total_sold_value double precision not null default 0,
  cash_collected double precision not null default 0,
  credit_given double precision not null default 0,
  notes text not null default '',
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_feri_trips_biz on public.feri_trips(business_id, created_at desc);

-- 13. Sales
create table if not exists public.sales (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  sale_channel text not null check (sale_channel in ('feri', 'home_loose', 'customer_order')),
  feri_trip_id text not null default '',
  customer_id text not null default '',
  customer_name text not null,
  items jsonb not null default '[]'::jsonb,
  total_amount double precision not null default 0,
  paid_amount double precision not null default 0,
  due_amount double precision not null default 0,
  payment_status text not null check (payment_status in ('paid', 'partial', 'pending')),
  notes text not null default '',
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_sales_biz on public.sales(business_id, created_at desc);

-- 14. Ledger Entries (Khata)
create table if not exists public.ledger_entries (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  customer_id text not null,
  customer_name text not null,
  entry_type text not null check (entry_type in ('sale_debit', 'payment_credit', 'opening_balance')),
  sale_id text not null default '',
  amount double precision not null,
  payment_mode text not null check (payment_mode in ('cash', 'upi', 'bank', 'credit_bill')),
  reference_note text not null default '',
  entry_date text not null,
  created_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_ledger_entries_biz on public.ledger_entries(business_id, created_at desc);

-- 15. Master Packet Types (Owner-defined pouch name & color)
create table if not exists public.pack_types (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  name text not null,
  color text not null default '#D97706',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_pack_types_biz on public.pack_types(business_id);

-- ============================================================================
-- Helper Functions for Row Level Security (RBAC)
-- ============================================================================
create or replace function public.current_uid()
returns text
language sql
stable
as $$
  select coalesce(auth.uid()::text, '');
$$;

create or replace function public.current_email()
returns text
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

create or replace function public.is_active_member(biz_id text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.business_members m
    where m.business_id = biz_id
      and m.uid = public.current_uid()
      and m.status = 'active'
  );
$$;

create or replace function public.is_biz_owner(biz_id text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = biz_id
      and b.owner_id = public.current_uid()
  )
  or exists (
    select 1
    from public.business_members m
    where m.business_id = biz_id
      and m.uid = public.current_uid()
      and m.status = 'active'
      and m.base_type = 'owner'
  );
$$;

create or replace function public.has_biz_perm(biz_id text, perm_key text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.is_biz_owner(biz_id)
  or exists (
    select 1
    from public.business_members m
    where m.business_id = biz_id
      and m.uid = public.current_uid()
      and m.status = 'active'
      and coalesce((m.permissions ->> perm_key)::boolean, false) = true
  );
$$;

create or replace function public.delete_worker_account(target_biz_id text, target_uid text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner text;
  v_email text;
begin
  if not public.is_biz_owner(target_biz_id) then
    raise exception 'Only the business owner can permanently delete workers.';
  end if;

  select owner_id into v_owner from public.businesses where id = target_biz_id;
  if v_owner = target_uid then
    raise exception 'The business owner cannot be deleted.';
  end if;

  select email into v_email
  from public.business_members
  where business_id = target_biz_id and uid = target_uid;

  delete from public.business_members
  where business_id = target_biz_id and uid = target_uid;

  if v_email is not null and v_email <> '' then
    delete from public.business_invites
    where business_id = target_biz_id and lower(email) = lower(v_email);
  end if;

  -- If the worker is not a member or owner of any other business, permanently purge profile and auth login
  if not exists (select 1 from public.business_members where uid = target_uid)
     and not exists (select 1 from public.businesses where owner_id = target_uid) then
    delete from public.user_profiles where uid = target_uid;
    begin
      delete from auth.users where id::text = target_uid;
    exception when others then
      null;
    end;
  end if;
end;
$$;

-- ============================================================================
-- Enable Row Level Security (RLS) on All Tables
-- ============================================================================
alter table public.user_profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_roles enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invites enable row level security;
alter table public.products enable row level security;
alter table public.raw_materials enable row level security;
alter table public.raw_material_logs enable row level security;
alter table public.production_orders enable row level security;
alter table public.packing_orders enable row level security;
alter table public.customers enable row level security;
alter table public.feri_trips enable row level security;
alter table public.sales enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.pack_types enable row level security;

-- user_profiles
drop policy if exists "user_profiles_self" on public.user_profiles;
create policy "user_profiles_self" on public.user_profiles
  for all using (uid = public.current_uid())
  with check (uid = public.current_uid());

-- businesses
drop policy if exists "businesses_select" on public.businesses;
create policy "businesses_select" on public.businesses
  for select using (owner_id = public.current_uid() or public.is_active_member(id));

drop policy if exists "businesses_insert" on public.businesses;
create policy "businesses_insert" on public.businesses
  for insert with check (owner_id = public.current_uid());

drop policy if exists "businesses_update" on public.businesses;
create policy "businesses_update" on public.businesses
  for update using (public.is_biz_owner(id))
  with check (public.is_biz_owner(id));

drop policy if exists "businesses_delete" on public.businesses;
create policy "businesses_delete" on public.businesses
  for delete using (public.is_biz_owner(id));

-- business_roles
drop policy if exists "roles_select" on public.business_roles;
create policy "roles_select" on public.business_roles
  for select using (public.is_active_member(business_id) or public.is_biz_owner(business_id));

drop policy if exists "roles_owner_manage" on public.business_roles;
create policy "roles_owner_manage" on public.business_roles
  for all using (public.is_biz_owner(business_id))
  with check (public.is_biz_owner(business_id));

-- business_members
drop policy if exists "members_select" on public.business_members;
create policy "members_select" on public.business_members
  for select using (uid = public.current_uid() or public.is_biz_owner(business_id));

drop policy if exists "members_insert" on public.business_members;
create policy "members_insert" on public.business_members
  for insert with check (
    public.is_biz_owner(business_id)
    or (
      uid = public.current_uid()
      and exists (
        select 1 from public.business_invites inv
        where inv.id = invite_id
          and inv.business_id = business_members.business_id
          and lower(inv.email) = public.current_email()
          and inv.status = 'pending'
      )
    )
  );

drop policy if exists "members_update" on public.business_members;
create policy "members_update" on public.business_members
  for update using (public.is_biz_owner(business_id))
  with check (public.is_biz_owner(business_id));

drop policy if exists "members_delete" on public.business_members;
create policy "members_delete" on public.business_members
  for delete using (public.is_biz_owner(business_id));

-- business_invites
drop policy if exists "invites_select" on public.business_invites;
create policy "invites_select" on public.business_invites
  for select using (lower(email) = public.current_email() or public.is_biz_owner(business_id));

drop policy if exists "invites_insert" on public.business_invites;
create policy "invites_insert" on public.business_invites
  for insert with check (public.is_biz_owner(business_id));

drop policy if exists "invites_update" on public.business_invites;
create policy "invites_update" on public.business_invites
  for update using (
    public.is_biz_owner(business_id)
    or (lower(email) = public.current_email() and status = 'pending')
  )
  with check (
    public.is_biz_owner(business_id)
    or (lower(email) = public.current_email() and status = 'accepted')
  );

drop policy if exists "invites_delete" on public.business_invites;
create policy "invites_delete" on public.business_invites
  for delete using (public.is_biz_owner(business_id));

-- products
drop policy if exists "products_select" on public.products;
create policy "products_select" on public.products
  for select using (
    public.has_biz_perm(business_id, 'inventoryView')
    or public.has_biz_perm(business_id, 'productionView')
    or public.has_biz_perm(business_id, 'packingView')
    or public.has_biz_perm(business_id, 'salesView')
    or public.has_biz_perm(business_id, 'feriView')
  );

drop policy if exists "products_insert" on public.products;
create policy "products_insert" on public.products
  for insert with check (public.has_biz_perm(business_id, 'inventoryWrite'));

drop policy if exists "products_update" on public.products;
create policy "products_update" on public.products
  for update using (
    public.has_biz_perm(business_id, 'inventoryWrite')
    or public.has_biz_perm(business_id, 'productionWrite')
    or public.has_biz_perm(business_id, 'packingWrite')
    or public.has_biz_perm(business_id, 'salesWrite')
    or public.has_biz_perm(business_id, 'feriWrite')
  );

drop policy if exists "products_delete" on public.products;
create policy "products_delete" on public.products
  for delete using (public.has_biz_perm(business_id, 'inventoryDelete'));

-- raw_materials
drop policy if exists "raw_materials_select" on public.raw_materials;
create policy "raw_materials_select" on public.raw_materials
  for select using (
    public.has_biz_perm(business_id, 'rawMaterialView')
    or public.has_biz_perm(business_id, 'productionView')
  );

drop policy if exists "raw_materials_insert" on public.raw_materials;
create policy "raw_materials_insert" on public.raw_materials
  for insert with check (public.has_biz_perm(business_id, 'rawMaterialWrite'));

drop policy if exists "raw_materials_update" on public.raw_materials;
create policy "raw_materials_update" on public.raw_materials
  for update using (
    public.has_biz_perm(business_id, 'rawMaterialWrite')
    or public.has_biz_perm(business_id, 'productionWrite')
  );

drop policy if exists "raw_materials_delete" on public.raw_materials;
create policy "raw_materials_delete" on public.raw_materials
  for delete using (public.has_biz_perm(business_id, 'rawMaterialDelete'));

-- raw_material_logs
drop policy if exists "raw_logs_select" on public.raw_material_logs;
create policy "raw_logs_select" on public.raw_material_logs
  for select using (public.has_biz_perm(business_id, 'rawMaterialView'));

drop policy if exists "raw_logs_insert" on public.raw_material_logs;
create policy "raw_logs_insert" on public.raw_material_logs
  for insert with check (
    public.has_biz_perm(business_id, 'rawMaterialWrite')
    or public.has_biz_perm(business_id, 'productionWrite')
  );

drop policy if exists "raw_logs_delete" on public.raw_material_logs;
create policy "raw_logs_delete" on public.raw_material_logs
  for delete using (public.has_biz_perm(business_id, 'rawMaterialDelete'));

-- production_orders
drop policy if exists "production_select" on public.production_orders;
create policy "production_select" on public.production_orders
  for select using (
    public.has_biz_perm(business_id, 'productionView')
    or public.has_biz_perm(business_id, 'packingView')
  );

drop policy if exists "production_insert" on public.production_orders;
create policy "production_insert" on public.production_orders
  for insert with check (public.has_biz_perm(business_id, 'productionWrite'));

drop policy if exists "production_update" on public.production_orders;
create policy "production_update" on public.production_orders
  for update using (public.has_biz_perm(business_id, 'productionWrite'));

drop policy if exists "production_delete" on public.production_orders;
create policy "production_delete" on public.production_orders
  for delete using (public.has_biz_perm(business_id, 'productionDelete'));

-- packing_orders
drop policy if exists "packing_select" on public.packing_orders;
create policy "packing_select" on public.packing_orders
  for select using (public.has_biz_perm(business_id, 'packingView'));

drop policy if exists "packing_insert" on public.packing_orders;
create policy "packing_insert" on public.packing_orders
  for insert with check (public.has_biz_perm(business_id, 'packingWrite'));

drop policy if exists "packing_update" on public.packing_orders;
create policy "packing_update" on public.packing_orders
  for update using (public.has_biz_perm(business_id, 'packingWrite'));

drop policy if exists "packing_delete" on public.packing_orders;
create policy "packing_delete" on public.packing_orders
  for delete using (public.has_biz_perm(business_id, 'packingDelete'));

-- customers
drop policy if exists "customers_select" on public.customers;
create policy "customers_select" on public.customers
  for select using (
    public.has_biz_perm(business_id, 'customersView')
    or public.has_biz_perm(business_id, 'salesView')
    or public.has_biz_perm(business_id, 'feriView')
    or public.has_biz_perm(business_id, 'paymentsView')
  );

drop policy if exists "customers_insert" on public.customers;
create policy "customers_insert" on public.customers
  for insert with check (public.has_biz_perm(business_id, 'customersWrite'));

drop policy if exists "customers_update" on public.customers;
create policy "customers_update" on public.customers
  for update using (
    public.has_biz_perm(business_id, 'customersWrite')
    or public.has_biz_perm(business_id, 'salesWrite')
    or public.has_biz_perm(business_id, 'feriWrite')
    or public.has_biz_perm(business_id, 'paymentsWrite')
  );

drop policy if exists "customers_delete" on public.customers;
create policy "customers_delete" on public.customers
  for delete using (public.has_biz_perm(business_id, 'customersDelete'));

-- feri_trips
drop policy if exists "feri_select" on public.feri_trips;
create policy "feri_select" on public.feri_trips
  for select using (public.has_biz_perm(business_id, 'feriView'));

drop policy if exists "feri_insert" on public.feri_trips;
create policy "feri_insert" on public.feri_trips
  for insert with check (public.has_biz_perm(business_id, 'feriWrite'));

drop policy if exists "feri_update" on public.feri_trips;
create policy "feri_update" on public.feri_trips
  for update using (public.has_biz_perm(business_id, 'feriWrite'));

drop policy if exists "feri_delete" on public.feri_trips;
create policy "feri_delete" on public.feri_trips
  for delete using (public.has_biz_perm(business_id, 'feriDelete'));

-- sales
drop policy if exists "sales_select" on public.sales;
create policy "sales_select" on public.sales
  for select using (
    public.has_biz_perm(business_id, 'salesView')
    or public.has_biz_perm(business_id, 'feriView')
    or public.has_biz_perm(business_id, 'paymentsView')
  );

drop policy if exists "sales_insert" on public.sales;
create policy "sales_insert" on public.sales
  for insert with check (
    public.has_biz_perm(business_id, 'salesWrite')
    or public.has_biz_perm(business_id, 'feriWrite')
  );

drop policy if exists "sales_update" on public.sales;
create policy "sales_update" on public.sales
  for update using (
    public.has_biz_perm(business_id, 'salesWrite')
    or public.has_biz_perm(business_id, 'paymentsWrite')
  );

drop policy if exists "sales_delete" on public.sales;
create policy "sales_delete" on public.sales
  for delete using (public.has_biz_perm(business_id, 'salesDelete'));

-- ledger_entries
drop policy if exists "ledger_select" on public.ledger_entries;
create policy "ledger_select" on public.ledger_entries
  for select using (
    public.has_biz_perm(business_id, 'customersView')
    or public.has_biz_perm(business_id, 'paymentsView')
  );

drop policy if exists "ledger_insert" on public.ledger_entries;
create policy "ledger_insert" on public.ledger_entries
  for insert with check (
    public.has_biz_perm(business_id, 'salesWrite')
    or public.has_biz_perm(business_id, 'feriWrite')
    or public.has_biz_perm(business_id, 'paymentsWrite')
    or public.has_biz_perm(business_id, 'customersWrite')
  );

drop policy if exists "ledger_delete" on public.ledger_entries;
create policy "ledger_delete" on public.ledger_entries
  for delete using (public.has_biz_perm(business_id, 'paymentsDelete'));

-- pack_types
drop policy if exists "pack_types_select" on public.pack_types;
create policy "pack_types_select" on public.pack_types
  for select using (
    public.has_biz_perm(business_id, 'packingView')
    or public.has_biz_perm(business_id, 'inventoryView')
    or public.has_biz_perm(business_id, 'salesView')
    or public.has_biz_perm(business_id, 'feriView')
  );

drop policy if exists "pack_types_insert" on public.pack_types;
create policy "pack_types_insert" on public.pack_types
  for insert with check (
    public.has_biz_perm(business_id, 'packingWrite')
    or public.has_biz_perm(business_id, 'inventoryWrite')
  );

drop policy if exists "pack_types_update" on public.pack_types;
create policy "pack_types_update" on public.pack_types
  for update using (
    public.has_biz_perm(business_id, 'packingWrite')
    or public.has_biz_perm(business_id, 'inventoryWrite')
  );

drop policy if exists "pack_types_delete" on public.pack_types;
create policy "pack_types_delete" on public.pack_types
  for delete using (
    public.has_biz_perm(business_id, 'packingDelete')
    or public.has_biz_perm(business_id, 'inventoryDelete')
  );

-- ============================================================================
-- Enable Supabase Realtime for Live Multi-Device Sync
-- ============================================================================
do $$
declare
  tbl text;
  tables text[] := array[
    'businesses',
    'business_roles',
    'business_members',
    'business_invites',
    'products',
    'raw_materials',
    'raw_material_logs',
    'production_orders',
    'packing_orders',
    'customers',
    'feri_trips',
    'sales',
    'ledger_entries',
    'pack_types'
  ];
begin
  foreach tbl in array tables loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
