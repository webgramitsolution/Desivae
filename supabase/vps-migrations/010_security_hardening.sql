-- Security hardening: bot/spam limits, stock released on cancel, profile and upload guards.

-- ---------------------------------------------------------------- rate limiting
-- One row per counted write. Keyed by the signed-in user, or by the visitor's IP (set by Caddy in
-- X-Forwarded-For; a client-sent value is discarded there, so it cannot be faked).
-- ponytail: plain table + count; move to Caddy/Cloudflare rate limiting if traffic outgrows it.

create table if not exists ops.hits (key text not null, at timestamptz not null default now());
create index if not exists hits_key_at_idx on ops.hits (key, at);

create or replace function ops.client_ip() returns text
language sql stable as $$
  select nullif(trim(split_part(
    coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), '')
$$;

create or replace function ops.rate_limit(_key text, _max integer, _window interval) returns void
language plpgsql security definer set search_path = ops as $$
begin
  if _key is null then return; end if;
  if (select count(*) from ops.hits where key = _key and at > now() - _window) >= _max then
    raise exception 'Too many requests. Please try again later.';
  end if;
  insert into ops.hits (key) values (_key);
  if random() < 0.02 then delete from ops.hits where at < now() - interval '2 days'; end if;
end $$;

-- Trigger: create trigger ... execute function public.throttle_writes('<max>', '<window>').
-- Admins, the service role and direct database sessions (migrations) are not limited.
create or replace function public.throttle_writes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), 'service_role') = 'service_role' or public.is_admin() then return new; end if;
  perform ops.rate_limit(tg_table_name || ':' || coalesce(auth.uid()::text, ops.client_ip()),
                         tg_argv[0]::integer, tg_argv[1]::interval);
  return new;
end $$;

drop trigger if exists contact_inquiries_throttle on public.contact_inquiries;
create trigger contact_inquiries_throttle before insert on public.contact_inquiries
  for each row execute function public.throttle_writes('5', '1 hour');
drop trigger if exists assistant_feedback_throttle on public.assistant_feedback;
create trigger assistant_feedback_throttle before insert on public.assistant_feedback
  for each row execute function public.throttle_writes('30', '1 hour');
drop trigger if exists product_reviews_throttle on public.product_reviews;
create trigger product_reviews_throttle before insert on public.product_reviews
  for each row execute function public.throttle_writes('10', '1 hour');
drop trigger if exists chat_conversations_throttle on public.chat_conversations;
create trigger chat_conversations_throttle before insert on public.chat_conversations
  for each row execute function public.throttle_writes('20', '1 hour');
-- bot replies are stored as messages too, so a real conversation writes two rows per exchange
drop trigger if exists chat_messages_throttle on public.chat_messages;
create trigger chat_messages_throttle before insert on public.chat_messages
  for each row execute function public.throttle_writes('300', '10 minutes');

-- ---------------------------------------------------------------- orders

-- Orders are inserted by the service role (create-order), so they are limited per buyer here.
-- Every order holds stock, so a script must not be able to place them without end.
create or replace function public.guard_new_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.orders where user_id = new.user_id and created_at > now() - interval '1 hour') >= 10
     or (select count(*) from public.orders where user_id = new.user_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many orders in a short time. Please try again later or contact support.';
  end if;
  -- Abandoned Stripe checkouts: the payment link dies after 24 hours, so give the stock back.
  update public.orders set status = 'cancelled'
    where status = 'pending' and payment_status = 'pending_stripe' and created_at < now() - interval '25 hours';
  return new;
end $$;

drop trigger if exists orders_guard on public.orders;
create trigger orders_guard before insert on public.orders
  for each row execute function public.guard_new_order();

-- A cancelled order gives back its stock and its coupon use (customer cancel, admin cancel, expiry above).
-- ponytail: un-cancelling an order does not take the stock again; admins adjust stock by hand then.
create or replace function public.restock_cancelled_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.product_variations v set stock_quantity = v.stock_quantity + i.qty
    from (select variation_id, sum(quantity) as qty from public.order_items
          where order_id = new.id and variation_id is not null group by variation_id) i
    where v.id = i.variation_id and v.stock_quantity is not null;
  update public.products p set stock_quantity = p.stock_quantity + i.qty
    from (select product_id, sum(quantity) as qty from public.order_items
          where order_id = new.id and variation_id is null group by product_id) i
    where p.id = i.product_id and p.stock_quantity is not null;
  update public.coupons set used_count = greatest(coalesce(used_count, 0) - 1, 0) where id = new.coupon_id;
  return new;
end $$;

drop trigger if exists orders_restock on public.orders;
create trigger orders_restock after update of status on public.orders
  for each row when (new.status = 'cancelled' and old.status is distinct from 'cancelled')
  execute function public.restock_cancelled_order();

-- ---------------------------------------------------------------- profiles

-- A customer edits their own profile row, but must not re-activate an account an admin switched off.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), 'service_role') = 'service_role' or public.is_admin() then return new; end if;
  new.is_active := old.is_active;
  new.user_id := old.user_id;
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile();

-- ---------------------------------------------------------------- admin notifications (US dollars, not rupees)

create or replace function public.notify_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'orders' then
    insert into public.notifications (title, message, order_id)
    values ('New order ' || new.order_number, 'Order total $' || new.total_amount, new.id);
  elsif tg_table_name = 'chat_messages' then
    if new.is_bot or public.has_role(new.sender_id, 'admin') then return new; end if;
    if not exists (select 1 from public.chat_conversations c where c.id = new.conversation_id and c.needs_agent) then return new; end if;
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

-- ---------------------------------------------------------------- storage

-- Review photos: at most 40 uploads a day per customer, so an account cannot fill the disk.
drop policy if exists "Customers upload review photos" on storage.objects;
create policy "Customers upload review photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = 'reviews'
              and (storage.foldername(name))[2] = auth.uid()::text
              and (select count(*) from storage.objects o
                   where o.bucket_id = 'product-images' and o.name like 'reviews/' || auth.uid()::text || '/%'
                     and o.created_at > now() - interval '1 day') < 40);

-- Trigger functions are never called by shoppers directly.
revoke execute on function public.throttle_writes(), public.guard_new_order(), public.restock_cancelled_order(),
  public.guard_profile(), public.notify_admin() from public, anon, authenticated;
revoke all on all tables in schema ops from public, anon, authenticated;
