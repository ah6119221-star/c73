create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text default '',
  role text not null default 'customer' check (role in ('customer','admin')),
  newsletter boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_section text not null check (store_section in ('miraj','stella')),
  name text not null,
  category text default '',
  description text default '',
  price numeric(12,2) not null default 0 check (price >= 0),
  old_price numeric(12,2) check (old_price is null or old_price >= price),
  stock integer not null default 0 check (stock >= 0),
  image_url text default '',
  unit_label text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stella_locations (
  id uuid primary key default gen_random_uuid(),
  shop_name text not null,
  area text not null,
  address text default '',
  phone text default '',
  map_url text default '',
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  tracking_code text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  email text not null,
  phone text not null,
  items jsonb not null,
  coupon_code text,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  status text not null default 'review'
    check (status in ('review','confirmed','shipping','completed','cancelled')),
  stock_deducted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.restock_alerts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  email text not null,
  is_notified boolean not null default false,
  created_at timestamptz not null default now(),
  unique(product_id,email)
);

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percent','fixed')),
  value numeric(12,2) not null check (value > 0),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  rating integer not null check (rating between 1 and 5),
  comment text default '',
  is_approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  whatsapp text default '',
  currency text not null default 'جنيه',
  announcement text default '',
  contact_email text default '',
  updated_at timestamptz not null default now()
);
insert into public.store_settings(id) values (1) on conflict do nothing;

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

create or replace function public.new_profile()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.new_profile();

create or replace function public.make_tracking_code()
returns trigger language plpgsql
as $$
begin
  if new.tracking_code is null or new.tracking_code = '' then
    new.tracking_code := 'C73-' || lpad(nextval('public.order_tracking_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create sequence if not exists public.order_tracking_seq start 1042;
drop trigger if exists orders_tracking_code on public.orders;
create trigger orders_tracking_code before insert on public.orders
for each row execute procedure public.make_tracking_code();

create or replace function public.update_updated_at()
returns trigger language plpgsql
as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
for each row execute procedure public.update_updated_at();

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.stella_locations enable row level security;
alter table public.orders enable row level security;
alter table public.subscribers enable row level security;
alter table public.restock_alerts enable row level security;
alter table public.coupons enable row level security;
alter table public.reviews enable row level security;
alter table public.store_settings enable row level security;

-- profiles
drop policy if exists "profile read self or admin" on public.profiles;
create policy "profile read self or admin" on public.profiles for select
using (id = auth.uid() or public.is_admin());
drop policy if exists "profile update self or admin" on public.profiles;
create policy "profile update self or admin" on public.profiles for update
using (id = auth.uid() or public.is_admin())
with check ((id = auth.uid() and role = 'customer') or public.is_admin());
drop policy if exists "profile admin all" on public.profiles;
create policy "profile admin all" on public.profiles for all
using (public.is_admin()) with check (public.is_admin());

-- public catalog read; admin writes
create policy "products public read active" on public.products for select using (is_active or public.is_admin());
create policy "products admin write" on public.products for all using (public.is_admin()) with check (public.is_admin());
create policy "stella locations public read" on public.stella_locations for select using (is_available or public.is_admin());
create policy "stella locations admin write" on public.stella_locations for all using (public.is_admin()) with check (public.is_admin());
create policy "settings public read" on public.store_settings for select using (true);
create policy "settings admin write" on public.store_settings for all using (public.is_admin()) with check (public.is_admin());

-- Orders: insert public/guest, read own or admin, update admin only
create policy "orders customer insert" on public.orders for insert
with check (user_id is null or user_id = auth.uid());
create policy "orders own read" on public.orders for select
using (user_id = auth.uid() or public.is_admin());
create policy "orders admin update" on public.orders for update
using (public.is_admin()) with check (public.is_admin());
create policy "orders admin delete" on public.orders for delete using (public.is_admin());

-- public signup and admin management
create policy "subscribers public insert" on public.subscribers for insert with check (true);
create policy "subscribers admin manage" on public.subscribers for all
using (public.is_admin()) with check (public.is_admin());
create policy "restock public insert" on public.restock_alerts for insert with check (true);
create policy "restock admin manage" on public.restock_alerts for all
using (public.is_admin()) with check (public.is_admin());

create policy "coupons active read" on public.coupons for select using (is_active or public.is_admin());
create policy "coupons admin write" on public.coupons for all using (public.is_admin()) with check (public.is_admin());

create policy "reviews approved read" on public.reviews for select using (is_approved or public.is_admin());
create policy "reviews customer insert" on public.reviews for insert
with check (auth.uid() is not null and user_id = auth.uid());
create policy "reviews admin manage" on public.reviews for all
using (public.is_admin()) with check (public.is_admin());

-- Storage bucket and policies
insert into storage.buckets(id,name,public)
values ('product-images','product-images',true)
on conflict (id) do update set public = true;

drop policy if exists "product images public read" on storage.objects;
create policy "product images public read" on storage.objects
for select using (bucket_id = 'product-images');
drop policy if exists "product images admin upload" on storage.objects;
create policy "product images admin upload" on storage.objects
for insert with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin update" on storage.objects;
create policy "product images admin update" on storage.objects
for update using (bucket_id = 'product-images' and public.is_admin())
with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin delete" on storage.objects;
create policy "product images admin delete" on storage.objects
for delete using (bucket_id = 'product-images' and public.is_admin());

-- Atomic stock deduction when admin confirms an order.
create or replace function public.confirm_order_and_deduct(p_order_id uuid)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  o public.orders;
  item jsonb;
  pid uuid;
  qty integer;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if o.stock_deducted then
    update public.orders set status='confirmed' where id=p_order_id;
    return;
  end if;
  for item in select * from jsonb_array_elements(o.items) loop
    pid := (item->>'id')::uuid;
    qty := (item->>'quantity')::integer;
    update public.products set stock = stock - qty
      where id = pid and stock >= qty;
    if not found then raise exception 'insufficient stock for product %', pid; end if;
  end loop;
  update public.orders set stock_deducted=true, status='confirmed' where id=p_order_id;
end;
$$;
revoke all on function public.confirm_order_and_deduct(uuid) from public;
grant execute on function public.confirm_order_and_deduct(uuid) to authenticated;
