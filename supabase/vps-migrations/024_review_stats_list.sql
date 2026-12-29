-- Star ratings of every reviewed product in one call, so a page of product cards does not ask once per card.
create or replace function public.list_product_review_stats()
returns table (product_id uuid, avg_rating numeric, review_count bigint)
language sql stable security definer set search_path = public as $$
  select r.product_id, round(avg(r.rating)::numeric, 2), count(*)
  from public.product_reviews r where r.is_approved and r.product_id is not null group by r.product_id
$$;
revoke all on function public.list_product_review_stats() from public;
grant execute on function public.list_product_review_stats() to anon, authenticated, service_role;
