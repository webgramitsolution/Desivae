-- Order e-mails: a queue row per order and event, so every path (checkout, Stripe webhook, admin, customer
-- cancel) is covered and each e-mail goes out once. The order-email function sends and marks them.
create table if not exists public.order_emails (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('confirmed', 'cancelled', 'delivered')),
  attempts integer not null default 0,
  next_try_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (order_id, kind)
);
alter table public.order_emails enable row level security;
revoke all on public.order_emails from anon, authenticated;
grant all on public.order_emails to service_role;

create or replace function public.queue_order_email() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    -- an abandoned online payment that expired by itself (guard_new_order) was never an order for the customer
    if new.payment_status = 'pending_stripe' and new.created_at < now() - interval '25 hours' then return new; end if;
    k := 'cancelled';
  elsif new.status = 'delivered' and old.status is distinct from 'delivered' then
    k := 'delivered';
  elsif new.status in ('pending', 'confirmed') and (
      (new.payment_status in ('cod', 'paid') and old.payment_status is distinct from new.payment_status)
      or (new.status = 'confirmed' and old.status = 'pending')) then
    k := 'confirmed';
  else
    return new;
  end if;
  insert into public.order_emails (order_id, kind) values (new.id, k) on conflict (order_id, kind) do nothing;
  return new;
end $$;
revoke all on function public.queue_order_email() from public, anon, authenticated;

drop trigger if exists orders_queue_email on public.orders;
create trigger orders_queue_email after update of status, payment_status on public.orders
  for each row execute function public.queue_order_email();
