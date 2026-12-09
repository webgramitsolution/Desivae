-- Customer reviews go live immediately; admins can still reject (hide), verify, edit or delete them.
-- A customer editing their own review keeps the current approval, so a review an admin hid stays hidden.
create or replace function public.moderate_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.role() = 'service_role' then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.is_approved := true;
    new.is_verified := exists (
      select 1 from public.orders o join public.order_items i on i.order_id = o.id
      where o.user_id = auth.uid() and o.status = 'delivered' and i.product_id = new.product_id);
  else
    new.user_id := old.user_id;
    new.product_id := old.product_id;
    new.is_verified := old.is_verified;
    new.is_approved := old.is_approved;
  end if;
  return new;
end $$;
