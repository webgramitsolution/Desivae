-- Desivae database (VPS). Fresh, clean schema: only what the storefront, admin and edge functions use.
-- Applied once by the backend "migrate" service (deploy/backend.yml). Never edit after it is applied:
-- add a new numbered file instead.

grant usage on schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------- helpers

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- accounts

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text,
  full_name text,
  phone text,
  company_name text,
  gst_number text,
  address text,
  city text,
  state text,
  postal_code text,
  country text,
  avatar_url text,
  is_active boolean default true,
  onboarding_completed boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'moderator', 'user', 'shop', 'retail')),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- Answers only for the caller's own user id (or the service role), so role membership cannot be probed.
create or replace function public.has_role(_user_id uuid, _role text) returns boolean
language sql stable security definer set search_path = public as $$
  select (_user_id = auth.uid() or auth.role() = 'service_role')
     and exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_admin() returns boolean
language sql stable as $$ select public.has_role(auth.uid(), 'admin') $$;

-- Emails that become admin on sign-up. Filled from the backend's ADMIN_EMAIL setting, never from git.
create schema if not exists ops;
create table if not exists ops.admin_emails (email text primary key);
revoke all on schema ops from public;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (user_id) do nothing;
  if exists (select 1 from ops.admin_emails where email = lower(new.email)) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.list_users_with_roles()
returns table (user_id uuid, email text, full_name text, roles text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Access denied'; end if;
  return query
    select u.id, u.email::text, p.full_name,
           coalesce(array_agg(r.role order by r.role) filter (where r.role is not null), '{}')
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.user_roles r on r.user_id = u.id
    group by u.id, u.email, p.full_name
    order by u.email;
end $$;

-- ---------------------------------------------------------------- catalog

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  banner_image text,
  ribbon_label text,
  parent_id uuid references public.categories(id) on delete set null,
  is_active boolean default true,
  show_on_home boolean not null default false,
  sort_order integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  description text,
  logo_url text,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  sku text,
  short_description text,
  description text,
  description_blocks jsonb,
  features text[],
  tags text[],
  images text[],
  banner_image text,
  category_id uuid references public.categories(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  guest_price numeric not null default 0,
  regular_price numeric not null default 0,
  retail_price numeric not null default 0,
  shop_price numeric not null default 0,
  retail_moq integer not null default 1,
  shop_moq integer not null default 1,
  stock_quantity integer,
  has_variations boolean default false,
  gst_enabled boolean default false,
  gst_percentage numeric default 0,
  gst_pricing_mode text default 'exclusive',
  hsn_code text,
  tax_class text,
  shipping_class text,
  weight numeric,
  length numeric,
  width numeric,
  height numeric,
  meta_title text,
  meta_description text,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index products_category_idx on public.products (category_id);

create table public.product_variations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text,
  size text,
  color text,
  color_image text,
  gallery_images text[],
  guest_price numeric not null default 0,
  regular_price numeric,
  retail_price numeric not null default 0,
  retail_regular_price numeric,
  shop_price numeric not null default 0,
  shop_regular_price numeric,
  retail_moq integer default 1,
  shop_moq integer default 1,
  stock_quantity integer,
  weight numeric,
  sale_start_date timestamptz,
  sale_end_date timestamptz,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index product_variations_product_idx on public.product_variations (product_id);

create table public.product_attributes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  display_type text default 'select',
  created_at timestamptz default now()
);

create table public.product_attribute_values (
  id uuid primary key default gen_random_uuid(),
  attribute_id uuid not null references public.product_attributes(id) on delete cascade,
  value text not null,
  created_at timestamptz default now()
);

create table public.product_attribute_assignments (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  attribute_id uuid not null references public.product_attributes(id) on delete cascade,
  attribute_value_id uuid not null references public.product_attribute_values(id) on delete cascade,
  used_for_variations boolean default false,
  visible_on_product boolean default true,
  created_at timestamptz default now()
);

create table public.product_custom_tabs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  tab_title text not null,
  tab_content text,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz not null default now()
);

create table public.product_offers (
  id uuid primary key default gen_random_uuid(),
  offer_type text not null,
  description text,
  badge_label text,
  details_url text,
  product_id uuid references public.products(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz not null default now()
);

create table public.delivery_pincodes (
  id uuid primary key default gen_random_uuid(),
  pincode text not null unique,
  city text,
  state text,
  delivery_days integer,
  is_cod_available boolean default true,
  is_active boolean default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- content

create table public.site_settings (
  key text primary key,
  value jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.hero_slides (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  mobile_image_url text,
  link_url text,
  title text,
  subtitle text,
  badge_label text,
  cta_text text,
  cta_link text,
  overlay jsonb,
  aspect_ratio text,
  desktop_height text,
  mobile_height text,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz default now()
);

create table public.promo_banners (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  mobile_image_url text,
  link text,
  title text,
  subtitle text,
  offer_text text,
  is_active boolean default true,
  sort_order integer default 0,
  created_at timestamptz default now()
);

create table public.family_testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  age text,
  heading text not null,
  message text not null,
  image_url text,
  rating integer not null default 5 check (rating between 1 and 5),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text,
  content text not null default '',
  cover_image text,
  author text,
  tags text[],
  canonical_url text,
  meta_title text,
  meta_description text,
  is_published boolean not null default false,
  published_at timestamptz not null default now(),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  email text not null check (length(email) between 3 and 320),
  phone text check (length(phone) <= 40),
  subject text check (length(subject) <= 300),
  message text not null check (length(message) between 1 and 5000),
  status text default 'new' check (status in ('new', 'handled', 'spam')),
  admin_notes text,
  handled_at timestamptz,
  handled_by uuid references auth.users(id) on delete set null,
  created_at timestamptz default now()
);

create table public.assistant_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  message_text text,
  response_text text,
  rating integer,
  created_at timestamptz default now()
);

-- ---------------------------------------------------------------- reviews

create table public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  reviewer_name text not null,
  rating integer not null check (rating between 1 and 5),
  review_title text,
  review_text text,
  photos text[],
  is_approved boolean default false,
  is_verified boolean default false,
  created_at timestamptz not null default now()
);
create index product_reviews_product_idx on public.product_reviews (product_id);

-- ---------------------------------------------------------------- coupons

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text,
  description text,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value numeric not null check (discount_value >= 0),
  min_order_amount numeric default 0,
  max_discount_amount numeric,
  starts_at timestamptz,
  expires_at timestamptz,
  usage_limit integer,
  used_count integer default 0,
  auto_apply boolean default false,
  show_on_product boolean default false,
  category_id uuid references public.categories(id) on delete set null,
  is_active boolean default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- cart and orders

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  variation_id uuid references public.product_variations(id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now()
);
create index cart_items_user_idx on public.cart_items (user_id);

create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique default ('DV' || nextval('public.order_number_seq')),
  user_id uuid not null references auth.users(id) on delete restrict,
  buyer_type text default 'retail',
  status text default 'pending' check (status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  payment_status text default 'pending',
  subtotal numeric default 0,
  tax numeric default 0,
  shipping numeric default 0,
  discount_amount numeric default 0,
  total numeric default 0,
  total_amount numeric not null default 0,
  coupon_id uuid references public.coupons(id) on delete set null,
  shipping_address jsonb,
  billing_address jsonb,
  mobile_number text,
  notes text,
  tracking_number text,
  ekart_sync_status text,
  ekart_last_attempt_at timestamptz,
  ekart_last_error text,
  created_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variation_id uuid references public.product_variations(id) on delete set null,
  product_name text,
  product_image text,
  variation_details text,
  quantity integer not null,
  price numeric not null,
  unit_price numeric,
  total numeric not null,
  total_price numeric,
  notes text,
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique,
  order_id uuid references public.orders(id) on delete cascade,
  order_number text,
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_name text,
  amount numeric,
  tax numeric,
  total numeric,
  status text default 'issued',
  due_date timestamptz,
  paid_at timestamptz,
  pdf_url text,
  created_at timestamptz not null default now()
);

create table public.ekart_integration_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  event_type text,
  status text,
  payload jsonb,
  response jsonb,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  audience text not null default 'admin',
  user_id uuid references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- chat

create table public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  admin_id uuid references auth.users(id) on delete set null,
  subject text,
  is_read boolean default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (length(message) between 1 and 5000),
  is_read boolean default false,
  created_at timestamptz not null default now()
);
create index chat_messages_conversation_idx on public.chat_messages (conversation_id, created_at);

-- ---------------------------------------------------------------- updated_at triggers

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger categories_updated_at before update on public.categories for each row execute function public.set_updated_at();
create trigger brands_updated_at before update on public.brands for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger product_variations_updated_at before update on public.product_variations for each row execute function public.set_updated_at();
create trigger site_settings_updated_at before update on public.site_settings for each row execute function public.set_updated_at();
create trigger family_testimonials_updated_at before update on public.family_testimonials for each row execute function public.set_updated_at();
create trigger blog_posts_updated_at before update on public.blog_posts for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- reviews: moderation is admin-only

create or replace function public.moderate_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.role() = 'service_role' then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.is_approved := false;
    new.is_verified := exists (
      select 1 from public.orders o join public.order_items i on i.order_id = o.id
      where o.user_id = auth.uid() and o.status = 'delivered' and i.product_id = new.product_id);
  else
    new.user_id := old.user_id;
    new.product_id := old.product_id;
    new.is_verified := old.is_verified;
    new.is_approved := false;
  end if;
  return new;
end $$;

create trigger product_reviews_moderate before insert or update on public.product_reviews
  for each row execute function public.moderate_review();

create or replace function public.get_product_review_stats(_product_id uuid)
returns table (avg_rating numeric, review_count bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(round(avg(rating)::numeric, 2), 0), count(*)
  from public.product_reviews where product_id = _product_id and is_approved
$$;

create or replace function public.get_public_product_reviews(_product_id uuid)
returns table (id uuid, reviewer_name text, rating integer, review_title text, review_text text,
               photos text[], is_approved boolean, is_verified boolean, is_owner boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.reviewer_name, r.rating, r.review_title, r.review_text, coalesce(r.photos, '{}'),
         coalesce(r.is_approved, false), coalesce(r.is_verified, false),
         r.user_id is not null and r.user_id = auth.uid(), r.created_at
  from public.product_reviews r
  where r.product_id = _product_id and (r.is_approved or (r.user_id is not null and r.user_id = auth.uid()))
  order by r.created_at desc
$$;

create or replace function public.list_public_recent_reviews(_limit integer default 12)
returns table (id uuid, reviewer_name text, rating integer, review_text text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select id, reviewer_name, rating, review_text, created_at
  from public.product_reviews where is_approved
  order by created_at desc limit least(greatest(coalesce(_limit, 12), 1), 50)
$$;

-- ---------------------------------------------------------------- coupons

create or replace function public.coupon_problem(c public.coupons, _subtotal numeric) returns text
language sql stable as $$
  select case
    when c.id is null then 'invalid'
    when not coalesce(c.is_active, false) then 'inactive'
    when c.starts_at is not null and c.starts_at > now() then 'not_started'
    when c.expires_at is not null and c.expires_at < now() then 'expired'
    when coalesce(c.min_order_amount, 0) > _subtotal then 'min_not_met'
    when c.usage_limit is not null and coalesce(c.used_count, 0) >= c.usage_limit then 'limit_reached'
  end
$$;

create or replace function public.coupon_discount(c public.coupons, _subtotal numeric) returns numeric
language sql immutable as $$
  select round(least(
    case when c.discount_type = 'percentage' then _subtotal * c.discount_value / 100 else c.discount_value end,
    coalesce(nullif(c.max_discount_amount, 0), 'infinity'::numeric),
    _subtotal), 2)
$$;

create or replace function public.validate_coupon(_code text, _subtotal numeric)
returns table (id uuid, code text, discount_type text, discount_value numeric, max_discount_amount numeric,
               min_order_amount numeric, starts_at timestamptz, error text)
language plpgsql stable security definer set search_path = public as $$
declare c public.coupons;
begin
  select * into c from public.coupons where upper(coupons.code) = upper(trim(_code));
  return query select c.id, c.code, c.discount_type, c.discount_value, c.max_discount_amount,
                      c.min_order_amount, c.starts_at, public.coupon_problem(c, _subtotal);
end $$;

-- Public view of coupons: only what shoppers may see.
create or replace function public.list_public_coupons(_category_id uuid default null)
returns setof public.coupons
language sql stable security definer set search_path = public as $$
  select * from public.coupons c
  where coalesce(c.is_active, false)
    and (c.starts_at is null or c.starts_at <= now())
    and (c.expires_at is null or c.expires_at > now())
    and (c.usage_limit is null or coalesce(c.used_count, 0) < c.usage_limit)
    and (c.category_id is null or c.category_id = _category_id)
  order by c.created_at desc
$$;

create or replace function public.get_auto_apply_coupon(_subtotal numeric)
returns setof public.coupons
language sql stable security definer set search_path = public as $$
  select * from public.coupons c
  where coalesce(c.auto_apply, false) and public.coupon_problem(c, _subtotal) is null
  order by public.coupon_discount(c, _subtotal) desc
  limit 1
$$;

create or replace function public.list_all_coupons()
returns setof public.coupons
language plpgsql stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Access denied'; end if;
  return query select * from public.coupons order by created_at desc;
end $$;

-- ---------------------------------------------------------------- orders

-- Prices, tax, shipping and coupon are recomputed here from the database; the browser's numbers are never trusted.
-- Mirrors CartContext.getItemPrice/getItemMoq and Checkout's shipping and exclusive-GST maths.
create or replace function public.create_order_atomic(
  _user_id uuid, _items jsonb, _shipping_address jsonb, _billing_address jsonb, _notes text,
  _coupon_id uuid, _buyer_type text, _shipping numeric, _tax numeric)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  p public.products;
  v public.product_variations;
  qty integer;
  stock integer;
  unit numeric;
  line numeric;
  gst numeric;
  sub numeric := 0;
  gst_total numeric := 0;
  ship numeric := 0;
  disc numeric := 0;
  cfg jsonb;
  c public.coupons;
  o public.orders;
  lines jsonb := '[]';
begin
  if jsonb_array_length(coalesce(_items, '[]')) = 0 then raise exception 'Your cart is empty'; end if;

  for it in select * from jsonb_array_elements(_items) loop
    qty := (it ->> 'quantity')::integer;
    select * into p from public.products where id = (it ->> 'product_id')::uuid and coalesce(is_active, true) for update;
    if p.id is null then raise exception 'A product in your cart is no longer available'; end if;
    v := null;
    if nullif(it ->> 'variation_id', '') is not null then
      select * into v from public.product_variations
        where id = (it ->> 'variation_id')::uuid and product_id = p.id and coalesce(is_active, true) for update;
      if v.id is null then raise exception '% option is no longer available', p.name; end if;
    end if;

    if qty < greatest(coalesce(v.retail_moq, p.retail_moq, 1), 1) then
      raise exception 'Minimum quantity for % is %', p.name, greatest(coalesce(v.retail_moq, p.retail_moq, 1), 1);
    end if;
    stock := case when v.id is not null then v.stock_quantity else p.stock_quantity end;
    if stock is not null and stock < qty then
      raise exception 'Only % of % left in stock', greatest(stock, 0), p.name;
    end if;

    unit := case when v.id is not null then v.guest_price else p.guest_price end;
    if coalesce(unit, 0) <= 0 then unit := coalesce(v.retail_price, p.retail_price, 0); end if;
    line := unit * qty;
    sub := sub + line;
    gst := coalesce(p.gst_percentage, 0);
    if coalesce(p.gst_enabled, true) and gst > 0 and coalesce(p.gst_pricing_mode, 'exclusive') <> 'inclusive' then
      gst_total := gst_total + line * gst / 100;
    end if;

    if v.id is not null then
      update public.product_variations set stock_quantity = stock_quantity - qty where id = v.id and stock_quantity is not null;
    else
      update public.products set stock_quantity = stock_quantity - qty where id = p.id and stock_quantity is not null;
    end if;

    lines := lines || jsonb_build_object(
      'product_id', p.id, 'variation_id', v.id, 'product_name', p.name,
      'product_image', coalesce(v.color_image, p.images[1]),
      'variation_details', nullif(concat_ws(' / ', v.size, v.color), ''),
      'quantity', qty, 'unit', unit, 'line', line);
  end loop;

  select value into cfg from public.site_settings where key = 'shipping_settings';
  if coalesce(nullif(cfg ->> 'enableShipping', '')::boolean, true)
     and sub <= coalesce(nullif(nullif(cfg ->> 'freeShippingThreshold', '')::numeric, 0), 500) then
    ship := coalesce(nullif(nullif(cfg ->> 'defaultShippingRate', '')::numeric, 0), 25);
  end if;

  if _coupon_id is not null then
    select * into c from public.coupons where id = _coupon_id for update;
    if public.coupon_problem(c, sub) is not null then raise exception 'This coupon can no longer be used'; end if;
    disc := public.coupon_discount(c, sub);
    update public.coupons set used_count = coalesce(used_count, 0) + 1 where id = c.id;
  end if;

  gst_total := round(gst_total, 2);
  insert into public.orders (user_id, buyer_type, subtotal, tax, shipping, discount_amount, total, total_amount,
                             coupon_id, shipping_address, billing_address, mobile_number, notes)
  values (_user_id, coalesce(_buyer_type, 'retail'), sub, gst_total, ship, disc,
          greatest(sub + gst_total + ship - disc, 0), greatest(sub + gst_total + ship - disc, 0),
          c.id, _shipping_address, _billing_address, coalesce(_shipping_address ->> 'phone', _billing_address ->> 'phone'), _notes)
  returning * into o;

  insert into public.order_items (order_id, product_id, variation_id, product_name, product_image, variation_details,
                                  quantity, price, unit_price, total, total_price)
  select o.id, (l ->> 'product_id')::uuid, nullif(l ->> 'variation_id', '')::uuid, l ->> 'product_name',
         l ->> 'product_image', l ->> 'variation_details', (l ->> 'quantity')::integer,
         (l ->> 'unit')::numeric, (l ->> 'unit')::numeric, (l ->> 'line')::numeric, (l ->> 'line')::numeric
  from jsonb_array_elements(lines) l;

  insert into public.invoices (invoice_number, order_id, order_number, user_id, customer_name, amount, tax, total)
  values ('INV-' || o.order_number, o.id, o.order_number, _user_id,
          coalesce(_billing_address ->> 'full_name', _shipping_address ->> 'full_name'), sub, gst_total, o.total_amount);

  delete from public.cart_items where user_id = _user_id;
  return o;
end $$;

create or replace function public.admin_update_order_status(_order_id uuid, _status text)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  update public.orders set status = _status,
    payment_status = case when _status = 'delivered' and payment_status = 'cod' then 'paid' else payment_status end
  where id = _order_id returning * into o;
  if o.id is null then raise exception 'Order not found'; end if;
  update public.invoices set status = 'paid', paid_at = coalesce(paid_at, now())
    where order_id = o.id and o.payment_status = 'paid';
  return o;
end $$;

-- ---------------------------------------------------------------- admin notifications

create or replace function public.notify_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'orders' then
    insert into public.notifications (title, message, order_id)
    values ('New order ' || new.order_number, 'Order total ₹' || new.total_amount, new.id);
  elsif tg_table_name = 'chat_messages' then
    if public.has_role(new.sender_id, 'admin') then return new; end if;
    insert into public.notifications (title, message) values ('New chat message', left(new.message, 140));
  elsif tg_table_name = 'contact_inquiries' then
    insert into public.notifications (title, message)
    values ('New enquiry from ' || new.name, left(coalesce(new.subject || ': ', '') || new.message, 140));
  elsif tg_table_name = 'product_reviews' then
    insert into public.notifications (title, message)
    values ('New review to approve', new.reviewer_name || ' rated ' || new.rating || '/5');
  end if;
  return new;
end $$;

create trigger orders_notify after insert on public.orders for each row execute function public.notify_admin();
create trigger chat_messages_notify after insert on public.chat_messages for each row execute function public.notify_admin();
create trigger contact_inquiries_notify after insert on public.contact_inquiries for each row execute function public.notify_admin();
create trigger product_reviews_notify after insert on public.product_reviews for each row execute function public.notify_admin();

-- ---------------------------------------------------------------- chat

create or replace function public.mark_conversation_read(_conversation_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chat_conversations
                 where id = _conversation_id and (buyer_id = auth.uid() or public.is_admin())) then
    raise exception 'Access denied';
  end if;
  update public.chat_messages set is_read = true
    where conversation_id = _conversation_id and sender_id <> auth.uid() and not coalesce(is_read, false);
  update public.chat_conversations set is_read = true where id = _conversation_id;
end $$;

-- ---------------------------------------------------------------- row level security

do $$
declare t text;
begin
  foreach t in array array['profiles','user_roles','categories','brands','products','product_variations',
    'product_attributes','product_attribute_values','product_attribute_assignments','product_custom_tabs',
    'product_offers','delivery_pincodes','site_settings','hero_slides','promo_banners','family_testimonials',
    'blog_posts','contact_inquiries','assistant_feedback','product_reviews','coupons','cart_items','orders',
    'order_items','invoices','ekart_integration_logs','notifications','chat_conversations','chat_messages']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Admins manage %s" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;

  -- Public storefront reads
  foreach t in array array['brands','product_variations','product_attributes','product_attribute_values',
    'product_attribute_assignments','product_custom_tabs','product_offers','delivery_pincodes','hero_slides',
    'promo_banners','family_testimonials']
  loop
    execute format('grant select on public.%I to anon', t);
    execute format('create policy "Anyone can read %s" on public.%I for select to anon, authenticated using (true)', t, t);
  end loop;
end $$;

grant usage, select on sequence public.order_number_seq to service_role;
grant select on public.categories, public.products, public.site_settings, public.blog_posts to anon;
grant insert on public.contact_inquiries, public.assistant_feedback to anon;

create policy "Anyone can read active categories" on public.categories for select to anon, authenticated using (coalesce(is_active, true));
create policy "Anyone can read active products" on public.products for select to anon, authenticated using (coalesce(is_active, true));
create policy "Anyone can read published posts" on public.blog_posts for select to anon, authenticated using (is_published);
-- ekart_settings holds courier credentials: admin-only (covered by the admin policy).
create policy "Anyone can read public settings" on public.site_settings for select to anon, authenticated using (key <> 'ekart_settings');

create policy "Anyone can send an enquiry" on public.contact_inquiries for insert to anon, authenticated with check (status = 'new');
create policy "Anyone can rate the assistant" on public.assistant_feedback for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

create policy "Users read own profile" on public.profiles for select to authenticated using (user_id = auth.uid());
create policy "Users update own profile" on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create policy "Users manage own cart" on public.cart_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Users read own orders" on public.orders for select to authenticated using (user_id = auth.uid());
-- Customers may only cancel their own pending order; the status column is the only one they can write.
create policy "Users cancel own pending orders" on public.orders for update to authenticated
  using (user_id = auth.uid() and status = 'pending') with check (user_id = auth.uid() and status = 'cancelled');
revoke update on public.orders from authenticated;
grant update (status) on public.orders to authenticated;
revoke insert on public.orders, public.order_items, public.invoices from authenticated;

create policy "Users read own order items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "Users read own invoices" on public.invoices for select to authenticated using (user_id = auth.uid());

create policy "Users write own reviews" on public.product_reviews for insert to authenticated with check (user_id = auth.uid());
create policy "Users read own reviews" on public.product_reviews for select to authenticated using (user_id = auth.uid());
create policy "Users edit own reviews" on public.product_reviews for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users delete own reviews" on public.product_reviews for delete to authenticated using (user_id = auth.uid());

create policy "Buyers read own conversations" on public.chat_conversations for select to authenticated using (buyer_id = auth.uid());
create policy "Buyers start conversations" on public.chat_conversations for insert to authenticated with check (buyer_id = auth.uid());
create policy "Buyers update own conversations" on public.chat_conversations for update to authenticated using (buyer_id = auth.uid()) with check (buyer_id = auth.uid());
create policy "Buyers read own messages" on public.chat_messages for select to authenticated
  using (exists (select 1 from public.chat_conversations c where c.id = conversation_id and c.buyer_id = auth.uid()));
create policy "Buyers send messages" on public.chat_messages for insert to authenticated
  with check (sender_id = auth.uid() and exists (select 1 from public.chat_conversations c where c.id = conversation_id and c.buyer_id = auth.uid()));

-- Functions: shoppers call only the public ones; order creation and status changes go through edge functions.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.has_role(uuid, text), public.is_admin(),
  public.get_product_review_stats(uuid), public.get_public_product_reviews(uuid), public.list_public_recent_reviews(integer),
  public.validate_coupon(text, numeric), public.list_public_coupons(uuid), public.get_auto_apply_coupon(numeric),
  public.coupon_problem(public.coupons, numeric), public.coupon_discount(public.coupons, numeric)
  to anon, authenticated;
grant execute on function public.list_all_coupons(), public.list_users_with_roles(), public.mark_conversation_read(uuid)
  to authenticated;

-- ---------------------------------------------------------------- storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images', 'product-images', true, 15728640, array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "Anyone can view product images" on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-images');
create policy "Admins manage product images" on storage.objects for all to authenticated
  using (bucket_id = 'product-images' and public.is_admin()) with check (bucket_id = 'product-images' and public.is_admin());
create policy "Customers upload review photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = 'reviews'
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy "Users manage own avatar" on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Admins view avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.is_admin());
