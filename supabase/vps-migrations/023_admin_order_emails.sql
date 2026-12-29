-- The store also gets an e-mail for each new and cancelled order. It is a queue row of its own, so a failed
-- customer e-mail never blocks or repeats the store's one, and the other way round.
alter table public.order_emails drop constraint if exists order_emails_kind_check;
alter table public.order_emails add constraint order_emails_kind_check
  check (kind in ('confirmed', 'cancelled', 'delivered', 'admin_confirmed', 'admin_cancelled'));

create or replace function public.queue_admin_order_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.order_emails (order_id, kind) values (new.order_id, 'admin_' || new.kind)
    on conflict (order_id, kind) do nothing;
  return null;
end $$;
revoke all on function public.queue_admin_order_email() from public, anon, authenticated;

drop trigger if exists order_emails_queue_admin on public.order_emails;
create trigger order_emails_queue_admin after insert on public.order_emails
  for each row when (new.kind in ('confirmed', 'cancelled')) execute function public.queue_admin_order_email();
